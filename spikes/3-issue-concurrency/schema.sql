-- Spike 3 only. A throw-away copy of the issuing core, in its own schema, so that the pattern
-- can be measured before the real schema is written in Step 2. Never applied as a migration.
drop schema if exists spike3 cascade;
create schema spike3;

create table spike3.counter (
  store_id bigint primary key,
  last_number bigint not null,
  last_hash text not null
);

create table spike3.document (
  store_id bigint not null references spike3.counter (store_id),
  invoice_number bigint not null,
  sale_id text not null,
  previous_hash text not null,
  hash text not null,
  constraint document_store_id_invoice_number_key unique (store_id, invoice_number),
  -- DB-8: a forked chain cannot be stored.
  constraint document_store_id_previous_hash_key unique (store_id, previous_hash),
  constraint document_sale_id_key unique (sale_id)
);

insert into spike3.counter (store_id, last_number, last_hash) values (1, 0, 'genesis');

-- DB-7: lock the store's counter row and read the next number. Nothing is written yet.
create function spike3.issue_begin(p_store_id bigint)
returns table (next_number bigint, previous_hash text)
language sql
as $$
  select c.last_number + 1, c.last_hash
  from spike3.counter c
  where c.store_id = p_store_id
  for update
$$;

-- Store the signed document and advance the counter, in the transaction that holds the lock.
create function spike3.issue_finish(
  p_store_id bigint, p_sale_id text, p_number bigint, p_previous_hash text, p_hash text
)
returns void
language sql
as $$
  insert into spike3.document (store_id, invoice_number, sale_id, previous_hash, hash)
  values (p_store_id, p_number, p_sale_id, p_previous_hash, p_hash);

  update spike3.counter
  set last_number = p_number, last_hash = p_hash
  where store_id = p_store_id;
$$;
