-- DB-9, DB-16, SEC-3, SEC-5: each write function does its one job as `app_server`, refuses
-- the actors and states it must refuse, and writes its audit row in the same transaction.
begin;
select plan(67);
\ir fixture_store.psql
\ir fixture_sale.psql
select set_config('fixture.three_at_50', :'three_at_50', true);

create function pg_temp.audit_count(p_action text) returns bigint language sql as $$
  select count(*) from app.audit_log where action = p_action
$$;

-- --------------------------------------------------------------------- store and owner
select is((select last_number from app.invoice_counters where store_id = :'store_id'), 0::bigint,
  'a new store starts its counter at zero');
select is((select last_hash from app.invoice_counters where store_id = :'store_id'),
  app.first_previous_hash(), 'a new store starts its hash chain at ZATCA''s first hash');
select is(pg_temp.audit_count('store.created'), 1::bigint, 'creating a store writes its audit row');

-- ----------------------------------------------------------------------- items and users
set local role app_server;
select throws_ok(format($$select app.create_item(%L, %L, 'X', 100, null)$$, :'store_id', :'cashier_id'),
  'MC030', null, 'a cashier cannot create an item (O13)');
select is(pg_temp.audit_count('item.created'), 1::bigint, 'creating an item writes its audit row');
select throws_ok(format($$select app.create_cashier(%L, %L, '1001', 'Twin', repeat('p', 40), null)$$, :'store_id', :'owner_id'),
  'MC034', null, 'a user code is used once per store');
select is(pg_temp.audit_count('user.created'), 2::bigint,
  'creating the owner and a cashier writes one audit row each');
select throws_ok(format($$select app.create_cashier(%L, %L, '1002', 'X', repeat('p', 40), null)$$, :'store_id', :'cashier_id'),
  'MC030', null, 'a cashier cannot create a user (O13)');

-- ------------------------------------------------------------------------------ devices
select throws_ok($$select app.enrol_device(repeat('e', 64), repeat('z', 64), null)$$,
  'MC031', null, 'an enrolment code works once');
select is(pg_temp.audit_count('device.enrolled'), 1::bigint, 'enrolling a device writes its audit row');
select app.create_enrolment_code(:'store_id', :'owner_id', 'Late', repeat('l', 64), 1, null) as late_device_id \gset
reset role;
update app.devices set enrolment_expires_at = now() - interval '1 second' where id = :'late_device_id';
set local role app_server;
select throws_ok($$select app.enrol_device(repeat('l', 64), repeat('y', 64), null)$$,
  'MC031', null, 'an expired enrolment code does not work');
select is((app.find_device(repeat('d', 64)) ->> 'deviceId'), :'device_id',
  'an enrolled device is found by its token hash');
select throws_ok(format($$select app.create_enrolment_code(%L, %L, 'X', repeat('x', 64), 15, null)$$, :'store_id', :'cashier_id'),
  'MC030', null, 'a cashier cannot enrol a device (O13)');

-- ------------------------------------------------------------------- sign-in and lockout
select is(app.begin_sign_in(repeat('d', 64), '7777') ->> 'state', 'unknown_user',
  'an unknown user code is reported as unknown');
select is(app.begin_sign_in(repeat('d', 64), '900') ->> 'state', 'unknown_user',
  'an owner cannot sign in on a handheld');
select throws_ok($$select app.begin_sign_in(repeat('q', 64), '1001')$$, 'MC030', null,
  'an unknown device cannot start a sign-in (O13)');
select app.finish_sign_in(:'store_id', :'device_id', :'cashier_id', false, null, 60, null)
  from generate_series(1, 4);
select is((select failed_pin_attempts from app.users where id = :'cashier_id'), 4,
  'four wrong PINs are counted');
select is(app.finish_sign_in(:'store_id', :'device_id', :'cashier_id', false, null, 60, null)
  ->> 'outcome', 'locked', 'the fifth wrong PIN in a row locks the cashier (SEC-3)');
select is(app.begin_sign_in(repeat('d', 64), '1001') ->> 'state', 'locked',
  'a locked cashier is reported as locked');
select is(app.finish_sign_in(:'store_id', :'device_id', :'cashier_id', true, repeat('s', 64), 60, null)
  ->> 'outcome', 'refused', 'a locked cashier cannot sign in even with the right PIN');
select is(pg_temp.audit_count('session.sign_in_failed') + pg_temp.audit_count('user.locked'),
  5::bigint, 'every failed sign-in writes its audit row');
