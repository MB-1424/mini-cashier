-- What:   sales, their lines and their payments.
-- Why:    outcomes O2, O3, O8 and O9. Amounts are bigint halalas; every amount that one row
--         can verify is verified by a named CHECK with the same integer formula as
--         packages/money (MON-5). Sums across rows are verified at commit by the triggers in
--         a later migration.
-- Risk:   none to data; new empty tables.
-- Verify: `npm run db:test` (sale_tables.test.sql).

-- A sale: the cart as the server priced it. It is created once with its lines and is never
-- edited; only its status moves, from open to paid or to cancelled.
create table app.sales (
  id uuid not null default gen_random_uuid(),
  store_id uuid not null,
  cashier_id uuid not null,
  device_id uuid not null,
  status text not null default 'open',
  currency text not null default 'SAR',
  vat_rate_bp integer not null,
  line_count integer not null,
  net_halalas bigint not null,
  vat_halalas bigint not null,
  total_with_vat_halalas bigint not null,
  rounding_halalas bigint not null,
  payable_halalas bigint not null,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  constraint sales_pkey primary key (id),
  constraint sales_store_id_fkey foreign key (store_id) references app.stores (id) on delete restrict,
  constraint sales_store_id_cashier_id_fkey
    foreign key (store_id, cashier_id) references app.users (store_id, id) on delete restrict,
  constraint sales_store_id_device_id_fkey
    foreign key (store_id, device_id) references app.devices (store_id, id) on delete restrict,
  constraint sales_store_id_id_key unique (store_id, id),
  -- Lets a line prove that it carries its sale's VAT rate.
  constraint sales_store_id_id_vat_rate_bp_key unique (store_id, id, vat_rate_bp),
  constraint sales_status_check check (status in ('open', 'paid', 'cancelled')),
  constraint sales_status_cancelled_at_check check ((status = 'cancelled') = (cancelled_at is not null)),
  constraint sales_currency_check check (currency = 'SAR'),
  constraint sales_vat_rate_bp_check check (vat_rate_bp between 0 and 10000),
  constraint sales_line_count_check check (line_count between 1 and 200),
  constraint sales_net_halalas_check check (net_halalas >= 0),
  -- D-13 rule 4: VAT is taken on the net total.
  constraint sales_vat_halalas_check check (vat_halalas = app.vat_of_net(net_halalas, vat_rate_bp)),
  -- D-13 rule 5.
  constraint sales_total_with_vat_halalas_check
    check (total_with_vat_halalas = net_halalas + vat_halalas),
  -- D-13 rule 6: the customer pays the shelf total; the difference is the rounding amount,
  -- and the rule can never produce more than this bound.
  constraint sales_payable_halalas_check
    check (payable_halalas = total_with_vat_halalas + rounding_halalas and payable_halalas >= 0),
  constraint sales_rounding_halalas_check
    check (abs(rounding_halalas) <= app.max_rounding_for(line_count, vat_rate_bp))
);

create index sales_store_id_cashier_id_idx on app.sales (store_id, cashier_id);
create index sales_store_id_device_id_idx on app.sales (store_id, device_id);
create index sales_store_id_created_at_idx on app.sales (store_id, created_at);

