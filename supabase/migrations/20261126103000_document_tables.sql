-- What:   issued tax documents (invoices and credit notes), their lines, the per-store counter
--         with the hash chain, the ZATCA outbox and submissions, the audit log, and the
--         idempotency keys.
-- Why:    outcomes O4 to O8, O10 and O11. An invoice number comes from one locked counter
--         row per store, never from a sequence (DB-7); a forked chain cannot be stored
--         (DB-8); a credit note cites one invoice of the same store (DB-17).
-- Risk:   none to data; new empty tables.
-- Verify: `npm run db:test` (document_tables.test.sql).

-- The next document number and the hash of the last document, one row per store. Issuing
-- locks this row (DB-7), so numbers have no gaps and a failed issue uses none.
create table app.invoice_counters (
  store_id uuid not null,
  last_number bigint not null default 0,
  last_hash text not null,
  created_at timestamptz not null default now(),
  constraint invoice_counters_pkey primary key (store_id),
  constraint invoice_counters_store_id_fkey
    foreign key (store_id) references app.stores (id) on delete restrict,
  constraint invoice_counters_last_number_check check (last_number >= 0),
  constraint invoice_counters_last_hash_check check (char_length(last_hash) between 1 and 200)
);

-- A simplified tax invoice or a credit note, exactly as issued. Never changed afterwards.
create table app.documents (
  id uuid not null default gen_random_uuid(),
  store_id uuid not null,
  kind text not null,
  -- An invoice belongs to one sale.
  sale_id uuid,
  -- A credit note cites one invoice; `refers_to_kind` is always 'invoice' and lets the
  -- foreign key prove that the cited document is an invoice and not another credit note.
  refers_to_document_id uuid,
  refers_to_kind text,
  invoice_number bigint not null,
  previous_hash text not null,
  hash text not null,
  -- Outcome O1: the issue time is the database clock, never a value from a client.
  issued_at timestamptz not null default now(),
  issued_by uuid not null,
  device_id uuid,
  currency text not null default 'SAR',
  vat_rate_bp integer not null,
  line_count integer not null,
  net_halalas bigint not null,
  vat_halalas bigint not null,
  total_with_vat_halalas bigint not null,
  rounding_halalas bigint not null,
  payable_halalas bigint not null,
  signed_xml text not null,
  qr text not null,
  created_at timestamptz not null default now(),
  constraint documents_pkey primary key (id),
  constraint documents_store_id_fkey foreign key (store_id) references app.stores (id) on delete restrict,
  constraint documents_store_id_sale_id_fkey
    foreign key (store_id, sale_id) references app.sales (store_id, id) on delete restrict,
  constraint documents_store_id_issued_by_fkey
    foreign key (store_id, issued_by) references app.users (store_id, id) on delete restrict,
  constraint documents_store_id_device_id_fkey
    foreign key (store_id, device_id) references app.devices (store_id, id) on delete restrict,
  constraint documents_store_id_id_key unique (store_id, id),
  constraint documents_store_id_id_kind_key unique (store_id, id, kind),
  -- Lets a line prove that it carries its document's kind and VAT rate.
  constraint documents_store_id_id_kind_vat_rate_bp_key unique (store_id, id, kind, vat_rate_bp),
  -- DB-17 (outcome O10): the cited document is an invoice of the same store.
  constraint documents_store_id_refers_to_document_id_refers_to_kind_fkey
    foreign key (store_id, refers_to_document_id, refers_to_kind)
    references app.documents (store_id, id, kind) on delete restrict,
  -- DB-7 (outcome O6): one number per store, used once.
  constraint documents_store_id_invoice_number_key unique (store_id, invoice_number),
  -- DB-8 (outcome O7): two documents can never follow the same predecessor.
  constraint documents_store_id_previous_hash_key unique (store_id, previous_hash),
  constraint documents_store_id_hash_key unique (store_id, hash),
  constraint documents_kind_check check (kind in ('invoice', 'credit_note')),
  constraint documents_kind_sale_id_check check ((kind = 'invoice') = (sale_id is not null)),
  constraint documents_kind_refers_to_document_id_check
    check ((kind = 'credit_note') = (refers_to_document_id is not null)),
  constraint documents_refers_to_kind_check
    check ((refers_to_document_id is null and refers_to_kind is null)
           or (refers_to_document_id is not null and refers_to_kind = 'invoice')),
  constraint documents_invoice_number_check check (invoice_number >= 1),
  constraint documents_previous_hash_check check (char_length(previous_hash) between 1 and 200),
  constraint documents_hash_check check (char_length(hash) between 1 and 200 and hash <> previous_hash),
  constraint documents_currency_check check (currency = 'SAR'),
  constraint documents_vat_rate_bp_check check (vat_rate_bp between 0 and 10000),
  constraint documents_line_count_check check (line_count between 1 and 200),
  constraint documents_net_halalas_check check (net_halalas >= 0),
  constraint documents_vat_halalas_check check (vat_halalas = app.vat_of_net(net_halalas, vat_rate_bp)),
  constraint documents_total_with_vat_halalas_check
    check (total_with_vat_halalas = net_halalas + vat_halalas),
  constraint documents_payable_halalas_check
    check (payable_halalas = total_with_vat_halalas + rounding_halalas and payable_halalas >= 0),
  constraint documents_rounding_halalas_check
    check (abs(rounding_halalas) <= app.max_rounding_for(line_count, vat_rate_bp)),
  constraint documents_signed_xml_check check (char_length(signed_xml) between 1 and 200000),
  constraint documents_qr_check check (char_length(qr) between 1 and 2000)
);

