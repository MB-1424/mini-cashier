-- DB-6, DB-1, DB-7, DB-8, DB-17: the rules one row cannot check. Every rule is shown to
-- accept the valid path (made with the write functions) and to reject a broken one.
begin;
select plan(40);
\ir fixture_store.psql
\ir fixture_sale.psql

-- Two sales paid and invoiced through the write functions: invoices 1 and 2.
set local role app_server;
select (app.create_sale(:'store_id', :'cashier_id', :'device_id', gen_random_uuid(),
  repeat('a', 64), null, :'three_at_50') -> 'body' ->> 'id') as sale_id \gset
select (app.record_payment(:'store_id', :'cashier_id', :'device_id', :'sale_id', gen_random_uuid(),
  repeat('a', 64), 'cash', null, null) ->> 'paymentId') as payment_id \gset
select app.begin_issue(:'store_id', :'payment_id') ->> 'previousHash' as previous_hash \gset
select (app.finish_issue(:'store_id', :'payment_id', :'cashier_id', :'device_id', null, 1,
  :'previous_hash', 'hash-1', '<xml/>', 'qr') ->> 'id') as invoice_id \gset
select (app.create_sale(:'store_id', :'cashier_id', :'device_id', gen_random_uuid(),
  repeat('b', 64), null, :'three_at_50') -> 'body' ->> 'id') as other_sale_id \gset
select (app.record_payment(:'store_id', :'cashier_id', :'device_id', :'other_sale_id',
  gen_random_uuid(), repeat('b', 64), 'cash', null, null) ->> 'paymentId') as other_payment_id \gset
select app.begin_issue(:'store_id', :'other_payment_id');
select (app.finish_issue(:'store_id', :'other_payment_id', :'cashier_id', :'device_id', null, 2,
  'hash-1', 'hash-2', '<xml/>', 'qr') ->> 'id') as other_invoice_id \gset
reset role;
select id as invoice_line_id from app.document_lines where document_id = :'invoice_id' \gset
select id as other_invoice_line_id from app.document_lines where document_id = :'other_invoice_id' \gset

select lives_ok('set constraints all immediate',
  'two paid sales with their invoices pass every check made at commit');
-- SET CONSTRAINTS lasts for the rest of the transaction: go back to checking at commit.
set constraints all deferred;

-- ------------------------------------------------------ DB-6 (O5): issued rows never change
select throws_ok(format($$update app.documents set payable_halalas = 1 where id = %L$$, :'invoice_id'),
  'MC010', null, 'an issued document cannot be updated [documents_reject_update_delete]');
select throws_ok(format($$delete from app.documents where id = %L$$, :'invoice_id'),
  'MC010', null, 'an issued document cannot be deleted [documents_reject_update_delete]');
select throws_ok('truncate app.documents cascade', 'MC010', null, 'documents cannot be truncated [documents_reject_truncate]');
select throws_ok(format($$update app.document_lines set quantity = 1 where id = %L$$, :'invoice_line_id'),
  'MC010', null, 'a document line cannot be updated [document_lines_reject_update_delete]');
select throws_ok(format($$delete from app.document_lines where id = %L$$, :'invoice_line_id'),
  'MC010', null, 'a document line cannot be deleted [document_lines_reject_update_delete]');
select throws_ok('truncate app.document_lines cascade', 'MC010', null,
  'document lines cannot be truncated [document_lines_reject_truncate]');
select throws_ok(format($$update app.sale_lines set quantity = 1 where sale_id = %L$$, :'sale_id'),
  'MC010', null, 'a sale line cannot be updated [sale_lines_reject_update_delete]');
select throws_ok(format($$delete from app.sale_lines where sale_id = %L$$, :'sale_id'),
  'MC010', null, 'a sale line cannot be deleted [sale_lines_reject_update_delete]');
select throws_ok('truncate app.sale_lines cascade', 'MC010', null, 'sale lines cannot be truncated [sale_lines_reject_truncate]');
insert into app.zatca_submissions (store_id, document_id, outcome)
  values (:'store_id', :'invoice_id', 'reported');
select throws_ok('update app.zatca_submissions set outcome = ''rejected''', 'MC010', null,
  'a ZATCA submission cannot be updated [zatca_submissions_reject_update_delete]');
select throws_ok('delete from app.zatca_submissions', 'MC010', null,
  'a ZATCA submission cannot be deleted [zatca_submissions_reject_update_delete]');
