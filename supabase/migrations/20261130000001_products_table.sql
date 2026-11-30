-- Products table: medicine/item master for each store (multi-tenant).
-- Requires pg_trgm extension for fast fuzzy search.

create extension if not exists pg_trgm;

-- Products table
create table if not exists public.products (
  id          uuid primary key default gen_random_uuid(),
  store_id    uuid not null references public.stores(id) on delete cascade,
  name        text not null,
  company     text not null default '',
  composition text not null default '',       -- salt / composition
  hsn_code    text not null default '',
  gst_percent numeric(5,2) not null default 12.00
    check (gst_percent >= 0 and gst_percent <= 100),
  pack_size   integer not null default 10
    check (pack_size > 0),
  unit        text not null default 'TAB'
    check (unit in ('TAB','CAP','SYP','INJ','TUBE','DROPS','SACHET','OINT','OTHER')),
  rack        text not null default '',
  schedule    text not null default 'OTC'
    check (schedule in ('H','H1','X','OTC')),
  reorder_level integer not null default 0
    check (reorder_level >= 0),
  is_active   boolean not null default true,
  search_text text generated always as (name || ' ' || company || ' ' || composition) stored,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Indexes
-- Composite index for store-scoped listing sorted by name
create index if not exists products_store_name_idx
  on public.products (store_id, name);

-- Trigram GIN index for fast fuzzy search within a store
-- Covers name, company, and composition via search_text
create index if not exists products_search_trgm_idx
  on public.products
  using gin (search_text gin_trgm_ops);

-- Index for store + active status filtering
create index if not exists products_store_active_idx
  on public.products (store_id, is_active);

-- Updated_at trigger
create trigger products_set_updated_at
  before update on public.products
  for each row
  execute function public.set_updated_at();

-- Enable RLS
alter table public.products enable row level security;

-- RLS: Store members can read their own store's products
create policy "products_select_own_store"
  on public.products
  for select
  to authenticated
  using (store_id = (select private.current_active_store_id()));

-- RLS: Owner and pharmacist can insert products for their store
create policy "products_insert_own_store"
  on public.products
  for insert
  to authenticated
  with check (
    store_id = (select private.current_active_store_id())
    and (select private.current_user_role()) in ('owner', 'pharmacist')
  );

-- RLS: Owner and pharmacist can update their store's products
create policy "products_update_own_store"
  on public.products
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

-- RLS: Only owner can delete products
create policy "products_delete_owner_only"
  on public.products
  for delete
  to authenticated
  using (
    store_id = (select private.current_active_store_id())
    and (select private.current_user_role()) = 'owner'
  );
