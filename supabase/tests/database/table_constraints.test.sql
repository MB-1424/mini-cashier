-- DB-1: every named CHECK and UNIQUE constraint rejects the one wrong value it exists for.
-- Rows are written directly (as the table owner) so that each statement breaks exactly one
-- rule; the write functions are tested in write_functions.test.sql.
begin;
select plan(110);

-- Fixture: one store with its owner and counter, a cashier, an item, an enrolled device,
-- one open sale with its line, and one issued invoice with its line.
select app.create_store('Fixture Shop', '399999999900003', '1010010000', 'Street', '2322',
  '2323', 'District', 'Riyadh', '23333', '900', 'Owner', null) ->> 'storeId' as store_id \gset
insert into app.users (store_id, role, code, display_name, pin_hash)
  values (:'store_id', 'cashier', '1001', 'Cashier', repeat('h', 40))
  returning id as cashier_id \gset
insert into app.items (store_id, name, price_halalas) values (:'store_id', 'Item at 50.00', 5000)
  returning id as item_id \gset
insert into app.devices (store_id, name, token_hash, enrolled_at)
  values (:'store_id', 'Handheld', repeat('d', 64), now()) returning id as device_id \gset
insert into app.sales (store_id, cashier_id, device_id, vat_rate_bp, line_count, net_halalas,
  vat_halalas, total_with_vat_halalas, rounding_halalas, payable_halalas)
  values (:'store_id', :'cashier_id', :'device_id', 1500, 1, 13043, 1956, 14999, 1, 15000)
  returning id as sale_id \gset
insert into app.sale_lines (store_id, sale_id, line_no, item_id, item_name, unit_price_halalas,
  quantity, vat_rate_bp, gross_halalas, net_halalas, vat_halalas, net_with_vat_halalas)
  values (:'store_id', :'sale_id', 1, :'item_id', 'Item at 50.00', 5000, 3, 1500, 15000, 13043,
  1956, 14999);
insert into app.documents (store_id, kind, sale_id, invoice_number, previous_hash, hash,
  issued_by, vat_rate_bp, line_count, net_halalas, vat_halalas, total_with_vat_halalas,
  rounding_halalas, payable_halalas, signed_xml, qr)
  values (:'store_id', 'invoice', :'sale_id', 1, app.first_previous_hash(), 'hash-1',
  :'cashier_id', 1500, 1, 13043, 1956, 14999, 1, 15000, '<xml/>', 'qr')
  returning id as invoice_id \gset
insert into app.document_lines (store_id, document_id, kind, line_no, item_name,
  unit_price_halalas, quantity, vat_rate_bp, gross_halalas, net_halalas, vat_halalas,
  net_with_vat_halalas)
  values (:'store_id', :'invoice_id', 'invoice', 1, 'Item at 50.00', 5000, 3, 1500, 15000, 13043,
  1956, 14999) returning id as invoice_line_id \gset
insert into app.documents (store_id, kind, refers_to_document_id, refers_to_kind, invoice_number,
  previous_hash, hash, issued_by, vat_rate_bp, line_count, net_halalas, vat_halalas,
  total_with_vat_halalas, rounding_halalas, payable_halalas, signed_xml, qr)
  values (:'store_id', 'credit_note', :'invoice_id', 'invoice', 2, 'hash-1', 'hash-2',
  :'cashier_id', 1500, 1, 4348, 652, 5000, 0, 5000, '<xml/>', 'qr')
  returning id as credit_note_id \gset
insert into app.document_lines (store_id, document_id, kind, line_no, item_name,
  unit_price_halalas, quantity, vat_rate_bp, gross_halalas, net_halalas, vat_halalas,
  net_with_vat_halalas, invoice_line_id, sold_quantity, sold_net_halalas, quantity_already_refunded)
  values (:'store_id', :'credit_note_id', 'credit_note', 1, 'Item at 50.00', 5000, 1, 1500, 5000,
  4348, 652, 5000, :'invoice_line_id', 3, 13043, 0);