select throws_ok('truncate app.zatca_submissions cascade', 'MC010', null,
  'ZATCA submissions cannot be truncated [zatca_submissions_reject_truncate]');
select throws_ok('update app.audit_log set action = ''x.y''', 'MC010', null,
  'an audit row cannot be updated [audit_log_reject_update_delete]');
select throws_ok('delete from app.audit_log', 'MC010', null, 'an audit row cannot be deleted [audit_log_reject_update_delete]');
select throws_ok('truncate app.audit_log cascade', 'MC010', null, 'the audit log cannot be truncated [audit_log_reject_truncate]');
select throws_ok('update app.idempotency_keys set response_status = 500', 'MC010', null,
  'a stored idempotent response cannot be updated [idempotency_keys_reject_update_delete]');
select throws_ok('delete from app.idempotency_keys', 'MC010', null,
  'an idempotency key cannot be deleted (keys are never pruned) [idempotency_keys_reject_update_delete]');
select throws_ok('truncate app.idempotency_keys cascade', 'MC010', null,
  'idempotency keys cannot be truncated [idempotency_keys_reject_truncate]');
select throws_ok(format($$delete from app.sales where id = %L$$, :'sale_id'), 'MC010', null,
  'a sale cannot be deleted [sales_reject_delete]');
select throws_ok('truncate app.sales cascade', 'MC010', null, 'sales cannot be truncated [sales_reject_truncate]');
select throws_ok(format($$delete from app.payments where id = %L$$, :'payment_id'), 'MC010', null,
  'a payment cannot be deleted [payments_reject_delete]');
select throws_ok('truncate app.payments cascade', 'MC010', null, 'payments cannot be truncated [payments_reject_truncate]');
select throws_ok(format($$delete from app.invoice_counters where store_id = %L$$, :'store_id'),
  'MC010', null, 'the counter cannot be deleted [invoice_counters_reject_delete]');
select throws_ok('truncate app.invoice_counters cascade', 'MC010', null,
  'counters cannot be truncated [invoice_counters_reject_truncate]');
select throws_ok(format($$delete from app.zatca_outbox where document_id = %L$$, :'invoice_id'),
  'MC010', null, 'an outbox row cannot be deleted [zatca_outbox_reject_delete]');
select throws_ok('truncate app.zatca_outbox cascade', 'MC010', null, 'the outbox cannot be truncated [zatca_outbox_reject_truncate]');

-- ---------------------------------------------- a sale and a payment move only forward
select throws_ok(format($$update app.sales set net_halalas = 1 where id = %L$$, :'sale_id'),
  'MC011', null, 'a sale''s amounts cannot change after it is written [sales_guard_update]');
select throws_ok(format($$update app.sales set status = 'open' where id = %L$$, :'sale_id'),
  'MC011', null, 'a paid sale cannot go back to open [sales_guard_update]');
select throws_ok(format($$update app.payments set amount_halalas = 1 where id = %L$$, :'payment_id'),
  'MC012', null, 'a payment amount cannot change [payments_guard_update]');
select throws_ok(format($$update app.payments set state = 'pending', resolved_at = null where id = %L$$, :'payment_id'),
  'MC012', null, 'an approved payment cannot go back to pending [payments_guard_update]');

-- --------------------------------------------- totals and links re-checked at commit (DB-1)
create function pg_temp.sale_without_lines() returns void language plpgsql as $$
begin
  insert into app.sales (store_id, cashier_id, device_id, vat_rate_bp, line_count, net_halalas,
    vat_halalas, total_with_vat_halalas, rounding_halalas, payable_halalas)
  select store_id, cashier_id, device_id, 1500, 1, 13043, 1956, 14999, 1, 15000
    from app.sales limit 1;
  set constraints all immediate;
end;
$$;
select throws_ok('select pg_temp.sale_without_lines()', 'MC013', null,
  'a sale whose totals do not match its lines cannot be committed (O3) [sales_check_at_commit, sale_lines_check_at_commit]');

create function pg_temp.paid_without_invoice() returns void language plpgsql as $$
declare
  v_sale uuid;
begin
  select (app.create_sale(s.store_id, s.cashier_id, s.device_id, gen_random_uuid(),
          repeat('c', 64), null, current_setting('fixture.three_at_50')::jsonb) -> 'body' ->> 'id')::uuid
    into v_sale from app.sales s limit 1;
  update app.sales set status = 'paid' where id = v_sale;
  set constraints all immediate;
