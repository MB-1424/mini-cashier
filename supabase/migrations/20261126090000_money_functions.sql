-- What:   the integer money formulas in SQL: half-up division, net of a VAT-inclusive amount,
--         VAT of a net amount, the bound of the payable rounding amount, and the slice of an
--         amount for partial refunds.
-- Why:    MON-5 (outcome O3): the database verifies totals with the same integer formula as
--         packages/money, never with round(numeric). Constraints and triggers added later
--         call these functions.
-- Risk:   none to data; new functions only. A formula that differed from TypeScript would be
--         caught by the cross-check test before any table uses it.
-- Verify: `npm run db:test` (money_functions.test.sql) and `npm run test:int`
--         (packages/money/src/sql-cross-check.int.test.ts).

-- The one rounding function (MON-4). Integer division of bigint truncates, so the half is
-- added first. Negative amounts are refused, exactly as in packages/money.
create function app.divide_half_up(p_numerator bigint, p_denominator bigint)
returns bigint
language plpgsql
immutable
strict
parallel safe
as $$
begin
  if p_numerator < 0 then
    raise exception 'divide_half_up does not round negative amounts'
      using errcode = 'MC001';
  end if;
  if p_denominator <= 0 then
    raise exception 'divide_half_up needs a positive denominator'
      using errcode = 'MC001';
  end if;
  return (p_numerator * 2 + p_denominator) / (p_denominator * 2);
end;
$$;

comment on function app.divide_half_up(bigint, bigint) is
  'MON-4: integer division rounded half up. Same formula as packages/money divideHalfUp.';

-- D-13 rule 2: the net inside a VAT-inclusive amount. The rate is in basis points.
create function app.net_of_gross(p_gross_halalas bigint, p_vat_rate_bp integer)
returns bigint
language sql
immutable
strict
parallel safe
as $$
  select app.divide_half_up(p_gross_halalas * 10000, 10000 + p_vat_rate_bp)
$$;

-- D-13 rules 3 and 4: VAT on a net amount.
create function app.vat_of_net(p_net_halalas bigint, p_vat_rate_bp integer)
returns bigint
language sql
immutable
strict
parallel safe
as $$
  select app.divide_half_up(p_net_halalas * p_vat_rate_bp, 10000)
$$;

-- The largest payable rounding amount, in either direction, that the rule can produce for a
-- document with this many lines. Same formula as packages/money maxRoundingFor.
create function app.max_rounding_for(p_line_count bigint, p_vat_rate_bp integer)
returns bigint
language sql
immutable
strict
parallel safe
as $$
  select (p_line_count * (10000 + p_vat_rate_bp) + 10000) / 20000
$$;

-- MON-8: the part of an amount that belongs to one slice of the weights. Slices that follow
-- one another add up exactly. Same formula as packages/money allocatedSlice.
create function app.allocated_slice(
  p_total_halalas bigint, p_weight_before bigint, p_weight bigint, p_weight_sum bigint
)
returns bigint
language sql
immutable
strict
parallel safe
as $$
  select app.divide_half_up(p_total_halalas * (p_weight_before + p_weight), p_weight_sum)
       - app.divide_half_up(p_total_halalas * p_weight_before, p_weight_sum)
$$;

-- DB-12, DB-13: no function is left executable by PUBLIC.
revoke execute on function app.divide_half_up(bigint, bigint) from public;
revoke execute on function app.net_of_gross(bigint, integer) from public;
revoke execute on function app.vat_of_net(bigint, integer) from public;
revoke execute on function app.max_rounding_for(bigint, integer) from public;
revoke execute on function app.allocated_slice(bigint, bigint, bigint, bigint) from public;