-- ---------------------------------------------------------------------------------- stores
create function pg_temp.bad_store(p_column text, p_value text) returns text language sql as $$
  select format(
    'insert into app.stores (name, vat_number, commercial_registration, street, building_number,
       additional_number, district, city, postal_code, country_code, vat_rate_bp, currency)
     select name, vat_number, commercial_registration, street, building_number,
       additional_number, district, city, postal_code, country_code, vat_rate_bp, currency
     from jsonb_populate_record(null::app.stores, %L::jsonb)',
    jsonb_build_object('name', 'Shop', 'vat_number', '399999999900003',
      'commercial_registration', '1010010000', 'street', 'Street', 'building_number', '2322',
      'additional_number', '2323', 'district', 'District', 'city', 'Riyadh',
      'postal_code', '23333', 'country_code', 'SA', 'vat_rate_bp', 1500, 'currency', 'SAR')
    || jsonb_build_object(p_column, p_value))
$$;

select throws_like(pg_temp.bad_store('name', ''), '%stores_name_check%', 'a store has a name');
select throws_like(pg_temp.bad_store('vat_number', '123456789012345'), '%stores_vat_number_check%',
  'a VAT number is 15 digits that start and end with 3');
select throws_like(pg_temp.bad_store('commercial_registration', '12'),
  '%stores_commercial_registration_check%', 'a commercial registration is 10 digits');
select throws_like(pg_temp.bad_store('street', ''), '%stores_street_check%', 'a store has a street');
select throws_like(pg_temp.bad_store('building_number', '12'), '%stores_building_number_check%',
  'a building number is 4 digits');
select throws_like(pg_temp.bad_store('additional_number', 'abcd'),
  '%stores_additional_number_check%', 'an additional number is 4 digits');
select throws_like(pg_temp.bad_store('district', ''), '%stores_district_check%',
  'a store has a district');
select throws_like(pg_temp.bad_store('city', ''), '%stores_city_check%', 'a store has a city');
select throws_like(pg_temp.bad_store('postal_code', '123'), '%stores_postal_code_check%',
  'a postal code is 5 digits');
select throws_like(pg_temp.bad_store('country_code', 'AE'), '%stores_country_code_check%',
  'the store is in Saudi Arabia');
select throws_like(pg_temp.bad_store('vat_rate_bp', '10001'), '%stores_vat_rate_bp_check%',
  'a VAT rate is between 0% and 100%');
select throws_like(pg_temp.bad_store('currency', 'USD'), '%stores_currency_check%',
  'the currency is SAR (MON-9)');

-- ----------------------------------------------------------------------------------- users
select throws_like(
  format($$insert into app.users (store_id, role, code, display_name) values (%L, 'owner', '900', 'Again')$$, :'store_id'),
  '%users_store_id_code_key%', 'a user code is used once per store');
select throws_like(
  format($$insert into app.users (store_id, role, code, display_name) values (%L, 'admin', '901', 'X')$$, :'store_id'),
  '%users_role_check%', 'a user is an owner, a cashier or support');
select throws_like(
  format($$insert into app.users (store_id, role, code, display_name) values (%L, 'owner', 'ab', 'X')$$, :'store_id'),
  '%users_code_check%', 'a user code is 3 to 8 digits');
select throws_like(
  format($$insert into app.users (store_id, role, code, display_name) values (%L, 'owner', '902', '')$$, :'store_id'),
  '%users_display_name_check%', 'a user has a display name');
select throws_like(
  format($$insert into app.users (store_id, role, code, display_name, pin_hash) values (%L, 'cashier', '903', 'X', 'short')$$, :'store_id'),
  '%users_pin_hash_check%', 'a PIN hash has the length of a real hash');
select throws_like(
  format($$insert into app.users (store_id, role, code, display_name) values (%L, 'cashier', '904', 'X')$$, :'store_id'),
  '%users_role_pin_hash_check%', 'a cashier always has a PIN');
select throws_like(
  format($$update app.users set failed_pin_attempts = 6, locked_at = now() where id = %L$$, :'cashier_id'),
  '%users_failed_pin_attempts_check%', 'failed PIN attempts stop at 5');
select throws_like(
  format($$update app.users set failed_pin_attempts = 5 where id = %L$$, :'cashier_id'),
  '%users_failed_pin_attempts_locked_at_check%',
  'the fifth failed attempt and the lock go together (SEC-3)');

-- --------------------------------------------------------------------------------- devices
select throws_like(
  format($$insert into app.devices (store_id, name, token_hash, enrolled_at) values (%L, 'Twin', repeat('d', 64), now())$$, :'store_id'),
  '%devices_token_hash_key%', 'a device token is unique');
