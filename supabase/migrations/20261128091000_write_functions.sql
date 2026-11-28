-- What:   the write functions: one per business operation (DB-9). Each checks who is acting,
--         writes its rows, and writes its audit row in the same transaction (DB-16).
--         Issuing a document is two calls inside one transaction that holds the store's
--         counter lock, with the signer called between them (plan E4, D-8).
-- Why:    outcomes O1, O4, O6, O8, O9, O10, O11 and O13. TypeScript never writes money rows
--         with its own statements; it calls these functions.
-- Risk:   none to data; new functions only. They run as the caller (security invoker), so
--         they can do nothing the server role cannot already do.
-- Verify: `npm run db:test` (write_functions.test.sql) and `npm run test:int`.
--
-- Lock order in every function that takes locks (DB-10): the store's counter row first,
-- then the sale, then the payment. Same-key requests are serialised with a transaction
-- advisory lock taken before anything else.
--
-- Errors raised for expected business failures use SQLSTATE codes MC020 to MC039; the API
-- maps each one to its catalogue entry (ERR-4). Codes MC001 to MC019 are bugs.

-- ---------------------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------------------

-- DB-16: the one way to write an audit row.
create function app.write_audit(
  p_store_id uuid,
  p_actor_user_id uuid,
  p_actor_device_id uuid,
  p_action text,
  p_entity text,
  p_entity_id text,
  p_request_id uuid,
  p_details jsonb default '{}'::jsonb
)
returns void
language sql
set search_path = ''
as $$
  insert into app.audit_log
    (store_id, actor_user_id, actor_device_id, action, entity, entity_id, request_id, details)
  values
    (p_store_id, p_actor_user_id, p_actor_device_id, p_action, p_entity, p_entity_id,
     p_request_id, p_details);
$$;

-- SEC-5 (outcome O13): the acting user exists in this store, is enabled, is not locked and
-- holds one of the given roles. Re-checked on every write.
create function app.require_actor(p_store_id uuid, p_actor_id uuid, p_roles text[])
returns app.users
language plpgsql
stable
set search_path = ''
as $$
declare
  v_user app.users;
begin
  select * into v_user from app.users
   where store_id = p_store_id and id = p_actor_id;
  if not found or not v_user.is_enabled or v_user.locked_at is not null
     or not (v_user.role = any (p_roles)) then
    raise exception 'this user may not perform this action' using errcode = 'MC030';
  end if;
  return v_user;
end;
$$;

-- SEC-5: the device belongs to this store, is enrolled and is not revoked.
create function app.require_device(p_store_id uuid, p_device_id uuid)
returns app.devices
language plpgsql
stable
set search_path = ''
as $$
declare
  v_device app.devices;
begin
  select * into v_device from app.devices
   where store_id = p_store_id and id = p_device_id;
  if not found or v_device.enrolled_at is null or v_device.revoked_at is not null then
    raise exception 'this device may not sell' using errcode = 'MC030';
  end if;
  return v_device;
end;
$$;

-- API-5: serialises requests that carry the same key, then returns the stored response of a
-- completed one (or null). A different request under a used key is refused.
create function app.claim_idempotency_key(
  p_store_id uuid, p_key uuid, p_operation text, p_request_fingerprint text
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_row app.idempotency_keys;
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_store_id::text || ':' || p_key::text, 0));
  select * into v_row from app.idempotency_keys where store_id = p_store_id and key = p_key;
  if not found then
    return null;
  end if;
  if v_row.operation <> p_operation or v_row.request_fingerprint <> p_request_fingerprint then
    raise exception 'this idempotency key was used for a different request' using errcode = 'MC022';
  end if;
  return jsonb_build_object('status', v_row.response_status, 'body', v_row.response_body,
                            'replayed', true);
end;
$$;

create function app.store_idempotent_response(
  p_store_id uuid, p_key uuid, p_operation text, p_request_fingerprint text,
  p_status integer, p_body jsonb
)
returns jsonb
language sql
set search_path = ''
as $$
  insert into app.idempotency_keys
    (store_id, key, operation, request_fingerprint, response_status, response_body)
  values (p_store_id, p_key, p_operation, p_request_fingerprint, p_status, p_body);
  select jsonb_build_object('status', p_status, 'body', p_body, 'replayed', false);
$$;

-- The wire shape of a sale (camelCase, amounts as integer halalas: MON-10).
create function app.sale_json(p_sale_id uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', s.id,
    'status', s.status,
    'currency', s.currency,
    'vatRateBasisPoints', s.vat_rate_bp,
    'lines', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'lineNo', l.line_no,
        'itemId', l.item_id,
        'itemName', l.item_name,
        'unitPriceHalalas', l.unit_price_halalas,
        'quantity', l.quantity,
        'grossHalalas', l.gross_halalas,
        'netHalalas', l.net_halalas,
        'vatHalalas', l.vat_halalas,
        'netWithVatHalalas', l.net_with_vat_halalas
      ) order by l.line_no), '[]'::jsonb)
      from app.sale_lines l where l.sale_id = s.id),
    'netHalalas', s.net_halalas,
    'vatHalalas', s.vat_halalas,
    'totalWithVatHalalas', s.total_with_vat_halalas,
    'roundingHalalas', s.rounding_halalas,
    'payableHalalas', s.payable_halalas,
    'createdAt', to_char(s.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
  )
  from app.sales s where s.id = p_sale_id;
$$;