-- Outcome O8: a sale has at most one invoice.
create unique index documents_sale_id_key on app.documents (sale_id) where kind = 'invoice';
create index documents_store_id_sale_id_idx on app.documents (store_id, sale_id);
create index documents_store_id_refers_to_document_id_refers_to_kind_idx
  on app.documents (store_id, refers_to_document_id, refers_to_kind);
create index documents_store_id_issued_by_idx on app.documents (store_id, issued_by);
create index documents_store_id_device_id_idx on app.documents (store_id, device_id);
create index documents_store_id_issued_at_idx on app.documents (store_id, issued_at);

-- One line of an issued document. For an invoice the net follows D-13 rule 2. For a credit
-- note the line cites the invoice line it returns units of, and its net is that line's net
-- allocated by units, earlier refunds first (D-16), so refunds never exceed what was sold.
create table app.document_lines (
  id bigint generated always as identity,
  store_id uuid not null,
  document_id uuid not null,
  kind text not null,
  line_no integer not null,
  item_name text not null,
  unit_price_halalas bigint not null,
  quantity bigint not null,
  vat_rate_bp integer not null,
  gross_halalas bigint not null,
  net_halalas bigint not null,
  vat_halalas bigint not null,
  net_with_vat_halalas bigint not null,
  -- Credit note lines only: the invoice line, a copy of its quantity and net (proved equal
  -- by the foreign key), and how many of its units earlier credit notes already returned.
  invoice_line_id bigint,
  sold_quantity bigint,
  sold_net_halalas bigint,
  quantity_already_refunded bigint,
  created_at timestamptz not null default now(),
  constraint document_lines_pkey primary key (id),
  constraint document_lines_store_id_fkey foreign key (store_id) references app.stores (id) on delete restrict,
  constraint document_lines_store_id_document_id_kind_vat_rate_bp_fkey
    foreign key (store_id, document_id, kind, vat_rate_bp)
    references app.documents (store_id, id, kind, vat_rate_bp) on delete restrict,
  constraint document_lines_document_id_line_no_key unique (document_id, line_no),
  constraint document_lines_id_quantity_net_halalas_unit_price_halalas_key
    unique (id, quantity, net_halalas, unit_price_halalas),
  constraint document_lines_invoice_line_id_fkey
    foreign key (invoice_line_id, sold_quantity, sold_net_halalas, unit_price_halalas)
    references app.document_lines (id, quantity, net_halalas, unit_price_halalas) on delete restrict,
  -- Outcome O10: two credit notes can never both claim the same units of a line.
  constraint document_lines_invoice_line_id_quantity_already_refunded_key
    unique (invoice_line_id, quantity_already_refunded),
  constraint document_lines_kind_check check (kind in ('invoice', 'credit_note')),
  constraint document_lines_line_no_check check (line_no between 1 and 200),
  constraint document_lines_item_name_check check (char_length(item_name) between 1 and 120),
  constraint document_lines_unit_price_halalas_check check (unit_price_halalas between 0 and 100000000),
  constraint document_lines_quantity_check check (quantity between 1 and 100000),
  constraint document_lines_gross_halalas_check check (gross_halalas = unit_price_halalas * quantity),
  constraint document_lines_kind_invoice_line_id_check
    check ((kind = 'credit_note') = (invoice_line_id is not null)
           and (invoice_line_id is null) = (sold_quantity is null)
           and (invoice_line_id is null) = (sold_net_halalas is null)
           and (invoice_line_id is null) = (quantity_already_refunded is null)),
  -- Outcome O10: never more units returned than were sold.
  constraint document_lines_quantity_already_refunded_check
    check (quantity_already_refunded is null
           or (quantity_already_refunded >= 0 and quantity_already_refunded + quantity <= sold_quantity)),
  constraint document_lines_net_halalas_check
    check (net_halalas = case kind
      when 'invoice' then app.net_of_gross(gross_halalas, vat_rate_bp)
      else app.allocated_slice(sold_net_halalas, quantity_already_refunded, quantity, sold_quantity)
    end),
  constraint document_lines_vat_halalas_check check (vat_halalas = app.vat_of_net(net_halalas, vat_rate_bp)),
  constraint document_lines_net_with_vat_halalas_check
    check (net_with_vat_halalas = net_halalas + vat_halalas)
);