select throws_like(
  format($$insert into app.devices (store_id, name, enrolment_code_hash, enrolment_expires_at)
           values (%L, 'A', repeat('e', 64), now() + interval '1 hour'),
                  (%L, 'B', repeat('e', 64), now() + interval '1 hour')$$, :'store_id', :'store_id'),
  '%devices_enrolment_code_hash_key%', 'an enrolment code is unique');
select throws_like(
  format($$insert into app.devices (store_id, name) values (%L, '')$$, :'store_id'),
  '%devices_name_check%', 'a device has a name');
select throws_like(
  format($$insert into app.devices (store_id, name, enrolment_code_hash, enrolment_expires_at) values (%L, 'X', 'abc', now())$$, :'store_id'),
  '%devices_enrolment_code_hash_check%', 'an enrolment code is stored as a SHA-256 hash');
select throws_like(
  format($$insert into app.devices (store_id, name, token_hash, enrolled_at) values (%L, 'X', 'abc', now())$$, :'store_id'),
  '%devices_token_hash_check%', 'a device token is stored as a SHA-256 hash');
select throws_like(
  format($$insert into app.devices (store_id, name, enrolment_code_hash) values (%L, 'X', repeat('f', 64))$$, :'store_id'),
  '%devices_enrolment_code_hash_enrolment_expires_at_check%', 'an enrolment code always expires');
select throws_like(
  format($$insert into app.devices (store_id, name, token_hash) values (%L, 'X', repeat('g', 64))$$, :'store_id'),
  '%devices_token_hash_enrolled_at_check%', 'a device with a token is enrolled');
select throws_like(
  format($$insert into app.devices (store_id, name, enrolment_code_hash, enrolment_expires_at, token_hash, enrolled_at)
           values (%L, 'X', repeat('h', 64), now(), repeat('i', 64), now())$$, :'store_id'),
  '%devices_enrolment_code_hash_token_hash_check%',
  'an enrolment code is either waiting or used, never both');

-- -------------------------------------------------------------------------------- sessions
insert into app.sessions (store_id, user_id, device_id, token_hash, expires_at)
  values (:'store_id', :'cashier_id', :'device_id', repeat('s', 64), now() + interval '1 hour');
select throws_like(
  format($$insert into app.sessions (store_id, user_id, device_id, token_hash, expires_at) values (%L, %L, %L, repeat('s', 64), now() + interval '1 hour')$$, :'store_id', :'cashier_id', :'device_id'),
  '%sessions_token_hash_key%', 'a session token is unique');
select throws_like(
  format($$insert into app.sessions (store_id, user_id, device_id, token_hash, expires_at) values (%L, %L, %L, 'abc', now() + interval '1 hour')$$, :'store_id', :'cashier_id', :'device_id'),
  '%sessions_token_hash_check%', 'a session token is stored as a SHA-256 hash');
select throws_like(
  format($$insert into app.sessions (store_id, user_id, device_id, token_hash, expires_at) values (%L, %L, %L, repeat('t', 64), now() - interval '1 second')$$, :'store_id', :'cashier_id', :'device_id'),
  '%sessions_expires_at_check%', 'a session ends after it starts');

-- ----------------------------------------------------------------------------------- items
select throws_like(
  format($$insert into app.items (store_id, name, price_halalas) values (%L, '', 100)$$, :'store_id'),
  '%items_name_check%', 'an item has a name');
select throws_like(
  format($$insert into app.items (store_id, name, price_halalas) values (%L, 'X', -1)$$, :'store_id'),
  '%items_price_halalas_check%', 'an item price is between 0 and 1,000,000.00');

-- ----------------------------------------------------------------------------------- sales
create function pg_temp.bad_sale(p_changes jsonb) returns text language sql as $$
  select format(
    'insert into app.sales (store_id, cashier_id, device_id, status, currency, vat_rate_bp,
       line_count, net_halalas, vat_halalas, total_with_vat_halalas, rounding_halalas,
       payable_halalas, cancelled_at)
     select store_id, cashier_id, device_id, status, currency, vat_rate_bp, line_count,
       net_halalas, vat_halalas, total_with_vat_halalas, rounding_halalas, payable_halalas,
       cancelled_at
     from jsonb_populate_record(null::app.sales, %L::jsonb)',
    (select to_jsonb(s) - 'id' - 'created_at' from app.sales s limit 1) || p_changes)
$$;

select throws_like(pg_temp.bad_sale('{"status": "void"}'), '%sales_status_check%',
  'a sale is open, paid or cancelled');
select throws_like(pg_temp.bad_sale('{"status": "cancelled"}'), '%sales_status_cancelled_at_check%',
  'a cancelled sale records when');