end;
$$;
select set_config('fixture.three_at_50', :'three_at_50', true);
select throws_ok('select pg_temp.paid_without_invoice()', 'MC014', null,
  'a sale cannot be paid without an approved payment and an invoice (O8) [sales_check_at_commit, payments_check_at_commit]');

create function pg_temp.invoice_for_open_sale() returns void language plpgsql as $$
declare
  v_sale_id uuid;
  v_sale app.sales;
begin
  -- The new sale is read in a statement of its own: a query does not see rows that a
  -- function it calls inserts.
  select (app.create_sale(s.store_id, s.cashier_id, s.device_id, gen_random_uuid(),
          repeat('d', 64), null, current_setting('fixture.three_at_50')::jsonb) -> 'body' ->> 'id')::uuid
    into v_sale_id from app.sales s limit 1;
  select * into v_sale from app.sales where id = v_sale_id;
  insert into app.documents (store_id, kind, sale_id, invoice_number, previous_hash, hash,
    issued_by, vat_rate_bp, line_count, net_halalas, vat_halalas, total_with_vat_halalas,
    rounding_halalas, payable_halalas, signed_xml, qr)
  values (v_sale.store_id, 'invoice', v_sale.id, 3, 'hash-2', 'hash-3', v_sale.cashier_id,
    1500, 1, 13043, 1956, 14999, 1, 15000, '<xml/>', 'qr');
  insert into app.document_lines (store_id, document_id, kind, line_no, item_name,
    unit_price_halalas, quantity, vat_rate_bp, gross_halalas, net_halalas, vat_halalas,
    net_with_vat_halalas)
  select v_sale.store_id, d.id, 'invoice', 1, 'Item', 5000, 3, 1500, 15000, 13043, 1956, 14999
    from app.documents d where d.sale_id = v_sale.id;
  update app.invoice_counters set last_number = 3, last_hash = 'hash-3'
   where store_id = v_sale.store_id;
  set constraints all immediate;
end;
$$;
-- The sale's own check runs first and refuses the pair (MC014); either check would.
select throws_ok('select pg_temp.invoice_for_open_sale()', 'MC014', null,
  'an invoice cannot exist for a sale that is not paid (O8) [documents_check_at_commit]');

create function pg_temp.credit_note(p_line_id bigint, p_already integer, p_number integer)
returns void language plpgsql as $$
declare
  v_invoice app.documents;
  v_line app.document_lines;
begin
  select * into v_invoice from app.documents where kind = 'invoice' order by invoice_number limit 1;
  select * into v_line from app.document_lines where id = p_line_id;
  insert into app.documents (store_id, kind, refers_to_document_id, refers_to_kind,
    invoice_number, previous_hash, hash, issued_by, vat_rate_bp, line_count, net_halalas,
    vat_halalas, total_with_vat_halalas, rounding_halalas, payable_halalas, signed_xml, qr)
  values (v_invoice.store_id, 'credit_note', v_invoice.id, 'invoice', p_number,
    'hash-' || (p_number - 1), 'hash-' || p_number, v_invoice.issued_by, 1500, 1,
    app.allocated_slice(13043, p_already, 1, 3),
    app.vat_of_net(app.allocated_slice(13043, p_already, 1, 3), 1500),
    app.allocated_slice(13043, p_already, 1, 3)
      + app.vat_of_net(app.allocated_slice(13043, p_already, 1, 3), 1500),
    5000 - app.allocated_slice(13043, p_already, 1, 3)
      - app.vat_of_net(app.allocated_slice(13043, p_already, 1, 3), 1500),
    5000, '<xml/>', 'qr');
  insert into app.document_lines (store_id, document_id, kind, line_no, item_name,
    unit_price_halalas, quantity, vat_rate_bp, gross_halalas, net_halalas, vat_halalas,
    net_with_vat_halalas, invoice_line_id, sold_quantity, sold_net_halalas,
    quantity_already_refunded)
  select v_invoice.store_id, d.id, 'credit_note', 1, v_line.item_name, 5000, 1, 1500, 5000,
    app.allocated_slice(13043, p_already, 1, 3),
    app.vat_of_net(app.allocated_slice(13043, p_already, 1, 3), 1500),
    app.allocated_slice(13043, p_already, 1, 3)
      + app.vat_of_net(app.allocated_slice(13043, p_already, 1, 3), 1500),
    v_line.id, 3, 13043, p_already
    from app.documents d where d.invoice_number = p_number and d.store_id = v_invoice.store_id;
  update app.invoice_counters set last_number = p_number, last_hash = 'hash-' || p_number
   where store_id = v_invoice.store_id;
  set constraints all immediate;
