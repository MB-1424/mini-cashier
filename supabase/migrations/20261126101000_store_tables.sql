-- What:   the tables that describe the shop: stores, users, devices, sessions and items.
-- Why:    plan A4 (enrolment, cashier sign-in, item list) and DB-1: every invariant that one
--         row can express is a named constraint. Row level security is on for every table
--         and only `app_server` has a policy (DB-12).
-- Risk:   none to data; new empty tables.
-- Verify: `npm run db:test` (store_tables.test.sql, catalog_rules.test.sql).

-- One shop (plan A5 keeps a store_id on every other table for a later second shop).
-- The seller fields are what a simplified tax invoice must carry.
create table app.stores (
  id uuid not null default gen_random_uuid(),
  name text not null,
  vat_number text not null,
  commercial_registration text not null,
  street text not null,
  building_number text not null,
  additional_number text not null,
  district text not null,
  city text not null,
  postal_code text not null,
  country_code text not null default 'SA',
  vat_rate_bp integer not null default 1500,
  currency text not null default 'SAR',
  created_at timestamptz not null default now(),
  constraint stores_pkey primary key (id),
  constraint stores_name_check check (char_length(name) between 1 and 200),
  constraint stores_vat_number_check check (vat_number ~ '^3[0-9]{13}3$'),
  constraint stores_commercial_registration_check check (commercial_registration ~ '^[0-9]{10}$'),
  constraint stores_street_check check (char_length(street) between 1 and 200),
  constraint stores_building_number_check check (building_number ~ '^[0-9]{4}$'),
  constraint stores_additional_number_check check (additional_number ~ '^[0-9]{4}$'),
  constraint stores_district_check check (char_length(district) between 1 and 200),
  constraint stores_city_check check (char_length(city) between 1 and 200),
  constraint stores_postal_code_check check (postal_code ~ '^[0-9]{5}$'),
  constraint stores_country_code_check check (country_code = 'SA'),
  constraint stores_vat_rate_bp_check check (vat_rate_bp between 0 and 10000),
  -- MON-9: a second currency can never be mixed in silently.
  constraint stores_currency_check check (currency = 'SAR')
);

-- People: the shop owner, cashiers and support (plan A3). A cashier signs in with a code and
-- a PIN; only the PIN's hash is stored (SEC-2), and five failures lock the user (SEC-3).
create table app.users (
  id uuid not null default gen_random_uuid(),
  store_id uuid not null,
  role text not null,
  code text not null,
  display_name text not null,
  pin_hash text,
  failed_pin_attempts integer not null default 0,
  locked_at timestamptz,
  is_enabled boolean not null default true,
  created_at timestamptz not null default now(),
  constraint users_pkey primary key (id),
  constraint users_store_id_fkey foreign key (store_id) references app.stores (id) on delete restrict,
  constraint users_store_id_id_key unique (store_id, id),
  constraint users_store_id_code_key unique (store_id, code),
  constraint users_role_check check (role in ('owner', 'cashier', 'support')),
  constraint users_code_check check (code ~ '^[0-9]{3,8}$'),
  constraint users_display_name_check check (char_length(display_name) between 1 and 100),
  constraint users_pin_hash_check check (pin_hash is null or char_length(pin_hash) between 20 and 300),
  constraint users_role_pin_hash_check check (role <> 'cashier' or pin_hash is not null),
  constraint users_failed_pin_attempts_check check (failed_pin_attempts between 0 and 5),
  constraint users_failed_pin_attempts_locked_at_check
    check ((failed_pin_attempts = 5) = (locked_at is not null))
);

-- Handhelds. A device is enrolled once with a one-time code and then holds a random token;
-- only hashes are stored (SEC-4). A revoked device can never sell again (SEC-5).
create table app.devices (
  id uuid not null default gen_random_uuid(),
  store_id uuid not null,
  name text not null,
  enrolment_code_hash text,
  enrolment_expires_at timestamptz,
  token_hash text,
  enrolled_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  constraint devices_pkey primary key (id),
  constraint devices_store_id_fkey foreign key (store_id) references app.stores (id) on delete restrict,
  constraint devices_store_id_id_key unique (store_id, id),
  constraint devices_token_hash_key unique (token_hash),
  constraint devices_enrolment_code_hash_key unique (enrolment_code_hash),
  constraint devices_name_check check (char_length(name) between 1 and 100),
  constraint devices_enrolment_code_hash_check
    check (enrolment_code_hash is null or char_length(enrolment_code_hash) = 64),
  constraint devices_token_hash_check check (token_hash is null or char_length(token_hash) = 64),
  constraint devices_enrolment_code_hash_enrolment_expires_at_check
    check ((enrolment_code_hash is null) = (enrolment_expires_at is null)),
  constraint devices_token_hash_enrolled_at_check check ((token_hash is null) = (enrolled_at is null)),
  -- A code is either still waiting or has been used; never both.
  constraint devices_enrolment_code_hash_token_hash_check
    check (enrolment_code_hash is null or token_hash is null)
);

-- A cashier's short session on one device. Only the token's hash is stored (SEC-4).
create table app.sessions (
  id uuid not null default gen_random_uuid(),
  store_id uuid not null,
  user_id uuid not null,
  device_id uuid not null,
  token_hash text not null,
  expires_at timestamptz not null,
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  constraint sessions_pkey primary key (id),
  constraint sessions_store_id_fkey foreign key (store_id) references app.stores (id) on delete restrict,
  constraint sessions_store_id_user_id_fkey
    foreign key (store_id, user_id) references app.users (store_id, id) on delete restrict,
  constraint sessions_store_id_device_id_fkey
    foreign key (store_id, device_id) references app.devices (store_id, id) on delete restrict,
  constraint sessions_token_hash_key unique (token_hash),
  constraint sessions_token_hash_check check (char_length(token_hash) = 64),
  constraint sessions_expires_at_check check (expires_at > created_at)
);

create index sessions_store_id_user_id_idx on app.sessions (store_id, user_id);
create index sessions_store_id_device_id_idx on app.sessions (store_id, device_id);

-- What the shop sells. The price is the shelf price in halalas, VAT included (MON-1).
-- Editing an item never changes a past sale: sale lines keep their own copy (DB-6).
create table app.items (
  id uuid not null default gen_random_uuid(),
  store_id uuid not null,
  name text not null,
  price_halalas bigint not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint items_pkey primary key (id),
  constraint items_store_id_fkey foreign key (store_id) references app.stores (id) on delete restrict,
  constraint items_store_id_id_key unique (store_id, id),
  constraint items_name_check check (char_length(name) between 1 and 120),
  -- Up to 1,000,000.00 riyals for one unit; keeps every later product inside bigint.
  constraint items_price_halalas_check check (price_halalas between 0 and 100000000)
);

create index items_store_id_idx on app.items (store_id);

-- DB-12: row level security on every table; the server role is the only one with a policy.
alter table app.stores enable row level security;
alter table app.users enable row level security;
alter table app.devices enable row level security;
alter table app.sessions enable row level security;
alter table app.items enable row level security;

create policy stores_app_server on app.stores for all to app_server using (true) with check (true);
create policy users_app_server on app.users for all to app_server using (true) with check (true);
create policy devices_app_server on app.devices for all to app_server using (true) with check (true);
create policy sessions_app_server on app.sessions for all to app_server using (true) with check (true);
create policy items_app_server on app.items for all to app_server using (true) with check (true);

-- These rows are edited through the write functions; nothing is ever deleted (no DELETE grant).
grant select, insert, update on app.stores, app.users, app.devices, app.sessions, app.items to app_server;