select throws_like(pg_temp.bad_sale('{"currency": "USD"}'), '%sales_currency_check%',
  'a sale is in SAR (MON-9)');
select throws_like(pg_temp.bad_sale('{"vat_rate_bp": 10001, "net_halalas": 0, "vat_halalas": 0,
  "total_with_vat_halalas": 0, "rounding_halalas": 0, "payable_halalas": 0}'),
  '%sales_vat_rate_bp_check%', 'a sale VAT rate is between 0% and 100%');
select throws_like(pg_temp.bad_sale('{"line_count": 0}'), '%sales_line_count_check%',
  'a sale has 1 to 200 lines');
select throws_like(pg_temp.bad_sale('{"net_halalas": -1}'), '%sales_net_halalas_check%',
  'a sale net is not negative');
select throws_like(pg_temp.bad_sale('{"vat_halalas": 1955, "total_with_vat_halalas": 14998,
  "rounding_halalas": 1, "payable_halalas": 14999}'),
  '%sales_vat_halalas_check%', 'a sale VAT is the VAT of its net (D-13 rule 4)');
select throws_like(pg_temp.bad_sale('{"total_with_vat_halalas": 15000, "rounding_halalas": 0}'),
  '%sales_total_with_vat_halalas_check%', 'a sale total is its net plus its VAT (D-13 rule 5)');
select throws_like(pg_temp.bad_sale('{"payable_halalas": 15001}'), '%sales_payable_halalas_check%',
  'a sale payable is its total plus its rounding (D-13 rule 6)');
select throws_like(pg_temp.bad_sale('{"rounding_halalas": 2, "payable_halalas": 15001}'),
  '%sales_rounding_halalas_check%', 'a sale rounding stays within the bound for its lines');

-- ------------------------------------------------------------------------------ sale lines
create function pg_temp.bad_sale_line(p_changes jsonb) returns text language sql as $$
  select format(
    'insert into app.sale_lines (store_id, sale_id, line_no, item_id, item_name,
       unit_price_halalas, quantity, vat_rate_bp, gross_halalas, net_halalas, vat_halalas,
       net_with_vat_halalas)
     select store_id, sale_id, line_no, item_id, item_name, unit_price_halalas, quantity,
       vat_rate_bp, gross_halalas, net_halalas, vat_halalas, net_with_vat_halalas
     from jsonb_populate_record(null::app.sale_lines, %L::jsonb)',
    (select to_jsonb(l) - 'id' - 'created_at' from app.sale_lines l limit 1)
      || '{"line_no": 2}'::jsonb || p_changes)
$$;

select throws_like(pg_temp.bad_sale_line('{"line_no": 1}'), '%sale_lines_sale_id_line_no_key%',
  'a line number is used once per sale');
select throws_like(pg_temp.bad_sale_line('{"line_no": 0}'), '%sale_lines_line_no_check%',
  'a line number is between 1 and 200');
select throws_like(pg_temp.bad_sale_line('{"item_name": ""}'), '%sale_lines_item_name_check%',
  'a sale line keeps the item name');
select throws_like(pg_temp.bad_sale_line(jsonb_build_object('unit_price_halalas', 100000001,
  'quantity', 1, 'gross_halalas', 100000001,
  'net_halalas', app.net_of_gross(100000001, 1500),
  'vat_halalas', app.vat_of_net(app.net_of_gross(100000001, 1500), 1500),
  'net_with_vat_halalas', app.net_of_gross(100000001, 1500)
    + app.vat_of_net(app.net_of_gross(100000001, 1500), 1500))),
  '%sale_lines_unit_price_halalas_check%', 'a unit price is at most 1,000,000.00');
select throws_like(pg_temp.bad_sale_line('{"quantity": 0, "gross_halalas": 0, "net_halalas": 0,
  "vat_halalas": 0, "net_with_vat_halalas": 0}'), '%sale_lines_quantity_check%',
  'a quantity is a whole number of at least one (MON-7)');
select throws_like(pg_temp.bad_sale_line('{"gross_halalas": 14999}'), '%sale_lines_gross_halalas_check%',
  'a line shelf amount is unit price times quantity');
select throws_like(pg_temp.bad_sale_line('{"net_halalas": 13044}'), '%sale_lines_net_halalas_check%',
  'a line net is taken out of its shelf amount (D-13 rule 2)');