-- The wire shape of an issued document: everything a receipt prints, from the stored row.
create function app.document_json(p_document_id uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', d.id,
    'kind', d.kind,
    'number', d.invoice_number,
    'saleId', d.sale_id,
    'refersToDocumentId', d.refers_to_document_id,
    'issuedAt', to_char(d.issued_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    'issuedBy', jsonb_build_object('id', u.id, 'displayName', u.display_name),
    'seller', jsonb_build_object(
      'name', st.name, 'vatNumber', st.vat_number, 'street', st.street,
      'buildingNumber', st.building_number, 'district', st.district, 'city', st.city,
      'postalCode', st.postal_code),
    'currency', d.currency,
    'vatRateBasisPoints', d.vat_rate_bp,
    'lines', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'lineNo', l.line_no,
        'itemName', l.item_name,
        'unitPriceHalalas', l.unit_price_halalas,
        'quantity', l.quantity,
        'grossHalalas', l.gross_halalas,
        'netHalalas', l.net_halalas,
        'vatHalalas', l.vat_halalas,
        'netWithVatHalalas', l.net_with_vat_halalas
      ) order by l.line_no), '[]'::jsonb)
      from app.document_lines l where l.document_id = d.id),
    'netHalalas', d.net_halalas,
    'vatHalalas', d.vat_halalas,
    'totalWithVatHalalas', d.total_with_vat_halalas,
    'roundingHalalas', d.rounding_halalas,
    'payableHalalas', d.payable_halalas,
    'payment', (
      select jsonb_build_object('method', p.method, 'reference', p.reference)
      from app.payments p where p.sale_id = d.sale_id and p.state = 'approved'),
    'qr', d.qr
  )
  from app.documents d
  join app.stores st on st.id = d.store_id
  join app.users u on u.store_id = d.store_id and u.id = d.issued_by
  where d.id = p_document_id;
$$;

-- ---------------------------------------------------------------------------------------
-- Store, items, users, devices
-- ---------------------------------------------------------------------------------------

