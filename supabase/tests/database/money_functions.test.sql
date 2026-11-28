-- MON-4, MON-5: the SQL money formulas round half up on integers and refuse what the
-- TypeScript package refuses.
begin;
select plan(20);

select is(app.divide_half_up(1, 2), 1::bigint, 'a tie rounds up: 1 / 2 is 1');
select is(app.divide_half_up(3, 2), 2::bigint, 'a tie rounds up: 3 / 2 is 2');
select is(app.divide_half_up(1, 3), 0::bigint, 'below half rounds down: 1 / 3 is 0');
select is(app.divide_half_up(2, 3), 1::bigint, 'above half rounds up: 2 / 3 is 1');
select is(app.divide_half_up(49, 100), 0::bigint, '49 / 100 is 0');
select is(app.divide_half_up(50, 100), 1::bigint, '50 / 100 is 1');
select is(app.divide_half_up(0, 7), 0::bigint, 'zero stays zero');

select throws_ok(
  'select app.divide_half_up(-1, 2)', 'MC001', 'divide_half_up does not round negative amounts',
  'a negative amount is refused instead of rounded'
);
select throws_ok(
  'select app.divide_half_up(1, 0)', 'MC001', 'divide_half_up needs a positive denominator',
  'a zero denominator is refused'
);
select throws_ok(
  'select app.divide_half_up(9223372036854775807, 3)', '22003', null,
  'an amount too large for the formula raises an error instead of wrapping around'
);

select is(app.net_of_gross(15000, 1500), 13043::bigint, 'the net of 150.00 at 15% is 130.43');
select is(app.net_of_gross(100, 1500), 87::bigint, 'the net of 1.00 at 15% is 0.87');
select is(app.net_of_gross(15000, 0), 15000::bigint, 'at 0% the net is the gross');
select is(app.vat_of_net(13043, 1500), 1956::bigint, 'the VAT on 130.43 at 15% is 19.56');
select is(app.vat_of_net(27, 1500), 4::bigint, 'the VAT on 0.27 at 15% is 0.04');

select is(app.max_rounding_for(1, 1500), 1::bigint, 'one line allows a rounding of one halala');
select is(app.max_rounding_for(10, 1500), 6::bigint, 'ten lines allow a rounding of six halalas');

select is(
  array[
    app.allocated_slice(13043, 0, 1, 3),
    app.allocated_slice(13043, 1, 1, 3),
    app.allocated_slice(13043, 2, 1, 3)
  ],
  array[4348, 4347, 4348]::bigint[],
  '130.43 split over three units loses no halala'
);
select is(app.allocated_slice(13043, 1, 2, 3), 8695::bigint, 'a slice of two units is the sum of its parts');

select is_empty(
  $$ select p.proname
     from pg_proc p
     join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'app' and has_function_privilege('public', p.oid, 'execute') $$,
  'no money function is executable by PUBLIC'
);

select * from finish();
rollback;