select throws_like(pg_temp.bad_sale_line('{"vat_halalas": 1957, "net_with_vat_halalas": 15000}'),
  '%sale_lines_vat_halalas_check%', 'a line VAT is the VAT of its net (D-13 rule 3)');
select throws_like(pg_temp.bad_sale_line('{"net_with_vat_halalas": 15000}'),
  '%sale_lines_net_with_vat_halalas_check%', 'a line amount with VAT is its net plus its VAT');

-- -------------------------------------------------------------------------------- payments
create function pg_temp.bad_payment(p_changes jsonb) returns text language sql as $$
  select format(
    'insert into app.payments (store_id, sale_id, intent_uuid, request_fingerprint, method,
       state, amount_halalas, reference, approved_by, resolved_at)
     select store_id, sale_id, intent_uuid, request_fingerprint, method, state,
       amount_halalas, reference, approved_by, resolved_at
     from jsonb_populate_record(null::app.payments, %L::jsonb)',
    jsonb_build_object('store_id', current_setting('fixture.store_id'),
      'sale_id', current_setting('fixture.sale_id'), 'intent_uuid', gen_random_uuid(),
      'request_fingerprint', repeat('f', 64), 'method', 'cash', 'state', 'declined',
      'amount_halalas', 15000, 'resolved_at', now()) || p_changes)
$$;
select set_config('fixture.store_id', :'store_id', true), set_config('fixture.sale_id', :'sale_id', true),
       set_config('fixture.cashier_id', :'cashier_id', true);

insert into app.payments (store_id, sale_id, intent_uuid, request_fingerprint, method, state,
  amount_halalas, resolved_at)
  values (:'store_id', :'sale_id', '00000000-0000-4000-8000-000000000001', repeat('f', 64), 'cash',
  'declined', 15000, now());
select throws_like(pg_temp.bad_payment('{"intent_uuid": "00000000-0000-4000-8000-000000000001"}'),
  '%payments_store_id_intent_uuid_key%', 'a payment intent id is used once per store');
select throws_like(pg_temp.bad_payment('{"request_fingerprint": "x"}'),
  '%payments_request_fingerprint_check%', 'a payment keeps the SHA-256 fingerprint of its request');
select throws_like(pg_temp.bad_payment('{"method": "cheque"}'), '%payments_method_check%',
  'a payment is cash or a recorded card payment (plan A4)');
select throws_like(pg_temp.bad_payment('{"state": "done"}'), '%payments_state_check%',
  'a payment is pending, approved, declined or unknown (plan E8)');
select throws_like(pg_temp.bad_payment('{"amount_halalas": -1}'), '%payments_amount_halalas_check%',
  'a payment amount is not negative');
select throws_like(pg_temp.bad_payment('{"method": "card_recorded", "reference": ""}'),
  '%payments_reference_check%', 'a card reference is 1 to 64 characters');
select throws_like(pg_temp.bad_payment('{"state": "approved"}'),
  '%payments_state_approved_by_check%', 'an approved payment names who approved it (O9)');
select throws_like(pg_temp.bad_payment(jsonb_build_object('method', 'card_recorded',
  'state', 'approved', 'approved_by', current_setting('fixture.cashier_id'))),
  '%payments_method_state_reference_check%',
  'an approved card payment carries the approval reference (O9)');
select throws_like(pg_temp.bad_payment('{"reference": "R1"}'), '%payments_method_reference_check%',
  'a cash payment has no card reference');
select throws_like(pg_temp.bad_payment('{"state": "pending"}'), '%payments_state_resolved_at_check%',
  'a pending payment is not resolved yet');
insert into app.payments (store_id, sale_id, intent_uuid, request_fingerprint, method, amount_halalas)
  values (:'store_id', :'sale_id', gen_random_uuid(), repeat('f', 64), 'cash', 15000);
select throws_like(pg_temp.bad_payment('{"state": "pending", "resolved_at": null}'),
  '%payments_sale_id_key%', 'a sale has at most one payment that is not declined (no split payments)');

-- ------------------------------------------------------------------------ invoice counters
select throws_like(
  format($$update app.invoice_counters set last_number = -1 where store_id = %L$$, :'store_id'),
  '%invoice_counters_last_number_check%', 'the counter is never negative');
select throws_like(
  format($$update app.invoice_counters set last_hash = '' where store_id = %L$$, :'store_id'),
  '%invoice_counters_last_hash_check%', 'the counter always holds the last hash');