select lives_ok(format($$select app.reset_pin(%L, %L, %L, repeat('n', 40), null)$$, :'store_id', :'owner_id', :'cashier_id'),
  'the owner resets the PIN');
select is((select (failed_pin_attempts, locked_at)::text from app.users where id = :'cashier_id'),
  '(0,)', 'a PIN reset lifts the lockout');
select is(pg_temp.audit_count('user.pin_reset'), 1::bigint, 'a PIN reset writes its audit row');
select is(app.finish_sign_in(:'store_id', :'device_id', :'cashier_id', true, repeat('s', 64), 60, null)
  ->> 'outcome', 'signed_in', 'the right PIN starts a session');
select is(app.find_session(repeat('d', 64), repeat('s', 64)) ->> 'role', 'cashier',
  'the session is found by the device and session token hashes');
select is(app.find_session(repeat('z', 64), repeat('s', 64)), null,
  'a session token works only on its own device');
select is(pg_temp.audit_count('session.started'), 1::bigint, 'a sign-in writes its audit row');

-- -------------------------------------------------------------------------------- sales
select '00000000-0000-4000-8000-0000000000a1' as sale_key \gset
select (app.create_sale(:'store_id', :'cashier_id', :'device_id', :'sale_key', repeat('a', 64),
  null, :'three_at_50') -> 'body' ->> 'id') as sale_id \gset
select is((app.sale_json(:'sale_id') ->> 'payableHalalas')::bigint, 15000::bigint,
  'a sale is stored with the payable that packages/money computed');
select is(
  (app.create_sale(:'store_id', :'cashier_id', :'device_id', :'sale_key', repeat('a', 64), null,
    :'three_at_50') -> 'body' ->> 'id'),
  :'sale_id', 'repeating a sale request returns the first sale (O4)');
select is((select count(*) from app.sales), 1::bigint, 'a repeated request creates no second sale (O4)');
select throws_ok(format($$select app.create_sale(%L, %L, %L, %L, repeat('b', 64), null, %L)$$,
    :'store_id', :'cashier_id', :'device_id', :'sale_key', :'three_at_50'),
  'MC022', null, 'a used key with a different request is refused');
select throws_ok(format($$select app.create_sale(%L, %L, %L, gen_random_uuid(), repeat('a', 64), null, %L)$$,
    :'store_id', :'cashier_id', :'device_id', replace(:'three_at_50', '"unitPriceHalalas": 5000', '"unitPriceHalalas": 4000')),
  'MC021', null, 'a price sent by the device that differs from the item price is refused (O1)');
select throws_ok(format($$select app.create_sale(%L, %L, %L, gen_random_uuid(), repeat('a', 64), null, %L)$$,
    :'store_id', :'cashier_id', :'device_id', replace(:'three_at_50', '"netHalalas": 13043, "vatHalalas": 1956, "grossHalalas"', '"netHalalas": 13044, "vatHalalas": 1956, "grossHalalas"')),
  '23514', null, 'a line whose amounts break the VAT rule cannot be stored (O3)');
select throws_ok(format($$select app.create_sale(%L, %L, %L, gen_random_uuid(), repeat('a', 64), null, %L)$$,
    :'store_id', :'owner_id', :'device_id', :'three_at_50'),
  'MC030', null, 'only a cashier sells');
select is(pg_temp.audit_count('sale.created'), 1::bigint, 'a sale writes its audit row once');

-- --------------------------------------------------------------- payment and invoice
select throws_ok(format($$select app.record_payment(%L, %L, %L, %L, gen_random_uuid(), repeat('a', 64), 'card_recorded', null, null)$$,
    :'store_id', :'cashier_id', :'device_id', :'sale_id'),
  'MC024', null, 'a card payment needs its approval reference (O9)');
select '00000000-0000-4000-8000-0000000000b1' as intent \gset
select (app.record_payment(:'store_id', :'cashier_id', :'device_id', :'sale_id', :'intent',
  repeat('a', 64), 'cash', null, null) ->> 'paymentId') as payment_id \gset
select is((select state from app.payments where id = :'payment_id'), 'pending',
  'a payment is stored as pending before anything else happens (O9)');
select is((app.record_payment(:'store_id', :'cashier_id', :'device_id', :'sale_id', :'intent',
  repeat('a', 64), 'cash', null, null) ->> 'paymentId'), :'payment_id',
  'repeating a payment request returns the same payment (O4)');