end;
$$;
select throws_ok(format('select pg_temp.credit_note(%s, 0, 3)', :'other_invoice_line_id'),
  'MC016', null, 'a credit note cannot return units of another invoice (O10) [document_lines_check_at_commit]');
select throws_ok(format('select pg_temp.credit_note(%s, 1, 3)', :'invoice_line_id'),
  'MC016', null, 'a credit note cannot skip units that were never returned (O10)');
select lives_ok(format('select pg_temp.credit_note(%s, 0, 3)', :'invoice_line_id'),
  'a credit note for the first unit of its own invoice passes every check');
set constraints all deferred;

select throws_ok(
  format($$update app.invoice_counters set last_number = 9 where store_id = %L; set constraints all immediate$$, :'store_id'),
  'MC017', null, 'the counter cannot move away from the documents it numbered (O6) [invoice_counters_check_at_commit]');

create function pg_temp.document_missing_a_line() returns void language plpgsql as $$
declare
  v_invoice app.documents;
begin
  select * into v_invoice from app.documents where kind = 'invoice' order by invoice_number limit 1;
  insert into app.documents (store_id, kind, refers_to_document_id, refers_to_kind,
    invoice_number, previous_hash, hash, issued_by, vat_rate_bp, line_count, net_halalas,
    vat_halalas, total_with_vat_halalas, rounding_halalas, payable_halalas, signed_xml, qr)
  values (v_invoice.store_id, 'credit_note', v_invoice.id, 'invoice', 4, 'hash-3', 'hash-4',
    v_invoice.issued_by, 1500, 2, 4347, 652, 4999, 1, 5000, '<xml/>', 'qr');
  insert into app.document_lines (store_id, document_id, kind, line_no, item_name,
    unit_price_halalas, quantity, vat_rate_bp, gross_halalas, net_halalas, vat_halalas,
    net_with_vat_halalas, invoice_line_id, sold_quantity, sold_net_halalas,
    quantity_already_refunded)
  select v_invoice.store_id, d.id, 'credit_note', 1, 'Item', 5000, 1, 1500, 5000, 4347, 652,
    4999, l.id, 3, 13043, 1
    from app.documents d, app.document_lines l
   where d.invoice_number = 4 and d.store_id = v_invoice.store_id and l.document_id = v_invoice.id;
  update app.invoice_counters set last_number = 4, last_hash = 'hash-4'
   where store_id = v_invoice.store_id;
  set constraints all immediate;
end;
$$;
select throws_ok('select pg_temp.document_missing_a_line()', 'MC015', null,
  'a document whose line count does not match its lines cannot be committed (O3) [documents_check_at_commit]');

create function pg_temp.broken_chain() returns void language plpgsql as $$
declare
  v_invoice app.documents;
begin
  select * into v_invoice from app.documents where kind = 'invoice' order by invoice_number limit 1;
  insert into app.documents (store_id, kind, refers_to_document_id, refers_to_kind,
    invoice_number, previous_hash, hash, issued_by, vat_rate_bp, line_count, net_halalas,
    vat_halalas, total_with_vat_halalas, rounding_halalas, payable_halalas, signed_xml, qr)
  values (v_invoice.store_id, 'credit_note', v_invoice.id, 'invoice', 4, 'not-hash-3', 'hash-4',
    v_invoice.issued_by, 1500, 1, 4347, 652, 4999, 1, 5000, '<xml/>', 'qr');
  insert into app.document_lines (store_id, document_id, kind, line_no, item_name,
    unit_price_halalas, quantity, vat_rate_bp, gross_halalas, net_halalas, vat_halalas,
    net_with_vat_halalas, invoice_line_id, sold_quantity, sold_net_halalas,
    quantity_already_refunded)
  select v_invoice.store_id, d.id, 'credit_note', 1, 'Item', 5000, 1, 1500, 5000, 4347, 652,
    4999, l.id, 3, 13043, 1
    from app.documents d, app.document_lines l
   where d.invoice_number = 4 and d.store_id = v_invoice.store_id and l.document_id = v_invoice.id;
  update app.invoice_counters set last_number = 4, last_hash = 'hash-4'
   where store_id = v_invoice.store_id;
  set constraints all immediate;
end;
$$;
select throws_ok('select pg_temp.broken_chain()', 'MC017', null,
  'a document whose previous hash is not its predecessor''s hash cannot be committed (O7)');

select * from finish();
rollback;