-- ------------------------------------------------------------------------------- documents
create function pg_temp.bad_document(p_changes jsonb) returns text language sql as $$
  select format(
    'insert into app.documents (store_id, kind, sale_id, refers_to_document_id, refers_to_kind,
       invoice_number, previous_hash, hash, issued_by, currency, vat_rate_bp, line_count,
       net_halalas, vat_halalas, total_with_vat_halalas, rounding_halalas, payable_halalas,
       signed_xml, qr)
     select store_id, kind, sale_id, refers_to_document_id, refers_to_kind, invoice_number,
       previous_hash, hash, issued_by, currency, vat_rate_bp, line_count, net_halalas,
       vat_halalas, total_with_vat_halalas, rounding_halalas, payable_halalas, signed_xml, qr
     from jsonb_populate_record(null::app.documents, %L::jsonb)',
    (select to_jsonb(d) - 'id' - 'created_at' - 'issued_at' from app.documents d
      where kind = 'invoice' limit 1)
      || '{"sale_id": null, "kind": "credit_note", "refers_to_kind": "invoice",
           "invoice_number": 3, "previous_hash": "hash-2", "hash": "hash-3"}'::jsonb
      || jsonb_build_object('refers_to_document_id',
           (select id from app.documents where kind = 'invoice' limit 1))
      || p_changes)
$$;

select throws_like(pg_temp.bad_document('{"invoice_number": 1, "previous_hash": "hash-x"}'),
  '%documents_store_id_invoice_number_key%', 'a document number is used once per store (O6)');
select throws_like(pg_temp.bad_document('{"previous_hash": "hash-1"}'),
  '%documents_store_id_previous_hash_key%', 'two documents never follow the same predecessor (O7)');
select throws_like(pg_temp.bad_document('{"hash": "hash-1"}'), '%documents_store_id_hash_key%',
  'a document hash is unique in its store');
select throws_like(pg_temp.bad_document('{"kind": "receipt"}'), '%documents_kind_check%',
  'a document is an invoice or a credit note');
select throws_like(pg_temp.bad_document('{"kind": "invoice", "refers_to_document_id": null,
  "refers_to_kind": null}'), '%documents_kind_sale_id_check%', 'an invoice belongs to a sale');
select throws_like(pg_temp.bad_document('{"refers_to_document_id": null, "refers_to_kind": null}'),
  '%documents_kind_refers_to_document_id_check%', 'a credit note cites an invoice (O10)');
select throws_like(pg_temp.bad_document('{"refers_to_kind": "credit_note"}'),
  '%documents_refers_to_kind_check%', 'a credit note cites an invoice, not another credit note');
select throws_like(pg_temp.bad_document('{"invoice_number": 0}'), '%documents_invoice_number_check%',
  'document numbers start at 1');
select throws_like(pg_temp.bad_document('{"previous_hash": ""}'), '%documents_previous_hash_check%',
  'a document holds its previous hash');
select throws_like(pg_temp.bad_document('{"hash": "hash-2"}'), '%documents_hash_check%',
  'a document hash differs from its previous hash');
select throws_like(pg_temp.bad_document('{"currency": "USD"}'), '%documents_currency_check%',
  'a document is in SAR (MON-9)');
select throws_like(pg_temp.bad_document('{"vat_rate_bp": 10001, "net_halalas": 0, "vat_halalas": 0,
  "total_with_vat_halalas": 0, "rounding_halalas": 0, "payable_halalas": 0}'),
  '%documents_vat_rate_bp_check%', 'a document VAT rate is between 0% and 100%');
select throws_like(pg_temp.bad_document('{"line_count": 0}'), '%documents_line_count_check%',
  'a document has 1 to 200 lines');
select throws_like(pg_temp.bad_document('{"net_halalas": -1}'), '%documents_net_halalas_check%',
  'a document net is not negative');
select throws_like(pg_temp.bad_document('{"vat_halalas": 1955, "total_with_vat_halalas": 14998,
  "rounding_halalas": 1, "payable_halalas": 14999}'), '%documents_vat_halalas_check%',
  'a document VAT is the VAT of its net (O3)');
select throws_like(pg_temp.bad_document('{"total_with_vat_halalas": 15000, "rounding_halalas": 0}'),
  '%documents_total_with_vat_halalas_check%', 'a document total is its net plus its VAT (O3)');
select throws_like(pg_temp.bad_document('{"payable_halalas": 15001}'),
  '%documents_payable_halalas_check%', 'a document payable is its total plus its rounding (O3)');
select throws_like(pg_temp.bad_document('{"rounding_halalas": 2, "payable_halalas": 15001}'),
  '%documents_rounding_halalas_check%', 'a document rounding stays within the bound (O3)');
select throws_like(pg_temp.bad_document('{"signed_xml": ""}'), '%documents_signed_xml_check%',
  'a document keeps its signed XML');
select throws_like(pg_temp.bad_document('{"qr": ""}'), '%documents_qr_check%',
  'a document keeps its QR text');
select throws_like(
  pg_temp.bad_document(jsonb_build_object('kind', 'invoice', 'refers_to_document_id', null,
    'refers_to_kind', null, 'sale_id', :'sale_id')),
  '%documents_sale_id_key%', 'a sale has at most one invoice (O8)');

-- -------------------------------------------------------------------------- document lines
create function pg_temp.bad_document_line(p_changes jsonb) returns text language sql as $$
  select format(
    'insert into app.document_lines (store_id, document_id, kind, line_no, item_name,
       unit_price_halalas, quantity, vat_rate_bp, gross_halalas, net_halalas, vat_halalas,
       net_with_vat_halalas, invoice_line_id, sold_quantity, sold_net_halalas,
       quantity_already_refunded)
     select store_id, document_id, kind, line_no, item_name, unit_price_halalas, quantity,
       vat_rate_bp, gross_halalas, net_halalas, vat_halalas, net_with_vat_halalas,
       invoice_line_id, sold_quantity, sold_net_halalas, quantity_already_refunded
     from jsonb_populate_record(null::app.document_lines, %L::jsonb)',
    (select to_jsonb(l) - 'id' - 'created_at' from app.document_lines l
      where kind = 'invoice' limit 1) || '{"line_no": 2}'::jsonb || p_changes)
