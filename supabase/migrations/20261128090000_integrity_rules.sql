-- What:   the rules that one row cannot check: issued rows can never change (DB-6), a sale
--         and a payment move only forward, totals that span rows are re-checked at commit
--         (DB-1), an invoice exists if and only if its sale is paid and its payment approved
--         (DB-17), the counter and the hash chain stay gapless and unforked (DB-7, DB-8), and
--         refunds of one invoice line never overlap or exceed what was sold (DB-17).
-- Why:    outcomes O3, O5, O6, O7, O8 and O10. A calculation or ordering bug cannot be stored.
-- Risk:   none to data (the tables are empty). A wrong rule would reject valid writes; the
--         pgTAP tests and the API integration tests exercise every allowed path.
-- Verify: `npm run db:test` (integrity_rules.test.sql) and `npm run test:int`.

-- ZATCA's previous-invoice hash for the first document of a store: base64 of the hex
-- SHA-256 of "0".
create function app.first_previous_hash()
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select 'NWZlY2ViNjZmZmM4NmYzOGQ5NTI3ODZjNmQ2OTZjNzljMmRiYzIzOWRkNGU5MWI0NjcyOWQ3M2EyN2ZiNTdlOQ=='::text
$$;

-- ---------------------------------------------------------------------------------------
-- DB-6 (outcome O5): issued rows can never be updated, deleted or truncated, by any role.
-- ---------------------------------------------------------------------------------------

create function app.reject_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception '% rows cannot be % (DB-6)', tg_table_name, lower(tg_op)
    using errcode = 'MC010';
end;
$$;

create trigger documents_reject_update_delete before update or delete on app.documents
  for each row execute function app.reject_change();
create trigger documents_reject_truncate before truncate on app.documents
  for each statement execute function app.reject_change();
create trigger document_lines_reject_update_delete before update or delete on app.document_lines
  for each row execute function app.reject_change();
create trigger document_lines_reject_truncate before truncate on app.document_lines
  for each statement execute function app.reject_change();
create trigger sale_lines_reject_update_delete before update or delete on app.sale_lines
  for each row execute function app.reject_change();
create trigger sale_lines_reject_truncate before truncate on app.sale_lines
  for each statement execute function app.reject_change();
create trigger zatca_submissions_reject_update_delete before update or delete on app.zatca_submissions
  for each row execute function app.reject_change();
create trigger zatca_submissions_reject_truncate before truncate on app.zatca_submissions
  for each statement execute function app.reject_change();
create trigger audit_log_reject_update_delete before update or delete on app.audit_log
  for each row execute function app.reject_change();
create trigger audit_log_reject_truncate before truncate on app.audit_log
  for each statement execute function app.reject_change();
create trigger idempotency_keys_reject_update_delete before update or delete on app.idempotency_keys
  for each row execute function app.reject_change();
create trigger idempotency_keys_reject_truncate before truncate on app.idempotency_keys
  for each statement execute function app.reject_change();

-- Sales, payments, the counter and the outbox are never deleted either.
create trigger sales_reject_delete before delete on app.sales
  for each row execute function app.reject_change();
create trigger sales_reject_truncate before truncate on app.sales
  for each statement execute function app.reject_change();
create trigger payments_reject_delete before delete on app.payments
  for each row execute function app.reject_change();
create trigger payments_reject_truncate before truncate on app.payments
  for each statement execute function app.reject_change();
create trigger invoice_counters_reject_delete before delete on app.invoice_counters
  for each row execute function app.reject_change();
create trigger invoice_counters_reject_truncate before truncate on app.invoice_counters
  for each statement execute function app.reject_change();
create trigger zatca_outbox_reject_delete before delete on app.zatca_outbox
  for each row execute function app.reject_change();
create trigger zatca_outbox_reject_truncate before truncate on app.zatca_outbox
  for each statement execute function app.reject_change();

-- A sale is written once. Only its status moves, and only out of `open`.
create function app.guard_sale_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (to_jsonb(new) - array['status', 'cancelled_at']) is distinct from
     (to_jsonb(old) - array['status', 'cancelled_at']) then
    raise exception 'a sale''s lines and amounts cannot change (DB-6)' using errcode = 'MC011';
  end if;
  if old.status <> 'open' or new.status = 'open' then
    raise exception 'a sale moves only from open to paid or cancelled' using errcode = 'MC011';
  end if;
  return new;
end;
$$;

create trigger sales_guard_update before update on app.sales
  for each row execute function app.guard_sale_update();

