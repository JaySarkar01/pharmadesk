-- Supplier, Customer, Party Ledger, and Doctor masters (multi-tenant).
-- Guarantees:
--   - Every table is scoped by store_id with RLS via private.current_active_store_id().
--   - Money fields use numeric(12,2).
--   - Ledger entries enforce single-party FK + same-store ownership check.

create extension if not exists pg_trgm;

-- ============================================================================
-- 1. Suppliers
-- ============================================================================
create table if not exists public.suppliers (
  id                   uuid primary key default gen_random_uuid(),
  store_id             uuid not null references public.stores(id) on delete cascade,
  name                 text not null,
  mobile               text not null default '',
  address              text not null default '',
  gstin                text not null default '',
  opening_balance      numeric(12,2) not null default 0.00
    check (opening_balance >= 0),
  opening_balance_type text not null default 'credit'
    check (opening_balance_type in ('credit', 'debit')),
  is_active            boolean not null default true,
  search_text          text generated always as (name || ' ' || mobile || ' ' || gstin) stored,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);

create index if not exists suppliers_store_name_idx
  on public.suppliers (store_id, name);

create index if not exists suppliers_store_active_idx
  on public.suppliers (store_id, is_active);

create index if not exists suppliers_search_trgm_idx
  on public.suppliers
  using gin (search_text gin_trgm_ops);

create trigger suppliers_set_updated_at
  before update on public.suppliers
  for each row
  execute function public.set_updated_at();

alter table public.suppliers enable row level security;

create policy "suppliers_select_own_store"
  on public.suppliers
  for select
  to authenticated
  using (store_id = (select private.current_active_store_id()));

create policy "suppliers_insert_own_store"
  on public.suppliers
  for insert
  to authenticated
  with check (
    store_id = (select private.current_active_store_id())
    and (select private.current_user_role()) in ('owner', 'pharmacist')
  );

create policy "suppliers_update_own_store"
  on public.suppliers
  for update
  to authenticated
  using (
    store_id = (select private.current_active_store_id())
    and (select private.current_user_role()) in ('owner', 'pharmacist')
  )
  with check (
    store_id = (select private.current_active_store_id())
    and (select private.current_user_role()) in ('owner', 'pharmacist')
  );

create policy "suppliers_delete_owner_only"
  on public.suppliers
  for delete
  to authenticated
  using (
    store_id = (select private.current_active_store_id())
    and (select private.current_user_role()) = 'owner'
  );

-- ============================================================================
-- 2. Customers
-- ============================================================================
create table if not exists public.customers (
  id                   uuid primary key default gen_random_uuid(),
  store_id             uuid not null references public.stores(id) on delete cascade,
  name                 text not null,
  mobile               text not null default '',
  address              text not null default '',
  gstin                text not null default '',
  opening_balance      numeric(12,2) not null default 0.00
    check (opening_balance >= 0),
  opening_balance_type text not null default 'debit'
    check (opening_balance_type in ('credit', 'debit')),
  is_active            boolean not null default true,
  search_text          text generated always as (name || ' ' || mobile || ' ' || gstin) stored,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);

create index if not exists customers_store_name_idx
  on public.customers (store_id, name);

create index if not exists customers_store_active_idx
  on public.customers (store_id, is_active);

create index if not exists customers_search_trgm_idx
  on public.customers
  using gin (search_text gin_trgm_ops);

create trigger customers_set_updated_at
  before update on public.customers
  for each row
  execute function public.set_updated_at();

alter table public.customers enable row level security;

create policy "customers_select_own_store"
  on public.customers
  for select
  to authenticated
  using (store_id = (select private.current_active_store_id()));

create policy "customers_insert_own_store"
  on public.customers
  for insert
  to authenticated
  with check (
    store_id = (select private.current_active_store_id())
    and (select private.current_user_role()) in ('owner', 'pharmacist', 'cashier')
  );

create policy "customers_update_own_store"
  on public.customers
  for update
  to authenticated
  using (
    store_id = (select private.current_active_store_id())
    and (select private.current_user_role()) in ('owner', 'pharmacist', 'cashier')
  )
  with check (
    store_id = (select private.current_active_store_id())
    and (select private.current_user_role()) in ('owner', 'pharmacist', 'cashier')
  );

create policy "customers_delete_owner_only"
  on public.customers
  for delete
  to authenticated
  using (
    store_id = (select private.current_active_store_id())
    and (select private.current_user_role()) = 'owner'
  );