create index document_lines_store_id_document_id_kind_vat_rate_bp_idx
  on app.document_lines (store_id, document_id, kind, vat_rate_bp);
create index document_lines_invoice_line_id_sold_idx
  on app.document_lines (invoice_line_id, sold_quantity, sold_net_halalas, unit_price_halalas);

-- One row per issued document: where it stands with ZATCA (plan E5). Step 3 drains it.
create table app.zatca_outbox (
  document_id uuid not null,
  store_id uuid not null,
  state text not null default 'pending',
  attempts integer not null default 0,
  next_attempt_at timestamptz not null default now(),
  last_error_code text,
  created_at timestamptz not null default now(),
  constraint zatca_outbox_pkey primary key (document_id),
  constraint zatca_outbox_store_id_fkey foreign key (store_id) references app.stores (id) on delete restrict,
  constraint zatca_outbox_store_id_document_id_fkey
    foreign key (store_id, document_id) references app.documents (store_id, id) on delete restrict,
  constraint zatca_outbox_state_check
    check (state in ('pending', 'reported', 'rejected', 'submission_failed')),
  constraint zatca_outbox_attempts_check check (attempts >= 0),
  constraint zatca_outbox_last_error_code_check
    check (last_error_code is null or char_length(last_error_code) between 1 and 100)
);

create index zatca_outbox_store_id_document_id_idx on app.zatca_outbox (store_id, document_id);
create index zatca_outbox_store_id_state_next_attempt_at_idx
  on app.zatca_outbox (store_id, state, next_attempt_at);

-- Every attempt to report a document, as it happened. Never changed afterwards.
create table app.zatca_submissions (
  id bigint generated always as identity,
  store_id uuid not null,
  document_id uuid not null,
  outcome text not null,
  http_status integer,
  response_summary jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint zatca_submissions_pkey primary key (id),
  constraint zatca_submissions_store_id_fkey foreign key (store_id) references app.stores (id) on delete restrict,
  constraint zatca_submissions_store_id_document_id_fkey
    foreign key (store_id, document_id) references app.documents (store_id, id) on delete restrict,
  constraint zatca_submissions_outcome_check
    check (outcome in ('reported', 'rejected', 'submission_failed')),
  constraint zatca_submissions_http_status_check check (http_status is null or http_status between 100 and 599)
);