select throws_ok(format($$select app.record_payment(%L, %L, %L, %L, gen_random_uuid(), repeat('a', 64), 'cash', null, null)$$,
    :'store_id', :'cashier_id', :'device_id', :'sale_id'),
  'MC025', null, 'a second payment cannot start while one is pending');
select is(pg_temp.audit_count('payment.recorded'), 1::bigint, 'a payment writes its audit row');
select is(app.begin_issue(:'store_id', :'payment_id') ->> 'invoiceNumber', '1',
  'the first invoice of a store gets number 1');
select throws_ok(format($$select app.finish_issue(%L, %L, %L, %L, null, 2, app.first_previous_hash(), 'hash-1', '<xml/>', 'qr')$$,
    :'store_id', :'payment_id', :'cashier_id', :'device_id'),
  'MC027', null, 'an invoice cannot skip a number (O6)');
select (app.finish_issue(:'store_id', :'payment_id', :'cashier_id', :'device_id', null, 1,
  app.first_previous_hash(), 'hash-1', '<xml/>', 'qr') ->> 'id') as invoice_id \gset
select is((select (s.status, p.state, p.approved_by = :'cashier_id')::text
             from app.sales s join app.payments p on p.sale_id = s.id where s.id = :'sale_id'),
  '(paid,approved,t)', 'issuing approves the payment by the cashier and marks the sale paid (O8, O9)');
select is((select (last_number, last_hash)::text from app.invoice_counters where store_id = :'store_id'),
  '(1,hash-1)', 'issuing advances the counter and its hash (O6, O7)');
select is((select state from app.zatca_outbox where document_id = :'invoice_id'), 'pending',
  'an issued invoice is queued for reporting');
select is(pg_temp.audit_count('payment.approved') + pg_temp.audit_count('sale.paid')
  + pg_temp.audit_count('document.issued'), 3::bigint,
  'issuing writes the payment, sale and document audit rows (O11)');
select is((app.begin_issue(:'store_id', :'payment_id') -> 'document' ->> 'id'), :'invoice_id',
  'asking to issue a paid sale again returns its invoice, never a second one (O4)');
reset role;
select lives_ok('set constraints all immediate', 'the issued invoice passes every check made at commit');
set constraints all deferred;
set local role app_server;

-- ----------------------------------------------- a payment whose result is unknown (O9)
select (app.create_sale(:'store_id', :'cashier_id', :'device_id', gen_random_uuid(), repeat('u', 64),
  null, :'three_at_50') -> 'body' ->> 'id') as unknown_sale_id \gset
select (app.record_payment(:'store_id', :'cashier_id', :'device_id', :'unknown_sale_id',
  gen_random_uuid(), repeat('u', 64), 'cash', null, null) ->> 'paymentId') as unknown_payment_id \gset
reset role;
update app.payments set state = 'unknown', resolved_at = now() where id = :'unknown_payment_id';
set local role app_server;
select throws_ok(format($$select app.cancel_sale(%L, %L, %L, %L, gen_random_uuid(), repeat('u', 64), null)$$,
    :'store_id', :'cashier_id', :'device_id', :'unknown_sale_id'),
  'MC028', null, 'a sale whose payment result is unknown cannot be cancelled (O9)');
select throws_ok(format($$select app.begin_issue(%L, %L)$$, :'store_id', :'unknown_payment_id'),
  'MC028', null, 'a payment whose result is unknown is never treated as approved (O9)');

-- ------------------------------------------------------------------------ item edits
select lives_ok(format($$select app.update_item(%L, %L, %L, 'Renamed', 6000, true, null)$$, :'store_id', :'owner_id', :'item_id'),
  'the owner edits an item');
select is((select (item_name, unit_price_halalas)::text from app.sale_lines where sale_id = :'sale_id'),
  '("Item at 50.00",5000)', 'editing an item never changes a past sale (O5)');

-- ------------------------------------------------------------------------- cancelling
select throws_ok(format($$select app.cancel_sale(%L, %L, %L, %L, gen_random_uuid(), repeat('a', 64), null)$$,
    :'store_id', :'cashier_id', :'device_id', :'sale_id'),
  'MC023', null, 'a paid sale cannot be cancelled');

-- ---------------------------------------------------------------- refunds (credit notes)
select id as invoice_line_id from app.document_lines where document_id = :'invoice_id' \gset
select throws_ok(format($$select app.begin_credit_note(%L, %L, %L, gen_random_uuid(), repeat('a', 64), '[{"invoiceLineId": %s, "quantity": 1}]')$$,
    :'store_id', :'cashier_id', :'invoice_id', :'invoice_line_id'),
  'MC030', null, 'a cashier cannot refund (O13)');
