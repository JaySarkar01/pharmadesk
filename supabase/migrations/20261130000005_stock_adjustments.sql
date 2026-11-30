-- Stock Adjustments audit table + atomic adjust_batch_stock RPC.
-- Guarantees:
--   - All adjustments run inside a Postgres transaction with FOR UPDATE row lock.
--   - Prevents negative batch stock.
--   - Records immutable before/delta/after audit trail with reason.

create table if not exists public.stock_adjustments (
  id          uuid primary key default gen_random_uuid(),
  store_id    uuid not null references public.stores(id) on delete cascade,
  product_id  uuid not null references public.products(id) on delete restrict,
  batch_id    uuid not null references public.batches(id) on delete restrict,
  batch_no    text not null,
  qty_before  integer not null check (qty_before >= 0),
  qty_delta   integer not null check (qty_delta <> 0),
  qty_after   integer not null check (qty_after >= 0),
  reason_type text not null default 'manual'
    check (reason_type in ('damage', 'expired_writeoff', 'shrinkage', 'opening_correction', 'count_surplus', 'manual')),
  reason      text not null,
  adjusted_by uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now()
);

create index if not exists stock_adjustments_store_created_idx
  on public.stock_adjustments (store_id, created_at desc);

create index if not exists stock_adjustments_batch_idx
  on public.stock_adjustments (store_id, batch_id);

create index if not exists stock_adjustments_product_idx
  on public.stock_adjustments (store_id, product_id);

alter table public.stock_adjustments enable row level security;

create policy "stock_adjustments_select_own_store"
  on public.stock_adjustments
  for select
  to authenticated
  using (
    store_id = (select private.current_active_store_id())
    and (select private.current_user_role()) in ('owner', 'pharmacist')
  );

create policy "stock_adjustments_insert_own_store"
  on public.stock_adjustments
  for insert
  to authenticated
  with check (
    store_id = (select private.current_active_store_id())
    and (select private.current_user_role()) in ('owner', 'pharmacist')
  );

create policy "stock_adjustments_delete_owner_only"
  on public.stock_adjustments
  for delete
  to authenticated
  using (
    store_id = (select private.current_active_store_id())
    and (select private.current_user_role()) = 'owner'
  );

create or replace function public.adjust_batch_stock(
  p_batch_id uuid,
  p_qty_delta integer,
  p_reason_type text default 'manual',
  p_reason text default ''
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_store_id    uuid := private.current_active_store_id();
  v_role        text := private.current_user_role();
  v_user_id     uuid := auth.uid();
  v_reason_type text := coalesce(nullif(trim(coalesce(p_reason_type, '')), ''), 'manual');
  v_reason      text := trim(coalesce(p_reason, ''));
  v_batch       record;
  v_qty_after   integer;
  v_adj_id      uuid;
begin
  if v_store_id is null or v_role not in ('owner', 'pharmacist') then
    raise exception 'Unauthorized: only active store owners and pharmacists can adjust stock.';
  end if;

  if p_qty_delta is null or p_qty_delta = 0 then
    raise exception 'Adjustment quantity delta must be non-zero.';
  end if;

  if v_reason_type not in ('damage', 'expired_writeoff', 'shrinkage', 'opening_correction', 'count_surplus', 'manual') then
    raise exception 'Invalid adjustment reason type: %.', v_reason_type;
  end if;

  if length(v_reason) < 2 then
    raise exception 'Please provide a reason for the stock adjustment.';
  end if;

  select b.id, b.product_id, b.batch_no, b.qty_available
  into v_batch
  from public.batches b
  where b.id = p_batch_id and b.store_id = v_store_id
  for update;

  if v_batch.id is null then
    raise exception 'Batch not found for this store.';
  end if;

  v_qty_after := v_batch.qty_available + p_qty_delta;
  if v_qty_after < 0 then
    raise exception 'Adjustment (%) would result in negative stock (available: % units).',
      p_qty_delta, v_batch.qty_available;
  end if;

  update public.batches
  set qty_available = v_qty_after,
      updated_at    = now()
  where id = p_batch_id and store_id = v_store_id;

  insert into public.stock_adjustments (
    store_id, product_id, batch_id, batch_no,
    qty_before, qty_delta, qty_after,
    reason_type, reason, adjusted_by
  ) values (
    v_store_id, v_batch.product_id, p_batch_id, v_batch.batch_no,
    v_batch.qty_available, p_qty_delta, v_qty_after,
    v_reason_type, v_reason, v_user_id
  )
  returning id into v_adj_id;

  return jsonb_build_object(
    'adjustment_id', v_adj_id,
    'batch_id', p_batch_id,
    'qty_before', v_batch.qty_available,
    'qty_delta', p_qty_delta,
    'qty_after', v_qty_after
  );
end;
$$;

revoke all on function public.adjust_batch_stock(uuid, integer, text, text) from public, anon;
grant execute on function public.adjust_batch_stock(uuid, integer, text, text) to authenticated;