$$;

select throws_like(pg_temp.bad_document_line('{"line_no": 1}'),
  '%document_lines_document_id_line_no_key%', 'a line number is used once per document');
select throws_like(
  pg_temp.bad_document_line(jsonb_build_object('document_id', :'credit_note_id',
    'kind', 'credit_note', 'quantity', 1, 'gross_halalas', 5000, 'net_halalas', 4348,
    'vat_halalas', 652, 'net_with_vat_halalas', 5000, 'invoice_line_id', :'invoice_line_id',
    'sold_quantity', 3, 'sold_net_halalas', 13043, 'quantity_already_refunded', 0)),
  '%document_lines_invoice_line_id_quantity_already_refunded_key%',
  'two refunds never claim the same units of a line (O10)');
select throws_like(pg_temp.bad_document_line('{"kind": "x"}'), '%document_lines_kind_check%',
  'a document line belongs to an invoice or a credit note');
select throws_like(pg_temp.bad_document_line('{"line_no": 0}'), '%document_lines_line_no_check%',
  'a document line number is between 1 and 200');
select throws_like(pg_temp.bad_document_line('{"item_name": ""}'),
  '%document_lines_item_name_check%', 'a document line keeps the item name');
select throws_like(pg_temp.bad_document_line(jsonb_build_object('unit_price_halalas', 100000001,
  'quantity', 1, 'gross_halalas', 100000001,
  'net_halalas', app.net_of_gross(100000001, 1500),
  'vat_halalas', app.vat_of_net(app.net_of_gross(100000001, 1500), 1500),
  'net_with_vat_halalas', app.net_of_gross(100000001, 1500)
    + app.vat_of_net(app.net_of_gross(100000001, 1500), 1500))),
  '%document_lines_unit_price_halalas_check%', 'a document unit price is at most 1,000,000.00');
select throws_like(pg_temp.bad_document_line('{"quantity": 0, "gross_halalas": 0,
  "net_halalas": 0, "vat_halalas": 0, "net_with_vat_halalas": 0}'),
  '%document_lines_quantity_check%', 'a document quantity is at least one');
select throws_like(pg_temp.bad_document_line('{"gross_halalas": 14999}'),
  '%document_lines_gross_halalas_check%', 'a document line shelf amount is price times quantity');
select throws_like(pg_temp.bad_document_line('{"kind": "credit_note"}'),
  '%document_lines_kind_invoice_line_id_check%', 'a credit note line cites the invoice line it returns');