-- Creates a store, its counter at the start of the hash chain, and its first owner.
-- Used at onboarding by support and by the staging test bench.
create function app.create_store(
  p_name text, p_vat_number text, p_commercial_registration text, p_street text,
  p_building_number text, p_additional_number text, p_district text, p_city text,
  p_postal_code text, p_owner_code text, p_owner_name text, p_request_id uuid
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_store_id uuid;
  v_owner_id uuid;
begin
  insert into app.stores (name, vat_number, commercial_registration, street, building_number,
                          additional_number, district, city, postal_code)
  values (p_name, p_vat_number, p_commercial_registration, p_street, p_building_number,
          p_additional_number, p_district, p_city, p_postal_code)
  returning id into v_store_id;
  insert into app.invoice_counters (store_id, last_number, last_hash)
  values (v_store_id, 0, app.first_previous_hash());
  insert into app.users (store_id, role, code, display_name)
  values (v_store_id, 'owner', p_owner_code, p_owner_name)
  returning id into v_owner_id;
  perform app.write_audit(v_store_id, null, null, 'store.created', 'store', v_store_id::text,
                          p_request_id);
  perform app.write_audit(v_store_id, null, null, 'user.created', 'user', v_owner_id::text,
                          p_request_id, jsonb_build_object('role', 'owner'));
  return jsonb_build_object('storeId', v_store_id, 'ownerId', v_owner_id);
end;
$$;

create function app.create_item(
  p_store_id uuid, p_actor_id uuid, p_name text, p_price_halalas bigint, p_request_id uuid
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_item_id uuid;
begin
  perform app.require_actor(p_store_id, p_actor_id, array['owner']);
  insert into app.items (store_id, name, price_halalas)
  values (p_store_id, p_name, p_price_halalas)
  returning id into v_item_id;
  perform app.write_audit(p_store_id, p_actor_id, null, 'item.created', 'item', v_item_id::text,
                          p_request_id, jsonb_build_object('priceHalalas', p_price_halalas));
  return v_item_id;
end;
$$;

-- Editing an item never changes a past sale: sale lines keep their own copy (DB-6).
create function app.update_item(
  p_store_id uuid, p_actor_id uuid, p_item_id uuid, p_name text, p_price_halalas bigint,
  p_is_active boolean, p_request_id uuid
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_before app.items;
begin
  perform app.require_actor(p_store_id, p_actor_id, array['owner']);
  select * into v_before from app.items
   where store_id = p_store_id and id = p_item_id for update;
  if not found then
    raise exception 'no such item in this store' using errcode = 'MC033';
  end if;
  update app.items
     set name = p_name, price_halalas = p_price_halalas, is_active = p_is_active
   where id = p_item_id;
  perform app.write_audit(p_store_id, p_actor_id, null, 'item.updated', 'item', p_item_id::text,
    p_request_id, jsonb_build_object(
      'before', jsonb_build_object('name', v_before.name, 'priceHalalas', v_before.price_halalas,
                                   'isActive', v_before.is_active),
      'after', jsonb_build_object('name', p_name, 'priceHalalas', p_price_halalas,
                                  'isActive', p_is_active)));
end;
$$;

create function app.create_cashier(
  p_store_id uuid, p_actor_id uuid, p_code text, p_display_name text, p_pin_hash text,
  p_request_id uuid
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_user_id uuid;
begin
  perform app.require_actor(p_store_id, p_actor_id, array['owner']);
  begin
    insert into app.users (store_id, role, code, display_name, pin_hash)
    values (p_store_id, 'cashier', p_code, p_display_name, p_pin_hash)
    returning id into v_user_id;
  exception when unique_violation then
    raise exception 'this user code is already in use' using errcode = 'MC034';
  end;
  perform app.write_audit(p_store_id, p_actor_id, null, 'user.created', 'user', v_user_id::text,
                          p_request_id, jsonb_build_object('role', 'cashier'));
  return v_user_id;
end;
$$;

-- Sets a new PIN and lifts a lockout (SEC-3).
create function app.reset_pin(
  p_store_id uuid, p_actor_id uuid, p_user_id uuid, p_pin_hash text, p_request_id uuid
)
returns void
language plpgsql
set search_path = ''
as $$
begin
  perform app.require_actor(p_store_id, p_actor_id, array['owner']);
  update app.users
     set pin_hash = p_pin_hash, failed_pin_attempts = 0, locked_at = null
   where store_id = p_store_id and id = p_user_id and role = 'cashier';
  if not found then
    raise exception 'no such cashier in this store' using errcode = 'MC033';
  end if;
  -- A new PIN ends every open session of that cashier.
  update app.sessions set ended_at = now()
   where store_id = p_store_id and user_id = p_user_id and ended_at is null;
  perform app.write_audit(p_store_id, p_actor_id, null, 'user.pin_reset', 'user',
                          p_user_id::text, p_request_id);
end;
$$;

create function app.set_user_enabled(
  p_store_id uuid, p_actor_id uuid, p_user_id uuid, p_is_enabled boolean, p_request_id uuid
)
returns void
language plpgsql
set search_path = ''
as $$
begin
  perform app.require_actor(p_store_id, p_actor_id, array['owner']);
  if p_user_id = p_actor_id then
    raise exception 'an owner cannot disable themself' using errcode = 'MC030';
  end if;
  update app.users set is_enabled = p_is_enabled
   where store_id = p_store_id and id = p_user_id;
  if not found then
    raise exception 'no such user in this store' using errcode = 'MC033';
  end if;
  if not p_is_enabled then
    update app.sessions set ended_at = now()
     where store_id = p_store_id and user_id = p_user_id and ended_at is null;
  end if;
  perform app.write_audit(p_store_id, p_actor_id, null,
    case when p_is_enabled then 'user.enabled' else 'user.disabled' end,
    'user', p_user_id::text, p_request_id);
end;
$$;

-- A one-time enrolment code for a new device (plan E6). Only its hash is stored (SEC-4).
create function app.create_enrolment_code(
  p_store_id uuid, p_actor_id uuid, p_device_name text, p_code_hash text,
  p_valid_minutes integer, p_request_id uuid
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_device_id uuid;
begin
  perform app.require_actor(p_store_id, p_actor_id, array['owner', 'support']);
  if p_valid_minutes not between 1 and 1440 then
    raise exception 'an enrolment code is valid for 1 to 1440 minutes' using errcode = 'MC020';
  end if;
  insert into app.devices (store_id, name, enrolment_code_hash, enrolment_expires_at)
  values (p_store_id, p_device_name, p_code_hash,
          now() + make_interval(mins => p_valid_minutes))
  returning id into v_device_id;
  perform app.write_audit(p_store_id, p_actor_id, null, 'device.enrolment_code_created',
                          'device', v_device_id::text, p_request_id);
  return v_device_id;
end;
$$;

-- Trades a valid, unexpired enrolment code for the device's token (stored as a hash).
create function app.enrol_device(p_code_hash text, p_token_hash text, p_request_id uuid)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_device app.devices;
begin
  select * into v_device from app.devices
   where enrolment_code_hash = p_code_hash for update;
  if not found or v_device.enrolment_expires_at <= now() or v_device.revoked_at is not null then
    raise exception 'this enrolment code is not valid' using errcode = 'MC031';
  end if;
  update app.devices
     set enrolment_code_hash = null, enrolment_expires_at = null,
         token_hash = p_token_hash, enrolled_at = now()
   where id = v_device.id;
  perform app.write_audit(v_device.store_id, null, v_device.id, 'device.enrolled', 'device',
                          v_device.id::text, p_request_id);
  return jsonb_build_object('deviceId', v_device.id, 'storeId', v_device.store_id,
                            'name', v_device.name);
end;
$$;

-- A revoked device can never sell again (outcome O13); its sessions end at once.
create function app.revoke_device(
  p_store_id uuid, p_actor_id uuid, p_device_id uuid, p_request_id uuid
)
returns void
language plpgsql
set search_path = ''
as $$
begin
  perform app.require_actor(p_store_id, p_actor_id, array['owner', 'support']);
  update app.devices
     set revoked_at = coalesce(revoked_at, now()),
         enrolment_code_hash = null, enrolment_expires_at = null
   where store_id = p_store_id and id = p_device_id;
  if not found then
    raise exception 'no such device in this store' using errcode = 'MC033';
  end if;
  update app.sessions set ended_at = now()
   where store_id = p_store_id and device_id = p_device_id and ended_at is null;
  perform app.write_audit(p_store_id, p_actor_id, null, 'device.revoked', 'device',
                          p_device_id::text, p_request_id);
end;
$$;

-- ---------------------------------------------------------------------------------------
-- Devices and cashier sessions
-- ---------------------------------------------------------------------------------------

-- The enrolled, unrevoked device that holds this token, or nothing.
create function app.find_device(p_token_hash text)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object('deviceId', id, 'storeId', store_id, 'name', name)
  from app.devices
  where token_hash = p_token_hash and enrolled_at is not null and revoked_at is null;
$$;

-- Step one of a sign-in (SEC-3): finds the cashier on this device's store and locks the
-- user row, so that concurrent attempts are counted one after another. The caller checks
-- the PIN against the returned hash, then calls finish_sign_in in the same transaction.
create function app.begin_sign_in(p_device_token_hash text, p_user_code text)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_device app.devices;
  v_user app.users;
begin
  select * into v_device from app.devices
   where token_hash = p_device_token_hash and enrolled_at is not null and revoked_at is null;
  if not found then
    raise exception 'this device may not sell' using errcode = 'MC030';
  end if;
  select * into v_user from app.users
   where store_id = v_device.store_id and code = p_user_code for update;
  return jsonb_build_object(
    'storeId', v_device.store_id,
    'deviceId', v_device.id,
    'userId', v_user.id,
    'pinHash', v_user.pin_hash,
    'state', case
      when v_user.id is null or v_user.role <> 'cashier' then 'unknown_user'
      when not v_user.is_enabled then 'disabled'
      when v_user.locked_at is not null then 'locked'
      else 'ready' end);
end;
$$;

-- Step two of a sign-in: records the result of the PIN check. A failure is counted, and the
-- fifth failure in a row locks the cashier (SEC-3). A success starts a short session whose
-- token is stored only as a hash (SEC-4).
create function app.finish_sign_in(
  p_store_id uuid, p_device_id uuid, p_user_id uuid, p_is_pin_correct boolean,
  p_session_token_hash text, p_session_minutes integer, p_request_id uuid
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_user app.users;
  v_session_id uuid;
  v_expires_at timestamptz;
begin
  select * into v_user from app.users
   where store_id = p_store_id and id = p_user_id for update;
  if not found or v_user.role <> 'cashier' or not v_user.is_enabled
     or v_user.locked_at is not null then
    return jsonb_build_object('outcome', 'refused');
  end if;

  if not p_is_pin_correct then
    update app.users
       set failed_pin_attempts = failed_pin_attempts + 1,
           locked_at = case when failed_pin_attempts + 1 >= 5 then now() end
     where id = p_user_id
     returning * into v_user;
    perform app.write_audit(p_store_id, p_user_id, p_device_id,
      case when v_user.locked_at is null then 'session.sign_in_failed' else 'user.locked' end,
      'user', p_user_id::text, p_request_id,
      jsonb_build_object('failedAttempts', v_user.failed_pin_attempts));
    return jsonb_build_object('outcome',
      case when v_user.locked_at is null then 'refused' else 'locked' end);
  end if;

  if p_session_minutes not between 1 and 1440 then
    raise exception 'a session lasts 1 to 1440 minutes' using errcode = 'MC020';
  end if;
  update app.users set failed_pin_attempts = 0 where id = p_user_id;
  insert into app.sessions (store_id, user_id, device_id, token_hash, expires_at)
  values (p_store_id, p_user_id, p_device_id, p_session_token_hash,
          now() + make_interval(mins => p_session_minutes))
  returning id, expires_at into v_session_id, v_expires_at;
  perform app.write_audit(p_store_id, p_user_id, p_device_id, 'session.started', 'session',
                          v_session_id::text, p_request_id);
  return jsonb_build_object(
    'outcome', 'signed_in',
    'sessionId', v_session_id,
    'expiresAt', to_char(v_expires_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    'cashier', jsonb_build_object('id', v_user.id, 'code', v_user.code,
                                  'displayName', v_user.display_name));
end;
$$;

-- The live session for this device and token, re-checked on every request (SEC-5): the
-- session is open and unexpired, the cashier is enabled and unlocked, the device is not
-- revoked.
create function app.find_session(p_device_token_hash text, p_session_token_hash text)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'sessionId', s.id, 'storeId', s.store_id, 'deviceId', d.id, 'userId', u.id,
    'role', u.role, 'displayName', u.display_name)
  from app.sessions s
  join app.devices d on d.store_id = s.store_id and d.id = s.device_id
  join app.users u on u.store_id = s.store_id and u.id = s.user_id
  where s.token_hash = p_session_token_hash
    and d.token_hash = p_device_token_hash
    and s.ended_at is null and s.expires_at > now()
    and d.enrolled_at is not null and d.revoked_at is null
    and u.is_enabled and u.locked_at is null;
$$;

create function app.end_session(
  p_store_id uuid, p_session_id uuid, p_request_id uuid
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_session app.sessions;
begin
  update app.sessions set ended_at = now()
   where store_id = p_store_id and id = p_session_id and ended_at is null
  returning * into v_session;
  if found then
    perform app.write_audit(p_store_id, v_session.user_id, v_session.device_id, 'session.ended',
                            'session', p_session_id::text, p_request_id);
  end if;
end;
$$;

-- ---------------------------------------------------------------------------------------
-- Sales
-- ---------------------------------------------------------------------------------------

-- Creates a sale from lines that packages/money priced (D-13). Every amount is checked again
-- by the table constraints with the same formula (MON-5), every unit price must be the
-- item's current price (outcome O1), and the request key makes a repeated or concurrent
-- request return the first sale (outcome O4).
--
-- p_sale: {vatRateBasisPoints, netHalalas, vatHalalas, totalWithVatHalalas, roundingHalalas,
--          payableHalalas, lines: [{itemId, unitPriceHalalas, quantity, grossHalalas,
--          netHalalas, vatHalalas, netWithVatHalalas}]}
create function app.create_sale(
  p_store_id uuid, p_cashier_id uuid, p_device_id uuid, p_idempotency_key uuid,
  p_request_fingerprint text, p_request_id uuid, p_sale jsonb
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_replay jsonb;
  v_store app.stores;
  v_sale_id uuid;
  v_line jsonb;
  v_line_no integer := 0;
  v_item app.items;
begin
  v_replay := app.claim_idempotency_key(p_store_id, p_idempotency_key, 'sale.create',
                                        p_request_fingerprint);
  if v_replay is not null then
    return v_replay;
  end if;
  perform app.require_actor(p_store_id, p_cashier_id, array['cashier']);
  perform app.require_device(p_store_id, p_device_id);

  select * into v_store from app.stores where id = p_store_id;
  if (p_sale ->> 'vatRateBasisPoints')::integer <> v_store.vat_rate_bp then
    raise exception 'the VAT rate changed; price the sale again' using errcode = 'MC021';
  end if;

  insert into app.sales (store_id, cashier_id, device_id, vat_rate_bp, line_count,
                         net_halalas, vat_halalas, total_with_vat_halalas, rounding_halalas,
                         payable_halalas)
  values (p_store_id, p_cashier_id, p_device_id, v_store.vat_rate_bp,
          jsonb_array_length(p_sale -> 'lines'),
          (p_sale ->> 'netHalalas')::bigint, (p_sale ->> 'vatHalalas')::bigint,
          (p_sale ->> 'totalWithVatHalalas')::bigint, (p_sale ->> 'roundingHalalas')::bigint,
          (p_sale ->> 'payableHalalas')::bigint)
  returning id into v_sale_id;

  for v_line in select * from jsonb_array_elements(p_sale -> 'lines') loop
    v_line_no := v_line_no + 1;
    select * into v_item from app.items
     where store_id = p_store_id and id = (v_line ->> 'itemId')::uuid for share;
    if not found or not v_item.is_active then
      raise exception 'an item in this sale is not for sale' using errcode = 'MC032';
    end if;
    if v_item.price_halalas <> (v_line ->> 'unitPriceHalalas')::bigint then
      raise exception 'an item price changed; price the sale again' using errcode = 'MC021';
    end if;
    insert into app.sale_lines (store_id, sale_id, line_no, item_id, item_name,
                                unit_price_halalas, quantity, vat_rate_bp, gross_halalas,
                                net_halalas, vat_halalas, net_with_vat_halalas)
    values (p_store_id, v_sale_id, v_line_no, v_item.id, v_item.name, v_item.price_halalas,
            (v_line ->> 'quantity')::bigint, v_store.vat_rate_bp,
            (v_line ->> 'grossHalalas')::bigint, (v_line ->> 'netHalalas')::bigint,
            (v_line ->> 'vatHalalas')::bigint, (v_line ->> 'netWithVatHalalas')::bigint);
  end loop;

  perform app.write_audit(p_store_id, p_cashier_id, p_device_id, 'sale.created', 'sale',
    v_sale_id::text, p_request_id,
    jsonb_build_object('payableHalalas', (p_sale ->> 'payableHalalas')::bigint));
  return app.store_idempotent_response(p_store_id, p_idempotency_key, 'sale.create',
                                       p_request_fingerprint, 201, app.sale_json(v_sale_id));
end;
$$;

-- Cancels an open sale that has no approved payment. A pending payment is declined.
create function app.cancel_sale(
  p_store_id uuid, p_actor_id uuid, p_device_id uuid, p_sale_id uuid, p_idempotency_key uuid,
  p_request_fingerprint text, p_request_id uuid
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_replay jsonb;
  v_sale app.sales;
begin
  v_replay := app.claim_idempotency_key(p_store_id, p_idempotency_key, 'sale.cancel',
                                        p_request_fingerprint);
  if v_replay is not null then
    return v_replay;
  end if;
  perform app.require_actor(p_store_id, p_actor_id, array['cashier', 'owner']);
  if p_device_id is not null then
    perform app.require_device(p_store_id, p_device_id);
  end if;
  select * into v_sale from app.sales
   where store_id = p_store_id and id = p_sale_id for update;
  if not found then
    raise exception 'no such sale in this store' using errcode = 'MC033';
  end if;
  if v_sale.status <> 'open' then
    raise exception 'this sale is not open' using errcode = 'MC023';
  end if;
  if exists (select 1 from app.payments where sale_id = p_sale_id and state = 'unknown') then
    raise exception 'a payment of this sale is not resolved' using errcode = 'MC028';
  end if;
  update app.payments set state = 'declined', resolved_at = now()
   where sale_id = p_sale_id and state = 'pending';
  update app.sales set status = 'cancelled', cancelled_at = now() where id = p_sale_id;
  perform app.write_audit(p_store_id, p_actor_id, p_device_id, 'sale.cancelled', 'sale',
                          p_sale_id::text, p_request_id);
  return app.store_idempotent_response(p_store_id, p_idempotency_key, 'sale.cancel',
                                       p_request_fingerprint, 200, app.sale_json(p_sale_id));
end;
$$;

-- ---------------------------------------------------------------------------------------
-- Payments and invoices
-- ---------------------------------------------------------------------------------------

-- Stores the payment as pending before any provider is involved (plan E8, outcome O9).
-- The payment's intent id is the client's request id: repeating it returns the same payment.
create function app.record_payment(
  p_store_id uuid, p_cashier_id uuid, p_device_id uuid, p_sale_id uuid, p_intent_uuid uuid,
  p_request_fingerprint text, p_method text, p_reference text, p_request_id uuid
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_payment app.payments;
  v_sale app.sales;
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_store_id::text || ':' || p_intent_uuid::text, 0));
  perform app.require_actor(p_store_id, p_cashier_id, array['cashier']);
  perform app.require_device(p_store_id, p_device_id);

  select * into v_payment from app.payments
   where store_id = p_store_id and intent_uuid = p_intent_uuid;
  if found then
    if v_payment.sale_id <> p_sale_id or v_payment.request_fingerprint <> p_request_fingerprint then
      raise exception 'this idempotency key was used for a different request'
        using errcode = 'MC022';
    end if;
    return jsonb_build_object('paymentId', v_payment.id, 'state', v_payment.state);
  end if;

  select * into v_sale from app.sales where store_id = p_store_id and id = p_sale_id;
  if not found then
    raise exception 'no such sale in this store' using errcode = 'MC033';
  end if;
  if v_sale.status <> 'open' then
    raise exception 'this sale is not open' using errcode = 'MC023';
  end if;
  if p_method = 'card_recorded' and (p_reference is null or p_reference = '') then
    raise exception 'a card payment needs the approval reference' using errcode = 'MC024';
  end if;

  begin
    insert into app.payments (store_id, sale_id, intent_uuid, request_fingerprint, method,
                              amount_halalas, reference)
    values (p_store_id, p_sale_id, p_intent_uuid, p_request_fingerprint, p_method,
            v_sale.payable_halalas, nullif(p_reference, ''))
    returning * into v_payment;
  exception when unique_violation then
    raise exception 'another payment for this sale is already in progress'
      using errcode = 'MC025';
  end;
  perform app.write_audit(p_store_id, p_cashier_id, p_device_id, 'payment.recorded', 'payment',
    v_payment.id::text, p_request_id,
    jsonb_build_object('method', p_method, 'amountHalalas', v_sale.payable_halalas));
  return jsonb_build_object('paymentId', v_payment.id, 'state', v_payment.state);
end;
$$;

-- Step one of issuing an invoice (plan E4): locks the store's counter (DB-7), then the sale,
-- then the payment, and returns what the signer needs. If the payment was already approved
-- by an earlier attempt, returns that invoice instead (outcome O4).
create function app.begin_issue(p_store_id uuid, p_payment_id uuid)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_counter app.invoice_counters;
  v_payment app.payments;
  v_sale app.sales;
  v_store app.stores;
  v_document_id uuid;
begin
  select * into v_counter from app.invoice_counters where store_id = p_store_id for update;
  if not found then
    raise exception 'store % has no counter', p_store_id using errcode = 'MC017';
  end if;
  select * into v_payment from app.payments where store_id = p_store_id and id = p_payment_id;
  if not found then
    raise exception 'no such payment in this store' using errcode = 'MC033';
  end if;
  select * into v_sale from app.sales where id = v_payment.sale_id for update;
  select * into v_payment from app.payments where id = p_payment_id for update;

  if v_payment.state = 'approved' then
    select id into v_document_id from app.documents
     where sale_id = v_sale.id and kind = 'invoice';
    return jsonb_build_object('alreadyIssued', true,
                              'document', app.document_json(v_document_id));
  end if;
  if v_payment.state = 'declined' or v_sale.status <> 'open' then
    raise exception 'this sale is not open' using errcode = 'MC023';
  end if;
  if v_payment.state <> 'pending' then
    raise exception 'a payment of this sale is not resolved' using errcode = 'MC028';
  end if;

  select * into v_store from app.stores where id = p_store_id;
  return jsonb_build_object(
    'alreadyIssued', false,
    'invoiceNumber', v_counter.last_number + 1,
    'previousHash', v_counter.last_hash,
    -- Outcome O1: the issue time is the database's transaction time, the same value the
    -- document row will store.
    'issuedAt', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    'kind', 'invoice',
    'seller', jsonb_build_object('name', v_store.name, 'vatNumber', v_store.vat_number),
    'sale', app.sale_json(v_sale.id),
    'payment', jsonb_build_object('method', v_payment.method, 'reference', v_payment.reference));
end;
$$;

-- Step two of issuing an invoice, in the same transaction, after the signer answered:
-- approves the payment, marks the sale paid, stores the signed document and its lines,
-- advances the counter and queues the document for reporting (outcomes O6 to O9, O11).
create function app.finish_issue(
  p_store_id uuid, p_payment_id uuid, p_actor_id uuid, p_device_id uuid, p_request_id uuid,
  p_invoice_number bigint, p_previous_hash text, p_hash text, p_signed_xml text, p_qr text
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_counter app.invoice_counters;
  v_payment app.payments;
  v_sale app.sales;
  v_document_id uuid;
begin
  perform app.require_actor(p_store_id, p_actor_id, array['cashier']);
  perform app.require_device(p_store_id, p_device_id);
  select * into v_counter from app.invoice_counters where store_id = p_store_id for update;
  if v_counter.last_number + 1 <> p_invoice_number or v_counter.last_hash <> p_previous_hash then
    raise exception 'the counter moved during issuing' using errcode = 'MC027';
  end if;
  select * into v_payment from app.payments
   where store_id = p_store_id and id = p_payment_id for update;
  select * into v_sale from app.sales where id = v_payment.sale_id for update;
  if v_payment.state <> 'pending' or v_sale.status <> 'open' then
    raise exception 'this sale is not open' using errcode = 'MC023';
  end if;

  update app.payments
     set state = 'approved', approved_by = p_actor_id, resolved_at = now()
   where id = p_payment_id;
  update app.sales set status = 'paid' where id = v_sale.id;

  insert into app.documents (store_id, kind, sale_id, invoice_number, previous_hash, hash,
                             issued_by, device_id, vat_rate_bp, line_count, net_halalas,
                             vat_halalas, total_with_vat_halalas, rounding_halalas,
                             payable_halalas, signed_xml, qr)
  values (p_store_id, 'invoice', v_sale.id, p_invoice_number, p_previous_hash, p_hash,
          p_actor_id, p_device_id, v_sale.vat_rate_bp, v_sale.line_count, v_sale.net_halalas,
          v_sale.vat_halalas, v_sale.total_with_vat_halalas, v_sale.rounding_halalas,
          v_sale.payable_halalas, p_signed_xml, p_qr)
  returning id into v_document_id;

  insert into app.document_lines (store_id, document_id, kind, line_no, item_name,
                                  unit_price_halalas, quantity, vat_rate_bp, gross_halalas,
                                  net_halalas, vat_halalas, net_with_vat_halalas)
  select p_store_id, v_document_id, 'invoice', line_no, item_name, unit_price_halalas,
         quantity, vat_rate_bp, gross_halalas, net_halalas, vat_halalas, net_with_vat_halalas
    from app.sale_lines where sale_id = v_sale.id order by line_no;

  update app.invoice_counters set last_number = p_invoice_number, last_hash = p_hash
   where store_id = p_store_id;
  insert into app.zatca_outbox (document_id, store_id) values (v_document_id, p_store_id);

  perform app.write_audit(p_store_id, p_actor_id, p_device_id, 'payment.approved', 'payment',
    p_payment_id::text, p_request_id,
    jsonb_build_object('method', v_payment.method, 'amountHalalas', v_payment.amount_halalas));
  perform app.write_audit(p_store_id, p_actor_id, p_device_id, 'sale.paid', 'sale',
                          v_sale.id::text, p_request_id);
  perform app.write_audit(p_store_id, p_actor_id, p_device_id, 'document.issued', 'document',
    v_document_id::text, p_request_id,
    jsonb_build_object('kind', 'invoice', 'number', p_invoice_number));
  return app.document_json(v_document_id);
end;
$$;

-- ---------------------------------------------------------------------------------------
-- Credit notes (refunds)
-- ---------------------------------------------------------------------------------------

-- Step one of a refund: locks the counter, checks that the owner refunds units of one
-- invoice of this store that have not been returned yet, and returns what packages/money and
-- the signer need. A repeated request returns the first credit note (outcome O4).
--
-- p_lines: [{invoiceLineId, quantity}]
create function app.begin_credit_note(
  p_store_id uuid, p_actor_id uuid, p_invoice_id uuid, p_idempotency_key uuid,
  p_request_fingerprint text, p_lines jsonb
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_counter app.invoice_counters;
  v_replay jsonb;
  v_invoice app.documents;
  v_lines jsonb;
begin
  select * into v_counter from app.invoice_counters where store_id = p_store_id for update;
  if not found then
    raise exception 'store % has no counter', p_store_id using errcode = 'MC017';
  end if;
  v_replay := app.claim_idempotency_key(p_store_id, p_idempotency_key, 'credit_note.create',
                                        p_request_fingerprint);
  if v_replay is not null then
    return jsonb_build_object('alreadyIssued', true, 'replay', v_replay);
  end if;
  perform app.require_actor(p_store_id, p_actor_id, array['owner']);

  select * into v_invoice from app.documents
   where store_id = p_store_id and id = p_invoice_id and kind = 'invoice';
  if not found then
    raise exception 'no such invoice in this store' using errcode = 'MC033';
  end if;
  if jsonb_array_length(p_lines) = 0
     or (select count(distinct value ->> 'invoiceLineId') from jsonb_array_elements(p_lines))
        <> jsonb_array_length(p_lines) then
    raise exception 'a refund names each invoice line once' using errcode = 'MC020';
  end if;

  select jsonb_agg(jsonb_build_object(
           'invoiceLineId', sold.id,
           'itemName', sold.item_name,
           'unitPriceHalalas', sold.unit_price_halalas,
           'soldQuantity', sold.quantity,
           'soldNetHalalas', sold.net_halalas,
           'quantityAlreadyRefunded', coalesce(returned.quantity, 0),
           'quantity', (wanted.value ->> 'quantity')::bigint
         ) order by wanted.ordinality)
    into v_lines
    from jsonb_array_elements(p_lines) with ordinality as wanted(value, ordinality)
    left join app.document_lines sold
      on sold.id = (wanted.value ->> 'invoiceLineId')::bigint and sold.document_id = p_invoice_id
    left join lateral (
      select sum(r.quantity) as quantity from app.document_lines r
       where r.invoice_line_id = sold.id) returned on true;

  if exists (select 1 from jsonb_array_elements(v_lines) l
              where l.value ->> 'itemName' is null) then
    raise exception 'a refund line is not a line of this invoice' using errcode = 'MC033';
  end if;
  if exists (select 1 from jsonb_array_elements(v_lines) l
              where (l.value ->> 'quantity')::bigint < 1
                 or (l.value ->> 'quantityAlreadyRefunded')::bigint
                    + (l.value ->> 'quantity')::bigint > (l.value ->> 'soldQuantity')::bigint) then
    raise exception 'a refund cannot return more units than were sold' using errcode = 'MC029';
  end if;

  return jsonb_build_object(
    'alreadyIssued', false,
    'invoiceNumber', v_counter.last_number + 1,
    'previousHash', v_counter.last_hash,
    'issuedAt', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    'kind', 'credit_note',
    'seller', (select jsonb_build_object('name', name, 'vatNumber', vat_number)
                 from app.stores where id = p_store_id),
    'refersTo', jsonb_build_object('id', v_invoice.id, 'number', v_invoice.invoice_number),
    'vatRateBasisPoints', v_invoice.vat_rate_bp,
    'lines', v_lines);
end;
$$;

-- Step two of a refund, in the same transaction, after the signer answered.
--
-- p_note: {vatRateBasisPoints, netHalalas, vatHalalas, totalWithVatHalalas, roundingHalalas,
--          payableHalalas, lines: [{invoiceLineId, quantity, quantityAlreadyRefunded,
--          grossHalalas, netHalalas, vatHalalas, netWithVatHalalas}]}
create function app.finish_credit_note(
  p_store_id uuid, p_actor_id uuid, p_invoice_id uuid, p_idempotency_key uuid,
  p_request_fingerprint text, p_request_id uuid, p_invoice_number bigint,
  p_previous_hash text, p_hash text, p_signed_xml text, p_qr text, p_note jsonb
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_counter app.invoice_counters;
  v_document_id uuid;
begin
  perform app.require_actor(p_store_id, p_actor_id, array['owner']);
  select * into v_counter from app.invoice_counters where store_id = p_store_id for update;
  if v_counter.last_number + 1 <> p_invoice_number or v_counter.last_hash <> p_previous_hash then
    raise exception 'the counter moved during issuing' using errcode = 'MC027';
  end if;

  insert into app.documents (store_id, kind, refers_to_document_id, refers_to_kind,
                             invoice_number, previous_hash, hash, issued_by, vat_rate_bp,
                             line_count, net_halalas, vat_halalas, total_with_vat_halalas,
                             rounding_halalas, payable_halalas, signed_xml, qr)
  values (p_store_id, 'credit_note', p_invoice_id, 'invoice', p_invoice_number, p_previous_hash,
          p_hash, p_actor_id, (p_note ->> 'vatRateBasisPoints')::integer,
          jsonb_array_length(p_note -> 'lines'), (p_note ->> 'netHalalas')::bigint,
          (p_note ->> 'vatHalalas')::bigint, (p_note ->> 'totalWithVatHalalas')::bigint,
          (p_note ->> 'roundingHalalas')::bigint, (p_note ->> 'payableHalalas')::bigint,
          p_signed_xml, p_qr)
  returning id into v_document_id;

  insert into app.document_lines (store_id, document_id, kind, line_no, item_name,
                                  unit_price_halalas, quantity, vat_rate_bp, gross_halalas,
                                  net_halalas, vat_halalas, net_with_vat_halalas,
                                  invoice_line_id, sold_quantity, sold_net_halalas,
                                  quantity_already_refunded)
  select p_store_id, v_document_id, 'credit_note', refund.ordinality::integer, sold.item_name,
         sold.unit_price_halalas, (refund.value ->> 'quantity')::bigint, sold.vat_rate_bp,
         (refund.value ->> 'grossHalalas')::bigint, (refund.value ->> 'netHalalas')::bigint,
         (refund.value ->> 'vatHalalas')::bigint, (refund.value ->> 'netWithVatHalalas')::bigint,
         sold.id, sold.quantity, sold.net_halalas,
         (refund.value ->> 'quantityAlreadyRefunded')::bigint
    from jsonb_array_elements(p_note -> 'lines') with ordinality as refund(value, ordinality)
    join app.document_lines sold
      on sold.id = (refund.value ->> 'invoiceLineId')::bigint and sold.document_id = p_invoice_id
   order by refund.ordinality;

  update app.invoice_counters set last_number = p_invoice_number, last_hash = p_hash
   where store_id = p_store_id;
  insert into app.zatca_outbox (document_id, store_id) values (v_document_id, p_store_id);
  perform app.write_audit(p_store_id, p_actor_id, null, 'document.issued', 'document',
    v_document_id::text, p_request_id,
    jsonb_build_object('kind', 'credit_note', 'number', p_invoice_number,
                       'refersTo', p_invoice_id));
  return app.store_idempotent_response(p_store_id, p_idempotency_key, 'credit_note.create',
                                       p_request_fingerprint, 201,
                                       app.document_json(v_document_id));
end;
$$;

-- ---------------------------------------------------------------------------------------
-- DB-12, DB-13: the server role may call these functions; nobody else may.
-- ---------------------------------------------------------------------------------------
revoke execute on all functions in schema app from public;

grant execute on function
  app.write_audit(uuid, uuid, uuid, text, text, text, uuid, jsonb),
  app.require_actor(uuid, uuid, text[]),
  app.require_device(uuid, uuid),
  app.claim_idempotency_key(uuid, uuid, text, text),
  app.store_idempotent_response(uuid, uuid, text, text, integer, jsonb),
  app.sale_json(uuid),
  app.document_json(uuid),
  app.create_store(text, text, text, text, text, text, text, text, text, text, text, uuid),
  app.create_item(uuid, uuid, text, bigint, uuid),
  app.update_item(uuid, uuid, uuid, text, bigint, boolean, uuid),
  app.create_cashier(uuid, uuid, text, text, text, uuid),
  app.reset_pin(uuid, uuid, uuid, text, uuid),
  app.set_user_enabled(uuid, uuid, uuid, boolean, uuid),
  app.create_enrolment_code(uuid, uuid, text, text, integer, uuid),
  app.enrol_device(text, text, uuid),
  app.revoke_device(uuid, uuid, uuid, uuid),
  app.find_device(text),
  app.begin_sign_in(text, text),
  app.finish_sign_in(uuid, uuid, uuid, boolean, text, integer, uuid),
  app.find_session(text, text),
  app.end_session(uuid, uuid, uuid),
  app.create_sale(uuid, uuid, uuid, uuid, text, uuid, jsonb),
  app.cancel_sale(uuid, uuid, uuid, uuid, uuid, text, uuid),
  app.record_payment(uuid, uuid, uuid, uuid, uuid, text, text, text, uuid),
  app.begin_issue(uuid, uuid),
  app.finish_issue(uuid, uuid, uuid, uuid, uuid, bigint, text, text, text, text),
  app.begin_credit_note(uuid, uuid, uuid, uuid, text, jsonb),
  app.finish_credit_note(uuid, uuid, uuid, uuid, text, uuid, bigint, text, text, text, text, jsonb)
  to app_server;