create index zatca_submissions_store_id_document_id_idx on app.zatca_submissions (store_id, document_id);

-- Who did what, written in the same transaction as the change itself (DB-16, outcome O11).
create table app.audit_log (
  id bigint generated always as identity,
  store_id uuid not null,
  actor_user_id uuid,
  actor_device_id uuid,
  action text not null,
  entity text not null,
  entity_id text not null,
  request_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint audit_log_pkey primary key (id),
  constraint audit_log_store_id_fkey foreign key (store_id) references app.stores (id) on delete restrict,
  constraint audit_log_store_id_actor_user_id_fkey
    foreign key (store_id, actor_user_id) references app.users (store_id, id) on delete restrict,
  constraint audit_log_store_id_actor_device_id_fkey
    foreign key (store_id, actor_device_id) references app.devices (store_id, id) on delete restrict,
  constraint audit_log_action_check check (action ~ '^[a-z_]+\.[a-z_]+$'),
  constraint audit_log_entity_check check (char_length(entity) between 1 and 50),
  constraint audit_log_entity_id_check check (char_length(entity_id) between 1 and 100)
);

create index audit_log_store_id_created_at_idx on app.audit_log (store_id, created_at);
create index audit_log_store_id_actor_user_id_idx on app.audit_log (store_id, actor_user_id);
create index audit_log_store_id_actor_device_id_idx on app.audit_log (store_id, actor_device_id);
create index audit_log_store_id_entity_entity_id_idx on app.audit_log (store_id, entity, entity_id);

-- API-5 (outcome O4): one row per state-changing request, written in the same transaction
-- as its effect, with the fingerprint of the request and the response to replay. Never pruned.
create table app.idempotency_keys (
  store_id uuid not null,
  key uuid not null,
  operation text not null,
  request_fingerprint text not null,
  response_status integer not null,
  response_body jsonb not null,
  created_at timestamptz not null default now(),
  constraint idempotency_keys_pkey primary key (store_id, key),
  constraint idempotency_keys_store_id_fkey foreign key (store_id) references app.stores (id) on delete restrict,
  constraint idempotency_keys_operation_check check (operation ~ '^[a-z_]+\.[a-z_]+$'),
  constraint idempotency_keys_request_fingerprint_check check (char_length(request_fingerprint) = 64),
  constraint idempotency_keys_response_status_check check (response_status between 200 and 599)
);

alter table app.invoice_counters enable row level security;
alter table app.documents enable row level security;
alter table app.document_lines enable row level security;
alter table app.zatca_outbox enable row level security;
alter table app.zatca_submissions enable row level security;
alter table app.audit_log enable row level security;
alter table app.idempotency_keys enable row level security;

create policy invoice_counters_app_server on app.invoice_counters for all to app_server using (true) with check (true);
create policy zatca_outbox_app_server on app.zatca_outbox for all to app_server using (true) with check (true);
create policy documents_app_server_select on app.documents for select to app_server using (true);
create policy documents_app_server_insert on app.documents for insert to app_server with check (true);
create policy document_lines_app_server_select on app.document_lines for select to app_server using (true);
create policy document_lines_app_server_insert on app.document_lines for insert to app_server with check (true);
create policy zatca_submissions_app_server_select on app.zatca_submissions for select to app_server using (true);
create policy zatca_submissions_app_server_insert on app.zatca_submissions for insert to app_server with check (true);
create policy audit_log_app_server_select on app.audit_log for select to app_server using (true);
create policy audit_log_app_server_insert on app.audit_log for insert to app_server with check (true);
create policy idempotency_keys_app_server_select on app.idempotency_keys for select to app_server using (true);
create policy idempotency_keys_app_server_insert on app.idempotency_keys for insert to app_server with check (true);

-- DB-6 (outcome O5): the server may add issued documents, lines, submissions, audit rows and
-- idempotency keys, and may never change or remove one. The counter and the outbox move.
grant select, insert, update on app.invoice_counters, app.zatca_outbox to app_server;
grant select, insert on
  app.documents, app.document_lines, app.zatca_submissions, app.audit_log, app.idempotency_keys
  to app_server;