-- A payment keeps its sale, method and amount. Its state moves forward only:
-- pending -> approved, declined or unknown; unknown -> approved or declined (plan E8).
create function app.guard_payment_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (to_jsonb(new) - array['state', 'reference', 'approved_by', 'resolved_at']) is distinct from
     (to_jsonb(old) - array['state', 'reference', 'approved_by', 'resolved_at']) then
    raise exception 'a payment''s sale, method and amount cannot change' using errcode = 'MC012';
  end if;
  if not ((old.state = 'pending' and new.state in ('approved', 'declined', 'unknown'))
          or (old.state = 'unknown' and new.state in ('approved', 'declined'))) then
    raise exception 'a payment cannot move from % to %', old.state, new.state using errcode = 'MC012';
  end if;
  return new;
end;
$$;

create trigger payments_guard_update before update on app.payments
  for each row execute function app.guard_payment_update();

-- ---------------------------------------------------------------------------------------
-- DB-1: sums across rows, re-checked when the transaction commits.
-- ---------------------------------------------------------------------------------------

-- A sale's line count, net and shelf total equal its lines (outcome O3).
create function app.check_sale_totals(p_sale_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_sale app.sales;
  v_count bigint;
  v_max_line integer;
  v_net bigint;
  v_gross bigint;
begin
  select * into v_sale from app.sales where id = p_sale_id;
  select count(*), max(line_no), coalesce(sum(net_halalas), 0), coalesce(sum(gross_halalas), 0)
    into v_count, v_max_line, v_net, v_gross
    from app.sale_lines where sale_id = p_sale_id;
  if v_count <> v_sale.line_count or v_max_line is distinct from v_sale.line_count
     or v_net <> v_sale.net_halalas or v_gross <> v_sale.payable_halalas then
    raise exception 'sale % does not match its lines', p_sale_id using errcode = 'MC013';
  end if;
end;
$$;

-- A sale is paid if and only if it has an approved payment of exactly the amount payable,
-- and if and only if it has an invoice (outcomes O8, O9).
create function app.check_sale_payment(p_sale_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_sale app.sales;
  v_approved_ok boolean;
  v_approved_any boolean;
  v_has_invoice boolean;
begin
  select * into v_sale from app.sales where id = p_sale_id;
  select coalesce(bool_or(amount_halalas = v_sale.payable_halalas), false), count(*) > 0
    into v_approved_ok, v_approved_any
    from app.payments where sale_id = p_sale_id and state = 'approved';
  select exists (select 1 from app.documents where sale_id = p_sale_id and kind = 'invoice')
    into v_has_invoice;
  if (v_sale.status = 'paid') <> v_approved_ok or (v_sale.status = 'paid') <> v_approved_any
     or (v_sale.status = 'paid') <> v_has_invoice then
    raise exception 'sale %: paid, approved payment and invoice must go together', p_sale_id
      using errcode = 'MC014';
  end if;
end;
$$;

-- An issued document matches its lines; an invoice matches its sale; a credit note's lines
-- return units of its own invoice, and the units returned of each invoice line follow one
-- another without overlap (outcomes O3, O8, O10).
create function app.check_document(p_document_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_doc app.documents;
  v_sale app.sales;
  v_count bigint;
  v_max_line integer;
  v_net bigint;
  v_gross bigint;
begin
  select * into v_doc from app.documents where id = p_document_id;
  select count(*), max(line_no), coalesce(sum(net_halalas), 0), coalesce(sum(gross_halalas), 0)
    into v_count, v_max_line, v_net, v_gross
    from app.document_lines where document_id = p_document_id;
  if v_count <> v_doc.line_count or v_max_line is distinct from v_doc.line_count
     or v_net <> v_doc.net_halalas or v_gross <> v_doc.payable_halalas then
    raise exception 'document % does not match its lines', p_document_id using errcode = 'MC015';
  end if;

  if v_doc.kind = 'invoice' then
    select * into v_sale from app.sales where id = v_doc.sale_id;
    if v_sale.status <> 'paid'
       or (v_doc.line_count, v_doc.net_halalas, v_doc.vat_halalas, v_doc.rounding_halalas,
           v_doc.payable_halalas, v_doc.vat_rate_bp)
          is distinct from
          (v_sale.line_count, v_sale.net_halalas, v_sale.vat_halalas, v_sale.rounding_halalas,
           v_sale.payable_halalas, v_sale.vat_rate_bp) then
      raise exception 'invoice % does not match its paid sale', p_document_id using errcode = 'MC015';
    end if;
    return;
  end if;

  if exists (
    select 1
    from app.document_lines refund
    left join app.document_lines sold on sold.id = refund.invoice_line_id
    where refund.document_id = p_document_id
      and sold.document_id is distinct from v_doc.refers_to_document_id
  ) then
    raise exception 'credit note % returns units of another invoice', p_document_id
      using errcode = 'MC016';
  end if;

  if exists (
    select 1
    from (
      select quantity_already_refunded,
             coalesce(sum(quantity) over (
               partition by invoice_line_id order by quantity_already_refunded
               rows between unbounded preceding and 1 preceding), 0) as returned_before
      from app.document_lines
      where invoice_line_id in (
        select invoice_line_id from app.document_lines where document_id = p_document_id)
    ) ranges
    where quantity_already_refunded <> returned_before
  ) then
    raise exception 'credit note % overlaps or skips units already returned', p_document_id
      using errcode = 'MC016';
  end if;
end;
$$;

-- The counter equals the number of documents of its store, and its hash is the last
-- document's hash; every document follows its predecessor's hash (outcomes O6, O7).
create function app.check_counter(p_store_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_counter app.invoice_counters;
  v_count bigint;
  v_max bigint;
  v_last_hash text;
begin
  select * into v_counter from app.invoice_counters where store_id = p_store_id;
  if not found then
    if exists (select 1 from app.documents where store_id = p_store_id) then
      raise exception 'store % has documents but no counter', p_store_id using errcode = 'MC017';
    end if;
    return;
  end if;
  select count(*), coalesce(max(invoice_number), 0) into v_count, v_max
    from app.documents where store_id = p_store_id;
  select hash into v_last_hash
    from app.documents where store_id = p_store_id and invoice_number = v_max;
  if v_counter.last_number <> v_count or v_counter.last_number <> v_max
     or v_counter.last_hash <> coalesce(v_last_hash, app.first_previous_hash()) then
    raise exception 'the counter of store % does not match its documents', p_store_id
      using errcode = 'MC017';
  end if;
  if exists (
    select 1
    from app.documents d
    left join app.documents prior
      on prior.store_id = d.store_id and prior.invoice_number = d.invoice_number - 1
    where d.store_id = p_store_id
      and d.previous_hash <> coalesce(prior.hash, case when d.invoice_number = 1
                                                       then app.first_previous_hash() end, '')
  ) then
    raise exception 'the hash chain of store % is broken', p_store_id using errcode = 'MC017';
  end if;
end;
$$;

-- Trigger entry points: each queues the check for the row it touched, at commit.
create function app.at_commit_check_sale()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform app.check_sale_totals(new.id);
  perform app.check_sale_payment(new.id);
  return null;
end;
$$;

create function app.at_commit_check_sale_line()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform app.check_sale_totals(new.sale_id);
  return null;
end;
$$;

create function app.at_commit_check_payment()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform app.check_sale_payment(new.sale_id);
  return null;
end;
$$;

create function app.at_commit_check_document()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform app.check_document(new.id);
  perform app.check_counter(new.store_id);
  if new.kind = 'invoice' then
    perform app.check_sale_payment(new.sale_id);
  end if;
  return null;
end;
$$;

create function app.at_commit_check_document_line()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform app.check_document(new.document_id);
  return null;
end;
$$;

create function app.at_commit_check_counter()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform app.check_counter(new.store_id);
  return null;
end;
$$;

create constraint trigger sales_check_at_commit after insert or update on app.sales
  deferrable initially deferred for each row execute function app.at_commit_check_sale();
create constraint trigger sale_lines_check_at_commit after insert on app.sale_lines
  deferrable initially deferred for each row execute function app.at_commit_check_sale_line();
create constraint trigger payments_check_at_commit after insert or update on app.payments
  deferrable initially deferred for each row execute function app.at_commit_check_payment();
create constraint trigger documents_check_at_commit after insert on app.documents
  deferrable initially deferred for each row execute function app.at_commit_check_document();
create constraint trigger document_lines_check_at_commit after insert on app.document_lines
  deferrable initially deferred for each row execute function app.at_commit_check_document_line();
create constraint trigger invoice_counters_check_at_commit after insert or update on app.invoice_counters
  deferrable initially deferred for each row execute function app.at_commit_check_counter();

-- DB-13: a new function is executable by PUBLIC until revoked. A per-schema
-- `alter default privileges ... revoke` does not change that (PostgreSQL applies it only to
-- per-schema grants), so every migration that creates functions revokes explicitly.
revoke execute on all functions in schema app from public;

-- These run inside the server's own writes, as the server role.
grant execute on function
  app.first_previous_hash(),
  app.check_sale_totals(uuid),
  app.check_sale_payment(uuid),
  app.check_document(uuid),
  app.check_counter(uuid)
  to app_server;