-- One line of a sale, with the item's name and price as they were at that moment (DB-6).
create table app.sale_lines (
  id bigint generated always as identity,
  store_id uuid not null,
  sale_id uuid not null,
  line_no integer not null,
  item_id uuid not null,
  item_name text not null,
  unit_price_halalas bigint not null,
  quantity bigint not null,
  vat_rate_bp integer not null,
  gross_halalas bigint not null,
  net_halalas bigint not null,
  vat_halalas bigint not null,
  net_with_vat_halalas bigint not null,
  created_at timestamptz not null default now(),
  constraint sale_lines_pkey primary key (id),
  constraint sale_lines_store_id_fkey foreign key (store_id) references app.stores (id) on delete restrict,
  -- The line belongs to a sale of the same store and carries that sale's VAT rate.
  constraint sale_lines_store_id_sale_id_vat_rate_bp_fkey
    foreign key (store_id, sale_id, vat_rate_bp)
    references app.sales (store_id, id, vat_rate_bp) on delete restrict,
  constraint sale_lines_store_id_item_id_fkey
    foreign key (store_id, item_id) references app.items (store_id, id) on delete restrict,
  constraint sale_lines_sale_id_line_no_key unique (sale_id, line_no),
  constraint sale_lines_line_no_check check (line_no between 1 and 200),
  constraint sale_lines_item_name_check check (char_length(item_name) between 1 and 120),
  constraint sale_lines_unit_price_halalas_check check (unit_price_halalas between 0 and 100000000),
  -- MON-7: whole units, at least one.
  constraint sale_lines_quantity_check check (quantity between 1 and 100000),
  constraint sale_lines_gross_halalas_check check (gross_halalas = unit_price_halalas * quantity),
  -- D-13 rule 2: the net is taken out of the line's shelf amount.
  constraint sale_lines_net_halalas_check
    check (net_halalas = app.net_of_gross(gross_halalas, vat_rate_bp)),
  -- D-13 rule 3.
  constraint sale_lines_vat_halalas_check check (vat_halalas = app.vat_of_net(net_halalas, vat_rate_bp)),
  constraint sale_lines_net_with_vat_halalas_check
    check (net_with_vat_halalas = net_halalas + vat_halalas)
);

create index sale_lines_store_id_sale_id_vat_rate_bp_idx on app.sale_lines (store_id, sale_id, vat_rate_bp);
create index sale_lines_store_id_item_id_idx on app.sale_lines (store_id, item_id);

-- A payment for a sale (plan E8). It is stored as pending before any provider is asked, and
-- it becomes approved only with an approval record: the cashier, and for a card the
-- reference of the approval on the shop's terminal (outcome O9).
create table app.payments (
  id uuid not null default gen_random_uuid(),
  store_id uuid not null,
  sale_id uuid not null,
  -- The client's request id for the payment; a provider is asked about this id.
  intent_uuid uuid not null,
  request_fingerprint text not null,
  method text not null,
  state text not null default 'pending',
  amount_halalas bigint not null,
  reference text,
  approved_by uuid,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  constraint payments_pkey primary key (id),
  constraint payments_store_id_fkey foreign key (store_id) references app.stores (id) on delete restrict,
  constraint payments_store_id_sale_id_fkey
    foreign key (store_id, sale_id) references app.sales (store_id, id) on delete restrict,
  constraint payments_store_id_approved_by_fkey
    foreign key (store_id, approved_by) references app.users (store_id, id) on delete restrict,
  constraint payments_store_id_intent_uuid_key unique (store_id, intent_uuid),
  constraint payments_request_fingerprint_check check (char_length(request_fingerprint) = 64),
  constraint payments_method_check check (method in ('cash', 'card_recorded')),
  constraint payments_state_check check (state in ('pending', 'approved', 'declined', 'unknown')),
  constraint payments_amount_halalas_check check (amount_halalas >= 0),
  constraint payments_reference_check check (reference is null or char_length(reference) between 1 and 64),
  constraint payments_state_approved_by_check check (state <> 'approved' or approved_by is not null),
  constraint payments_method_state_reference_check
    check (not (method = 'card_recorded' and state = 'approved') or reference is not null),
  constraint payments_method_reference_check check (method = 'card_recorded' or reference is null),
  constraint payments_state_resolved_at_check check ((state = 'pending') = (resolved_at is null))
);

-- V1 has no split payments (plan A5): at most one payment per sale that is not declined.
create unique index payments_sale_id_key on app.payments (sale_id) where state <> 'declined';
create index payments_store_id_sale_id_idx on app.payments (store_id, sale_id);
create index payments_store_id_approved_by_idx on app.payments (store_id, approved_by);

alter table app.sales enable row level security;
alter table app.sale_lines enable row level security;
alter table app.payments enable row level security;

create policy sales_app_server on app.sales for all to app_server using (true) with check (true);
create policy sale_lines_app_server_select on app.sale_lines for select to app_server using (true);
create policy sale_lines_app_server_insert on app.sale_lines for insert to app_server with check (true);
create policy payments_app_server on app.payments for all to app_server using (true) with check (true);

-- A sale moves through its statuses and a payment through its states; a line never changes.
grant select, insert, update on app.sales, app.payments to app_server;
grant select, insert on app.sale_lines to app_server;
