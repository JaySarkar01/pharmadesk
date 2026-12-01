-- Normalized salts catalog & product_salts junction table

create table if not exists public.salts (
  id              uuid primary key default gen_random_uuid(),
  name            text not null check (length(trim(name)) > 0),
  normalized_name text generated always as (
    lower(trim(regexp_replace(name, '\s+', ' ', 'g')))
  ) stored,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create unique index if not exists salts_normalized_name_uniq
  on public.salts (normalized_name);

create index if not exists salts_name_trgm_idx
  on public.salts using gin (name gin_trgm_ops);

create trigger salts_set_updated_at
  before update on public.salts
  for each row
  execute function public.set_updated_at();

alter table public.salts enable row level security;

create policy "salts_select_active_store"
  on public.salts
  for select
  to authenticated
  using ((select private.current_active_store_id()) is not null);

create policy "salts_insert_owner_pharmacist"
  on public.salts
  for insert
  to authenticated
  with check (
    (select private.current_active_store_id()) is not null
    and (select private.current_user_role()) in ('owner', 'pharmacist')
  );

create table if not exists public.product_salts (
  id                  uuid primary key default gen_random_uuid(),
  store_id            uuid not null references public.stores(id) on delete cascade,
  product_id          uuid not null references public.products(id) on delete cascade,
  salt_id             uuid not null references public.salts(id) on delete restrict,
  strength            text not null default '',
  normalized_strength text generated always as (
    lower(regexp_replace(trim(strength), '\s+', '', 'g'))
  ) stored,
  sort_order          integer not null default 0 check (sort_order >= 0),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  constraint product_salts_product_salt_uniq unique (product_id, salt_id)
);

create index if not exists product_salts_store_product_idx
  on public.product_salts (store_id, product_id, sort_order);

create index if not exists product_salts_store_salt_idx
  on public.product_salts (store_id, salt_id, product_id);

create index if not exists product_salts_salt_idx
  on public.product_salts (salt_id);

create index if not exists product_salts_product_id_idx
  on public.product_salts (product_id);

create trigger product_salts_set_updated_at
  before update on public.product_salts
  for each row
  execute function public.set_updated_at();

alter table public.product_salts enable row level security;

create policy "product_salts_select_own_store"
  on public.product_salts
  for select
  to authenticated
  using (store_id = (select private.current_active_store_id()));

create policy "product_salts_insert_own_store"
  on public.product_salts
  for insert
  to authenticated
  with check (
    store_id = (select private.current_active_store_id())
    and (select private.current_user_role()) in ('owner', 'pharmacist')
  );

create policy "product_salts_update_own_store"
  on public.product_salts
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

create policy "product_salts_delete_own_store"
  on public.product_salts
  for delete
  to authenticated
  using (
    store_id = (select private.current_active_store_id())
    and (select private.current_user_role()) in ('owner', 'pharmacist')
  );