select throws_ok(format($$select app.begin_credit_note(%L, %L, %L, gen_random_uuid(), repeat('a', 64), '[{"invoiceLineId": %s, "quantity": 4}]')$$,
    :'store_id', :'owner_id', :'invoice_id', :'invoice_line_id'),
  'MC029', null, 'a refund cannot return more units than were sold (O10)');
select '00000000-0000-4000-8000-0000000000c1' as refund_key \gset
select app.begin_credit_note(:'store_id', :'owner_id', :'invoice_id', :'refund_key', repeat('a', 64),
  format('[{"invoiceLineId": %s, "quantity": 1}]', :'invoice_line_id')::jsonb) -> 'lines' -> 0
  ->> 'quantityAlreadyRefunded' as already \gset
select (app.finish_credit_note(:'store_id', :'owner_id', :'invoice_id', :'refund_key', repeat('a', 64),
  null, 2, 'hash-1', 'hash-2', '<xml/>', 'qr', jsonb_build_object(
    'vatRateBasisPoints', 1500, 'netHalalas', 4348, 'vatHalalas', 652,
    'totalWithVatHalalas', 5000, 'roundingHalalas', 0, 'payableHalalas', 5000,
    'lines', jsonb_build_array(jsonb_build_object('invoiceLineId', :'invoice_line_id',
      'quantity', 1, 'quantityAlreadyRefunded', :'already', 'grossHalalas', 5000,
      'netHalalas', 4348, 'vatHalalas', 652, 'netWithVatHalalas', 5000))))
  -> 'body' ->> 'id') as credit_note_id \gset
select is((select (kind, invoice_number, payable_halalas)::text from app.documents where id = :'credit_note_id'),
  '(credit_note,2,5000)', 'a refund of one unit issues credit note 2 for 50.00');
select is((app.begin_credit_note(:'store_id', :'owner_id', :'invoice_id', :'refund_key', repeat('a', 64),
  format('[{"invoiceLineId": %s, "quantity": 1}]', :'invoice_line_id')::jsonb) -> 'replay' -> 'body' ->> 'id'),
  :'credit_note_id', 'repeating a refund request returns the first credit note (O4)');
select is((app.begin_credit_note(:'store_id', :'owner_id', :'invoice_id', gen_random_uuid(), repeat('b', 64),
  format('[{"invoiceLineId": %s, "quantity": 2}]', :'invoice_line_id')::jsonb) -> 'lines' -> 0
  ->> 'quantityAlreadyRefunded'), '1', 'the next refund knows how many units were already returned');
select throws_ok(format($$select app.begin_credit_note(%L, %L, %L, gen_random_uuid(), repeat('b', 64), '[{"invoiceLineId": %s, "quantity": 3}]')$$,
    :'store_id', :'owner_id', :'invoice_id', :'invoice_line_id'),
  'MC029', null, 'after one unit is returned, three more cannot be (O10)');
reset role;
select lives_ok('set constraints all immediate', 'the credit note passes every check made at commit');
set constraints all deferred;
set local role app_server;

-- ------------------------------------------------------- disabled cashier, revoked device
select lives_ok(format($$select app.set_user_enabled(%L, %L, %L, false, null)$$, :'store_id', :'owner_id', :'cashier_id'),
  'the owner disables the cashier');
select throws_ok(format($$select app.create_sale(%L, %L, %L, gen_random_uuid(), repeat('a', 64), null, %L)$$,
    :'store_id', :'cashier_id', :'device_id', :'three_at_50'),
  'MC030', null, 'a disabled cashier cannot sell (O13)');
select lives_ok(format($$select app.set_user_enabled(%L, %L, %L, true, null)$$, :'store_id', :'owner_id', :'cashier_id'),
  'the owner enables the cashier again');
select lives_ok(format($$select app.revoke_device(%L, %L, %L, null)$$, :'store_id', :'owner_id', :'device_id'),
  'the owner revokes the device');
select throws_ok(format($$select app.create_sale(%L, %L, %L, gen_random_uuid(), repeat('a', 64), null, %L)$$,
    :'store_id', :'cashier_id', :'device_id', :'three_at_50'),
  'MC030', null, 'a revoked device cannot sell (O13)');
select is(app.find_device(repeat('d', 64)), null, 'a revoked device is not found by its token');
reset role;

select * from finish();
rollback;
