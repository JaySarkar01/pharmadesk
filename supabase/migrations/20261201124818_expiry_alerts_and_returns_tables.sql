-- Expiry Alerts, Expiry Returns tables, store_return_counters.expiry_seq,
-- and pg_cron extension setup.

create extension if not exists pg_cron with schema pg_catalog;

alter table public.store_return_counters
  add column if not exists expiry_seq bigint not null default 0;

-- ============================================================================
-- 1. Expiry Alerts Table
-- ============================================================================
create table if not exists public.expiry_alerts (
  id            uuid primary key default gen_random_uuid(),
  store_id      uuid not null references public.stores(id) on delete cascade,
  batch_id      uuid not null references public.batches(id) on delete cascade,
  product_id    uuid not null references public.products(id) on delete cascade,
  alert_tier    text not null check (alert_tier in ('expired', '30d', '60d', '90d')),
  expiry_date   date not null,
  qty_available integer not null check (qty_available >= 0),
  value_cost    numeric(12,2) not null default 0.00,
  is_read       boolean not null default false,
  read_at       timestamptz,
  resolved_at   timestamptz,
  alert_date    date not null default ((now() at time zone 'Asia/Kolkata')::date),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint expiry_alerts_batch_tier_uniq unique (batch_id, alert_tier)
);

create index if not exists expiry_alerts_store_unread_idx
  on public.expiry_alerts (store_id, is_read, resolved_at, created_at desc);

create index if not exists expiry_alerts_store_tier_idx
  on public.expiry_alerts (store_id, alert_tier, expiry_date asc);

create index if not exists expiry_alerts_batch_idx
  on public.expiry_alerts (batch_id);

create index if not exists expiry_alerts_product_idx
  on public.expiry_alerts (product_id);

create trigger expiry_alerts_set_updated_at
  before update on public.expiry_alerts
  for each row
  execute function public.set_updated_at();

alter table public.expiry_alerts enable row level security;

create policy "expiry_alerts_select_own_store"
  on public.expiry_alerts
  for select
  to authenticated
  using (store_id = (select private.current_active_store_id()));

create policy "expiry_alerts_insert_own_store"
  on public.expiry_alerts
  for insert
  to authenticated
  with check (
    store_id = (select private.current_active_store_id())
    and (select private.current_user_role()) in ('owner', 'pharmacist', 'cashier')
  );

create policy "expiry_alerts_update_own_store"
  on public.expiry_alerts
  for update
  to authenticated
  using (store_id = (select private.current_active_store_id()))
  with check (store_id = (select private.current_active_store_id()));

create policy "expiry_alerts_delete_owner_only"
  on public.expiry_alerts
  for delete
  to authenticated
  using (
    store_id = (select private.current_active_store_id())
    and (select private.current_user_role()) = 'owner'
  );

-- ============================================================================
-- 2. Expiry Returns ("Return to Supplier" batches grouped by supplier)
-- ============================================================================
create table if not exists public.expiry_returns (
  id                   uuid primary key default gen_random_uuid(),
  store_id             uuid not null references public.stores(id) on delete cascade,
  return_note_no       text not null,
  supplier_id          uuid not null references public.suppliers(id) on delete restrict,
  status               text not null default 'sent'
    check (status in ('draft', 'sent', 'credited', 'cancelled')),
  sent_date            date not null default ((now() at time zone 'Asia/Kolkata')::date),
  credited_date        date,
  settlement_mode      text not null default 'Ledger Debit',
  purchase_return_ids  uuid[] not null default '{}',
  purchase_return_nos  text[] not null default '{}',
  total_value_at_risk  numeric(12,2) not null default 0.00,
  notes                text not null default '',
  created_by           uuid references auth.users(id) on delete set null,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  constraint expiry_returns_store_note_uniq unique (store_id, return_note_no)
);

create index if not exists expiry_returns_store_status_idx
  on public.expiry_returns (store_id, status, created_at desc);

create index if not exists expiry_returns_supplier_idx
  on public.expiry_returns (store_id, supplier_id, created_at desc);

create trigger expiry_returns_set_updated_at
  before update on public.expiry_returns
  for each row
  execute function public.set_updated_at();

alter table public.expiry_returns enable row level security;

create policy "expiry_returns_select_own_store"
  on public.expiry_returns
  for select
  to authenticated
  using (
    store_id = (select private.current_active_store_id())
    and (select private.current_user_role()) in ('owner', 'pharmacist')
  );

create policy "expiry_returns_insert_own_store"
  on public.expiry_returns
  for insert
  to authenticated
  with check (
    store_id = (select private.current_active_store_id())
    and (select private.current_user_role()) in ('owner', 'pharmacist')
  );

create policy "expiry_returns_update_own_store"
  on public.expiry_returns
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

create policy "expiry_returns_delete_owner_only"
  on public.expiry_returns
  for delete
  to authenticated
  using (
    store_id = (select private.current_active_store_id())
    and (select private.current_user_role()) = 'owner'
  );

create table if not exists public.expiry_return_items (
  id               uuid primary key default gen_random_uuid(),
  store_id         uuid not null references public.stores(id) on delete cascade,
  expiry_return_id uuid not null references public.expiry_returns(id) on delete cascade,
  purchase_id      uuid not null references public.purchases(id) on delete restrict,
  purchase_item_id uuid not null references public.purchase_items(id) on delete restrict,
  product_id       uuid not null references public.products(id) on delete restrict,
  batch_id         uuid not null references public.batches(id) on delete restrict,
  batch_no         text not null,
  expiry_date      date not null,
  pack_size        integer not null check (pack_size > 0),
  qty_base_units   integer not null check (qty_base_units > 0),
  purchase_rate    numeric(12,2) not null default 0.00,
  value_at_risk    numeric(12,2) not null default 0.00,
  created_at       timestamptz not null default now()
);

create index if not exists expiry_return_items_return_idx
  on public.expiry_return_items (store_id, expiry_return_id);

create index if not exists expiry_return_items_batch_idx
  on public.expiry_return_items (store_id, batch_id);

create index if not exists expiry_return_items_purchase_idx
  on public.expiry_return_items (purchase_id);

create index if not exists expiry_return_items_purchase_item_idx
  on public.expiry_return_items (purchase_item_id);

create index if not exists expiry_return_items_product_idx
  on public.expiry_return_items (product_id);

alter table public.expiry_return_items enable row level security;

create policy "expiry_return_items_select_own_store"
  on public.expiry_return_items
  for select
  to authenticated
  using (
    store_id = (select private.current_active_store_id())
    and (select private.current_user_role()) in ('owner', 'pharmacist')
  );

create policy "expiry_return_items_insert_own_store"
  on public.expiry_return_items
  for insert
  to authenticated
  with check (
    store_id = (select private.current_active_store_id())
    and (select private.current_user_role()) in ('owner', 'pharmacist')
  );

create policy "expiry_return_items_delete_owner_only"
  on public.expiry_return_items
  for delete
  to authenticated
  using (
    store_id = (select private.current_active_store_id())
    and (select private.current_user_role()) = 'owner'
  );