select throws_like(
  pg_temp.bad_document_line(jsonb_build_object('document_id', :'credit_note_id',
    'kind', 'credit_note', 'quantity', 2, 'gross_halalas', 10000,
    'net_halalas', app.allocated_slice(13043, 2, 2, 3),
    'vat_halalas', app.vat_of_net(app.allocated_slice(13043, 2, 2, 3), 1500),
    'net_with_vat_halalas', app.allocated_slice(13043, 2, 2, 3)
      + app.vat_of_net(app.allocated_slice(13043, 2, 2, 3), 1500),
    'invoice_line_id', :'invoice_line_id',
    'sold_quantity', 3, 'sold_net_halalas', 13043, 'quantity_already_refunded', 2)),
  '%document_lines_quantity_already_refunded_check%',
  'a refund never returns more units than were sold (O10)');
select throws_like(pg_temp.bad_document_line('{"net_halalas": 13044}'),
  '%document_lines_net_halalas_check%', 'an invoice line net follows D-13 rule 2 (O3)');
select throws_like(pg_temp.bad_document_line('{"vat_halalas": 1957, "net_with_vat_halalas": 15000}'),
  '%document_lines_vat_halalas_check%', 'a document line VAT is the VAT of its net (O3)');
select throws_like(pg_temp.bad_document_line('{"net_with_vat_halalas": 15000}'),
  '%document_lines_net_with_vat_halalas_check%', 'a document line amount with VAT is net plus VAT');

-- ------------------------------------------------------------- outbox, submissions, audit
select throws_like(
  format($$insert into app.zatca_outbox (document_id, store_id, state) values (%L, %L, 'sent')$$, :'invoice_id', :'store_id'),
  '%zatca_outbox_state_check%', 'an outbox state is one of the four reporting states');
select throws_like(
  format($$insert into app.zatca_outbox (document_id, store_id, attempts) values (%L, %L, -1)$$, :'invoice_id', :'store_id'),
  '%zatca_outbox_attempts_check%', 'outbox attempts are not negative');
select throws_like(
  format($$insert into app.zatca_outbox (document_id, store_id, last_error_code) values (%L, %L, '')$$, :'invoice_id', :'store_id'),
  '%zatca_outbox_last_error_code_check%', 'an outbox error code is 1 to 100 characters');
select throws_like(
  format($$insert into app.zatca_submissions (store_id, document_id, outcome) values (%L, %L, 'sent')$$, :'store_id', :'invoice_id'),
  '%zatca_submissions_outcome_check%', 'a submission outcome is reported, rejected or failed');
select throws_like(
  format($$insert into app.zatca_submissions (store_id, document_id, outcome, http_status) values (%L, %L, 'reported', 99)$$, :'store_id', :'invoice_id'),
  '%zatca_submissions_http_status_check%', 'a submission HTTP status is a real status');
select throws_like(
  format($$insert into app.audit_log (store_id, action, entity, entity_id) values (%L, 'Created', 'sale', '1')$$, :'store_id'),
  '%audit_log_action_check%', 'an audit action is written as entity.verb');
select throws_like(
  format($$insert into app.audit_log (store_id, action, entity, entity_id) values (%L, 'sale.created', '', '1')$$, :'store_id'),
  '%audit_log_entity_check%', 'an audit row names the entity');
select throws_like(
  format($$insert into app.audit_log (store_id, action, entity, entity_id) values (%L, 'sale.created', 'sale', '')$$, :'store_id'),
  '%audit_log_entity_id_check%', 'an audit row names the entity id');
select throws_like(
  format($$insert into app.idempotency_keys (store_id, key, operation, request_fingerprint, response_status, response_body) values (%L, gen_random_uuid(), 'x', repeat('f', 64), 201, '{}')$$, :'store_id'),
  '%idempotency_keys_operation_check%', 'an idempotency key names its operation');
select throws_like(
  format($$insert into app.idempotency_keys (store_id, key, operation, request_fingerprint, response_status, response_body) values (%L, gen_random_uuid(), 'sale.create', 'x', 201, '{}')$$, :'store_id'),
  '%idempotency_keys_request_fingerprint_check%', 'an idempotency key keeps the request fingerprint');
select throws_like(
  format($$insert into app.idempotency_keys (store_id, key, operation, request_fingerprint, response_status, response_body) values (%L, gen_random_uuid(), 'sale.create', repeat('f', 64), 100, '{}')$$, :'store_id'),
  '%idempotency_keys_response_status_check%', 'an idempotency key keeps a real HTTP status');

select * from finish();
rollback;