-- ============================================================================
-- 3. Party Ledger Entries (credit / debit history for Suppliers & Customers)
-- ============================================================================
create table if not exists public.party_ledger_entries (
  id             uuid primary key default gen_random_uuid(),
  store_id       uuid not null references public.stores(id) on delete cascade,
  party_type     text not null check (party_type in ('supplier', 'customer')),
  supplier_id    uuid references public.suppliers(id) on delete cascade,
  customer_id    uuid references public.customers(id) on delete cascade,
  entry_date     date not null default current_date,
  entry_type     text not null check (entry_type in ('credit', 'debit')),
  amount         numeric(12,2) not null check (amount > 0),
  reference_type text not null default 'manual'
    check (reference_type in ('purchase', 'sale', 'payment', 'receipt', 'return', 'adjustment', 'manual')),
  reference_no   text not null default '',
  payment_mode   text not null default '',
  notes          text not null default '',
  created_by     uuid references auth.users(id) on delete set null,
  created_at     timestamptz not null default now(),
  constraint party_ledger_entries_single_party_chk check (
    (party_type = 'supplier' and supplier_id is not null and customer_id is null)
    or
    (party_type = 'customer' and customer_id is not null and supplier_id is null)
  )
);

create index if not exists party_ledger_supplier_idx
  on public.party_ledger_entries (store_id, supplier_id, entry_date, created_at)
  where supplier_id is not null;

create index if not exists party_ledger_customer_idx
  on public.party_ledger_entries (store_id, customer_id, entry_date, created_at)
  where customer_id is not null;

alter table public.party_ledger_entries enable row level security;

create policy "party_ledger_select_own_store"
  on public.party_ledger_entries
  for select
  to authenticated
  using (store_id = (select private.current_active_store_id()));

create policy "party_ledger_insert_own_store"
  on public.party_ledger_entries
  for insert
  to authenticated
  with check (
    store_id = (select private.current_active_store_id())
    and (
      (
        party_type = 'supplier'
        and (select private.current_user_role()) in ('owner', 'pharmacist')
        and exists (
          select 1 from public.suppliers s
          where s.id = supplier_id
            and s.store_id = (select private.current_active_store_id())
        )
      )
      or
      (
        party_type = 'customer'
        and (select private.current_user_role()) in ('owner', 'pharmacist', 'cashier')
        and exists (
          select 1 from public.customers c
          where c.id = customer_id
            and c.store_id = (select private.current_active_store_id())
        )
      )
    )
  );

create policy "party_ledger_delete_owner_only"
  on public.party_ledger_entries
  for delete
  to authenticated
  using (
    store_id = (select private.current_active_store_id())
    and (select private.current_user_role()) = 'owner'
  );

-- ============================================================================
-- 4. Doctors
-- ============================================================================
create table if not exists public.doctors (
  id              uuid primary key default gen_random_uuid(),
  store_id        uuid not null references public.stores(id) on delete cascade,
  name            text not null,
  mobile          text not null default '',
  registration_no text not null default '',
  specialization  text not null default '',
  clinic_name     text not null default '',
  address         text not null default '',
  is_active       boolean not null default true,
  search_text     text generated always as (name || ' ' || mobile || ' ' || registration_no || ' ' || specialization || ' ' || clinic_name) stored,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index if not exists doctors_store_name_idx
  on public.doctors (store_id, name);

create index if not exists doctors_store_active_idx
  on public.doctors (store_id, is_active);

create index if not exists doctors_search_trgm_idx
  on public.doctors
  using gin (search_text gin_trgm_ops);

create trigger doctors_set_updated_at
  before update on public.doctors
  for each row
  execute function public.set_updated_at();

alter table public.doctors enable row level security;

create policy "doctors_select_own_store"
  on public.doctors
  for select
  to authenticated
  using (store_id = (select private.current_active_store_id()));

create policy "doctors_insert_own_store"
  on public.doctors
  for insert
  to authenticated
  with check (
    store_id = (select private.current_active_store_id())
    and (select private.current_user_role()) in ('owner', 'pharmacist', 'cashier')
  );

create policy "doctors_update_own_store"
  on public.doctors
  for update
  to authenticated
  using (
    store_id = (select private.current_active_store_id())
    and (select private.current_user_role()) in ('owner', 'pharmacist', 'cashier')
  )
  with check (
    store_id = (select private.current_active_store_id())
    and (select private.current_user_role()) in ('owner', 'pharmacist', 'cashier')
  );

create policy "doctors_delete_owner_only"
  on public.doctors
  for delete
  to authenticated
  using (
    store_id = (select private.current_active_store_id())
    and (select private.current_user_role()) = 'owner'
  );
