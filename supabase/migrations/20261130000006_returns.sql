-- Sales Returns (Credit Notes) and Purchase Returns (Debit Notes).
-- Guarantees:
--   - All tables scoped by store_id with RLS.
--   - create_sales_return(): restores batch qty_available, records negative sale_payments refund (if paid),
--     and posts customer party_ledger_entries credit (+ debit if refunded in cash/UPI/card).
--   - create_purchase_return(): verifies remaining purchase qty & available batch stock, deducts batch qty_available,
--     and posts supplier party_ledger_entries debit (+ credit if immediate cash/UPI refund received).

-- ============================================================================
-- 1. Store Return Counters (SR000001..., PR000001...)
-- ============================================================================
create table if not exists public.store_return_counters (
  store_id     uuid primary key references public.stores(id) on delete cascade,
  sales_seq    bigint not null default 0 check (sales_seq >= 0),
  purchase_seq bigint not null default 0 check (purchase_seq >= 0),
  updated_at   timestamptz not null default now()
);

alter table public.store_return_counters enable row level security;

create policy "store_return_counters_select_own_store"
  on public.store_return_counters
  for select
  to authenticated
  using (store_id = (select private.current_active_store_id()));

create policy "store_return_counters_insert_own_store"
  on public.store_return_counters
  for insert
  to authenticated
  with check (
    store_id = (select private.current_active_store_id())
    and (select private.current_user_role()) in ('owner', 'pharmacist', 'cashier')
  );

create policy "store_return_counters_update_own_store"
  on public.store_return_counters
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

-- ============================================================================
-- 2. Sales Returns & Items
-- ============================================================================
create table if not exists public.sales_returns (
  id              uuid primary key default gen_random_uuid(),
  store_id        uuid not null references public.stores(id) on delete cascade,
  return_no       text not null,
  return_date     timestamptz not null default now(),
  sale_id         uuid not null references public.sales(id) on delete restrict,
  customer_id     uuid references public.customers(id) on delete restrict,
  refund_mode     text not null default 'Cash'
    check (refund_mode in ('Cash', 'UPI', 'Card', 'Bank Transfer', 'Ledger Credit')),
  taxable_amount  numeric(12,2) not null default 0.00,
  gst_amount      numeric(12,2) not null default 0.00,
  total_amount    numeric(12,2) not null default 0.00 check (total_amount >= 0),
  refunded_amount numeric(12,2) not null default 0.00 check (refunded_amount >= 0),
  reason          text not null default '',
  created_by      uuid references auth.users(id) on delete set null,
  created_at      timestamptz not null default now(),
  constraint sales_returns_store_return_no_uniq unique (store_id, return_no)
);

create index if not exists sales_returns_store_date_idx
  on public.sales_returns (store_id, return_date desc, created_at desc);

create index if not exists sales_returns_sale_idx
  on public.sales_returns (store_id, sale_id);

create index if not exists sales_returns_customer_idx
  on public.sales_returns (store_id, customer_id)
  where customer_id is not null;

alter table public.sales_returns enable row level security;

create policy "sales_returns_select_own_store"
  on public.sales_returns
  for select
  to authenticated
  using (store_id = (select private.current_active_store_id()));

create policy "sales_returns_insert_own_store"
  on public.sales_returns
  for insert
  to authenticated
  with check (
    store_id = (select private.current_active_store_id())
    and (select private.current_user_role()) in ('owner', 'pharmacist', 'cashier')
  );

create policy "sales_returns_delete_owner_only"
  on public.sales_returns
  for delete
  to authenticated
  using (
    store_id = (select private.current_active_store_id())
    and (select private.current_user_role()) = 'owner'
  );

create table if not exists public.sales_return_items (
  id              uuid primary key default gen_random_uuid(),
  store_id        uuid not null references public.stores(id) on delete cascade,
  sales_return_id uuid not null references public.sales_returns(id) on delete cascade,
  sale_item_id    uuid not null references public.sale_items(id) on delete restrict,
  product_id      uuid not null references public.products(id) on delete restrict,
  batch_id        uuid not null references public.batches(id) on delete restrict,
  batch_no        text not null,
  qty_base_units  integer not null check (qty_base_units > 0),
  taxable_amount  numeric(12,2) not null default 0.00,
  gst_percent     numeric(5,2) not null default 12.00,
  gst_amount      numeric(12,2) not null default 0.00,
  line_total      numeric(12,2) not null default 0.00,
  created_at      timestamptz not null default now()
);

create index if not exists sales_return_items_return_idx
  on public.sales_return_items (store_id, sales_return_id);

create index if not exists sales_return_items_sale_item_idx
  on public.sales_return_items (store_id, sale_item_id);

create index if not exists sales_return_items_batch_idx
  on public.sales_return_items (store_id, batch_id);

alter table public.sales_return_items enable row level security;

create policy "sales_return_items_select_own_store"
  on public.sales_return_items
  for select
  to authenticated
  using (store_id = (select private.current_active_store_id()));

create policy "sales_return_items_insert_own_store"
  on public.sales_return_items
  for insert
  to authenticated
  with check (
    store_id = (select private.current_active_store_id())
    and (select private.current_user_role()) in ('owner', 'pharmacist', 'cashier')
  );

create policy "sales_return_items_delete_owner_only"
  on public.sales_return_items
  for delete
  to authenticated
  using (
    store_id = (select private.current_active_store_id())
    and (select private.current_user_role()) = 'owner'
  );

-- ============================================================================
-- 3. Purchase Returns & Items
-- ============================================================================
create table if not exists public.purchase_returns (
  id              uuid primary key default gen_random_uuid(),
  store_id        uuid not null references public.stores(id) on delete cascade,
  return_no       text not null,
  return_date     date not null default (now() at time zone 'Asia/Kolkata')::date,
  purchase_id     uuid not null references public.purchases(id) on delete restrict,
  supplier_id     uuid not null references public.suppliers(id) on delete restrict,
  settlement_mode text not null default 'Ledger Debit'
    check (settlement_mode in ('Ledger Debit', 'Cash', 'UPI', 'Bank Transfer')),
  taxable_amount  numeric(12,2) not null default 0.00,
  gst_amount      numeric(12,2) not null default 0.00,
  total_amount    numeric(12,2) not null default 0.00 check (total_amount >= 0),
  reason          text not null default '',
  created_by      uuid references auth.users(id) on delete set null,
  created_at      timestamptz not null default now(),
  constraint purchase_returns_store_return_no_uniq unique (store_id, return_no)
);

create index if not exists purchase_returns_store_date_idx
  on public.purchase_returns (store_id, return_date desc, created_at desc);

create index if not exists purchase_returns_purchase_idx
  on public.purchase_returns (store_id, purchase_id);

create index if not exists purchase_returns_supplier_idx
  on public.purchase_returns (store_id, supplier_id);

alter table public.purchase_returns enable row level security;

create policy "purchase_returns_select_own_store"
  on public.purchase_returns
  for select
  to authenticated
  using (
    store_id = (select private.current_active_store_id())
    and (select private.current_user_role()) in ('owner', 'pharmacist')
  );

create policy "purchase_returns_insert_own_store"
  on public.purchase_returns
  for insert
  to authenticated
  with check (
    store_id = (select private.current_active_store_id())
    and (select private.current_user_role()) in ('owner', 'pharmacist')
  );

create policy "purchase_returns_delete_owner_only"
  on public.purchase_returns
  for delete
  to authenticated
  using (
    store_id = (select private.current_active_store_id())
    and (select private.current_user_role()) = 'owner'
  );

create table if not exists public.purchase_return_items (
  id                 uuid primary key default gen_random_uuid(),
  store_id           uuid not null references public.stores(id) on delete cascade,
  purchase_return_id uuid not null references public.purchase_returns(id) on delete cascade,
  purchase_item_id   uuid not null references public.purchase_items(id) on delete restrict,
  product_id         uuid not null references public.products(id) on delete restrict,
  batch_id           uuid not null references public.batches(id) on delete restrict,
  batch_no           text not null,
  qty_base_units     integer not null check (qty_base_units > 0),
  taxable_amount     numeric(12,2) not null default 0.00,
  gst_percent        numeric(5,2) not null default 12.00,
  gst_amount         numeric(12,2) not null default 0.00,
  line_total         numeric(12,2) not null default 0.00,
  created_at         timestamptz not null default now()
);

create index if not exists purchase_return_items_return_idx
  on public.purchase_return_items (store_id, purchase_return_id);

create index if not exists purchase_return_items_item_idx
  on public.purchase_return_items (store_id, purchase_item_id);

create index if not exists purchase_return_items_batch_idx
  on public.purchase_return_items (store_id, batch_id);

alter table public.purchase_return_items enable row level security;

create policy "purchase_return_items_select_own_store"
  on public.purchase_return_items
  for select
  to authenticated
  using (
    store_id = (select private.current_active_store_id())
    and (select private.current_user_role()) in ('owner', 'pharmacist')
  );

create policy "purchase_return_items_insert_own_store"
  on public.purchase_return_items
  for insert
  to authenticated
  with check (
    store_id = (select private.current_active_store_id())
    and (select private.current_user_role()) in ('owner', 'pharmacist')
  );

create policy "purchase_return_items_delete_owner_only"
  on public.purchase_return_items
  for delete
  to authenticated
  using (
    store_id = (select private.current_active_store_id())
    and (select private.current_user_role()) = 'owner'
  );

-- ============================================================================
-- 4. Atomic RPC: create_sales_return
-- ============================================================================
create or replace function public.create_sales_return(
  p_sale_id uuid,
  p_refund_mode text default 'Cash',
  p_reason text default '',
  p_items jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_store_id      uuid := private.current_active_store_id();
  v_role          text := private.current_user_role();
  v_user_id       uuid := auth.uid();
  v_today         date := (now() at time zone 'Asia/Kolkata')::date;
  v_mode          text := coalesce(nullif(trim(coalesce(p_refund_mode, '')), ''), 'Cash');
  v_reason        text := trim(coalesce(p_reason, ''));
  v_sale          record;
  v_seq           bigint;
  v_return_no     text;
  v_return_id     uuid;
  v_req           record;
  v_si            record;
  v_returned_so_far integer;
  v_returnable    integer;
  v_line_total    numeric(12,2);
  v_line_taxable  numeric(12,2);
  v_line_gst      numeric(12,2);
  v_taxable_tot   numeric(12,2) := 0;
  v_gst_tot       numeric(12,2) := 0;
  v_grand_total   numeric(12,2) := 0;
  v_refunded      numeric(12,2) := 0;
begin
  if v_store_id is null or v_role not in ('owner', 'pharmacist', 'cashier') then
    raise exception 'Unauthorized: only active store staff can record sales returns.';
  end if;

  if v_mode not in ('Cash', 'UPI', 'Card', 'Bank Transfer', 'Ledger Credit') then
    raise exception 'Invalid refund mode: %.', v_mode;
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Select at least one medicine line to return.';
  end if;

  select * into v_sale
  from public.sales s
  where s.id = p_sale_id and s.store_id = v_store_id
  for update;

  if v_sale.id is null then
    raise exception 'Original bill not found for this store.';
  end if;

  if v_sale.status <> 'completed' then
    raise exception 'Cannot return items from a % bill (%).', v_sale.status, v_sale.bill_no;
  end if;

  if v_mode = 'Ledger Credit' and v_sale.customer_id is null then
    raise exception 'Customer must be linked to this bill for Ledger Credit refund.';
  end if;

  insert into public.store_return_counters (store_id, sales_seq, purchase_seq)
  values (v_store_id, 1, 0)
  on conflict (store_id)
  do update set
    sales_seq  = public.store_return_counters.sales_seq + 1,
    updated_at = now()
  returning sales_seq into v_seq;

  v_return_no := 'SR' || lpad(v_seq::text, 6, '0');

  insert into public.sales_returns (
    store_id, return_no, sale_id, customer_id, refund_mode, reason, created_by
  ) values (
    v_store_id, v_return_no, p_sale_id, v_sale.customer_id, v_mode, v_reason, v_user_id
  )
  returning id into v_return_id;

  for v_req in
    select
      (elem->>'sale_item_id')::uuid as sale_item_id,
      sum(coalesce((elem->>'qty_base_units')::integer, 0))::integer as qty_base_units,
      min(coalesce((elem->>'qty_base_units')::integer, 0))::integer as min_qty
    from jsonb_array_elements(p_items) as t(elem)
    group by (elem->>'sale_item_id')::uuid
    order by (elem->>'sale_item_id')::uuid asc
  loop
    if v_req.min_qty <= 0 or v_req.qty_base_units <= 0 then
      raise exception 'Return quantity must be greater than zero.';
    end if;

    select * into v_si
    from public.sale_items si
    where si.id = v_req.sale_item_id
      and si.sale_id = p_sale_id
      and si.store_id = v_store_id
    for update;

    if v_si.id is null then
      raise exception 'Selected sale item does not belong to bill %.', v_sale.bill_no;
    end if;

    select coalesce(sum(sri.qty_base_units), 0)::integer
    into v_returned_so_far
    from public.sales_return_items sri
    where sri.sale_item_id = v_si.id and sri.store_id = v_store_id;

    v_returnable := v_si.qty_base_units - v_returned_so_far;
    if v_req.qty_base_units > v_returnable then
      raise exception 'Cannot return % units of batch % (only % returnable units remaining).',
        v_req.qty_base_units, v_si.batch_no, v_returnable;
    end if;

    if v_req.qty_base_units = v_si.qty_base_units then
      v_line_total   := v_si.line_total;
      v_line_taxable := v_si.taxable_amount;
      v_line_gst     := v_si.gst_amount;
    else
      v_line_total   := round(((v_si.line_total * v_req.qty_base_units::numeric) / v_si.qty_base_units::numeric)::numeric, 2);
      v_line_taxable := round((v_line_total / (1.0 + v_si.gst_percent / 100.0))::numeric, 2);
      v_line_gst     := v_line_total - v_line_taxable;
    end if;

    -- Restore returned quantity to batch stock
    update public.batches
    set qty_available = qty_available + v_req.qty_base_units,
        updated_at    = now()
    where id = v_si.batch_id and store_id = v_store_id;

    insert into public.sales_return_items (
      store_id, sales_return_id, sale_item_id, product_id, batch_id, batch_no,
      qty_base_units, taxable_amount, gst_percent, gst_amount, line_total
    ) values (
      v_store_id, v_return_id, v_si.id, v_si.product_id, v_si.batch_id, v_si.batch_no,
      v_req.qty_base_units, v_line_taxable, v_si.gst_percent, v_line_gst, v_line_total
    );

    v_taxable_tot := v_taxable_tot + v_line_taxable;
    v_gst_tot     := v_gst_tot + v_line_gst;
  end loop;

  v_grand_total := v_taxable_tot + v_gst_tot;
  v_refunded    := case when v_mode = 'Ledger Credit' then 0.00 else v_grand_total end;

  update public.sales_returns
  set taxable_amount  = v_taxable_tot,
      gst_amount      = v_gst_tot,
      total_amount    = v_grand_total,
      refunded_amount = v_refunded
  where id = v_return_id and store_id = v_store_id;

  -- Record negative payment refund row on the sale
  if v_refunded > 0 then
    insert into public.sale_payments (
      store_id, sale_id, payment_mode, amount, reference_no, notes, created_by
    ) values (
      v_store_id, p_sale_id, v_mode, -v_refunded, v_return_no,
      'Refund on Sales Return ' || v_return_no, v_user_id
    );
  end if;

  -- Post credit note (+ refund debit if paid back) to customer ledger
  if v_sale.customer_id is not null and v_grand_total > 0 then
    insert into public.party_ledger_entries (
      store_id, party_type, customer_id, entry_date, entry_type,
      amount, reference_type, reference_no, payment_mode, notes, created_by
    ) values (
      v_store_id, 'customer', v_sale.customer_id, v_today, 'credit',
      v_grand_total, 'return', v_return_no, v_mode,
      'Sales Return ' || v_return_no || ' (Bill ' || v_sale.bill_no || ')',
      v_user_id
    );

    if v_refunded > 0 then
      insert into public.party_ledger_entries (
        store_id, party_type, customer_id, entry_date, entry_type,
        amount, reference_type, reference_no, payment_mode, notes, created_by
      ) values (
        v_store_id, 'customer', v_sale.customer_id, v_today, 'debit',
        v_refunded, 'adjustment', v_return_no, v_mode,
        'Refund paid on Sales Return ' || v_return_no,
        v_user_id
      );
    end if;
  end if;

  return jsonb_build_object(
    'sales_return_id', v_return_id,
    'return_no', v_return_no,
    'total_amount', v_grand_total,
    'refunded_amount', v_refunded
  );
end;
$$;

revoke all on function public.create_sales_return(uuid, text, text, jsonb) from public, anon;
grant execute on function public.create_sales_return(uuid, text, text, jsonb) to authenticated;

-- ============================================================================
-- 5. Atomic RPC: create_purchase_return
-- ============================================================================
create or replace function public.create_purchase_return(
  p_purchase_id uuid,
  p_return_date date default null,
  p_settlement_mode text default 'Ledger Debit',
  p_reason text default '',
  p_items jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_store_id      uuid := private.current_active_store_id();
  v_role          text := private.current_user_role();
  v_user_id       uuid := auth.uid();
  v_return_date   date := coalesce(p_return_date, (now() at time zone 'Asia/Kolkata')::date);
  v_mode          text := coalesce(nullif(trim(coalesce(p_settlement_mode, '')), ''), 'Ledger Debit');
  v_reason        text := trim(coalesce(p_reason, ''));
  v_pur           record;
  v_seq           bigint;
  v_return_no     text;
  v_return_id     uuid;
  v_req           record;
  v_pi            record;
  v_returned_so_far integer;
  v_returnable    integer;
  v_batch_avail   integer;
  v_line_total    numeric(12,2);
  v_line_taxable  numeric(12,2);
  v_line_gst      numeric(12,2);
  v_taxable_tot   numeric(12,2) := 0;
  v_gst_tot       numeric(12,2) := 0;
  v_grand_total   numeric(12,2) := 0;
begin
  if v_store_id is null or v_role not in ('owner', 'pharmacist') then
    raise exception 'Unauthorized: only active store owners and pharmacists can record purchase returns.';
  end if;

  if v_mode not in ('Ledger Debit', 'Cash', 'UPI', 'Bank Transfer') then
    raise exception 'Invalid settlement mode: %.', v_mode;
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Select at least one purchased item to return.';
  end if;

  select * into v_pur
  from public.purchases p
  where p.id = p_purchase_id and p.store_id = v_store_id
  for update;

  if v_pur.id is null then
    raise exception 'Purchase invoice not found for this store.';
  end if;

  insert into public.store_return_counters (store_id, sales_seq, purchase_seq)
  values (v_store_id, 0, 1)
  on conflict (store_id)
  do update set
    purchase_seq = public.store_return_counters.purchase_seq + 1,
    updated_at   = now()
  returning purchase_seq into v_seq;

  v_return_no := 'PR' || lpad(v_seq::text, 6, '0');

  insert into public.purchase_returns (
    store_id, return_no, return_date, purchase_id, supplier_id, settlement_mode, reason, created_by
  ) values (
    v_store_id, v_return_no, v_return_date, p_purchase_id, v_pur.supplier_id, v_mode, v_reason, v_user_id
  )
  returning id into v_return_id;

  for v_req in
    select
      (elem->>'purchase_item_id')::uuid as purchase_item_id,
      sum(coalesce((elem->>'qty_base_units')::integer, 0))::integer as qty_base_units,
      min(coalesce((elem->>'qty_base_units')::integer, 0))::integer as min_qty
    from jsonb_array_elements(p_items) as t(elem)
    group by (elem->>'purchase_item_id')::uuid
    order by (elem->>'purchase_item_id')::uuid asc
  loop
    if v_req.min_qty <= 0 or v_req.qty_base_units <= 0 then
      raise exception 'Return quantity must be greater than zero.';
    end if;

    select * into v_pi
    from public.purchase_items pi
    where pi.id = v_req.purchase_item_id
      and pi.purchase_id = p_purchase_id
      and pi.store_id = v_store_id
    for update;

    if v_pi.id is null then
      raise exception 'Selected purchase item does not belong to invoice %.', v_pur.invoice_no;
    end if;

    select coalesce(sum(pri.qty_base_units), 0)::integer
    into v_returned_so_far
    from public.purchase_return_items pri
    where pri.purchase_item_id = v_pi.id and pri.store_id = v_store_id;

    v_returnable := v_pi.total_base_units - v_returned_so_far;
    if v_req.qty_base_units > v_returnable then
      raise exception 'Cannot return % units of batch % (only % units remaining from invoice).',
        v_req.qty_base_units, v_pi.batch_no, v_returnable;
    end if;

    select b.qty_available into v_batch_avail
    from public.batches b
    where b.id = v_pi.batch_id and b.store_id = v_store_id
    for update;

    if v_batch_avail is null or v_batch_avail < v_req.qty_base_units then
      raise exception 'Insufficient batch stock for % to return % units (available: %).',
        v_pi.batch_no, v_req.qty_base_units, coalesce(v_batch_avail, 0);
    end if;

    -- Deduct returned units from batch stock
    update public.batches
    set qty_available = qty_available - v_req.qty_base_units,
        updated_at    = now()
    where id = v_pi.batch_id and store_id = v_store_id;

    if v_req.qty_base_units = v_pi.total_base_units then
      v_line_total   := v_pi.line_total;
      v_line_taxable := v_pi.taxable_amount;
      v_line_gst     := v_pi.gst_amount;
    else
      v_line_taxable := round(((v_pi.taxable_amount * v_req.qty_base_units::numeric) / v_pi.total_base_units::numeric)::numeric, 2);
      v_line_gst     := round(((v_pi.gst_amount * v_req.qty_base_units::numeric) / v_pi.total_base_units::numeric)::numeric, 2);
      v_line_total   := v_line_taxable + v_line_gst;
    end if;

    insert into public.purchase_return_items (
      store_id, purchase_return_id, purchase_item_id, product_id, batch_id, batch_no,
      qty_base_units, taxable_amount, gst_percent, gst_amount, line_total
    ) values (
      v_store_id, v_return_id, v_pi.id, v_pi.product_id, v_pi.batch_id, v_pi.batch_no,
      v_req.qty_base_units, v_line_taxable, v_pi.gst_percent, v_line_gst, v_line_total
    );

    v_taxable_tot := v_taxable_tot + v_line_taxable;
    v_gst_tot     := v_gst_tot + v_line_gst;
  end loop;

  v_grand_total := v_taxable_tot + v_gst_tot;

  update public.purchase_returns
  set taxable_amount = v_taxable_tot,
      gst_amount     = v_gst_tot,
      total_amount   = v_grand_total
  where id = v_return_id and store_id = v_store_id;

  -- Post supplier debit note (reduces payable balance)
  if v_grand_total > 0 then
    insert into public.party_ledger_entries (
      store_id, party_type, supplier_id, entry_date, entry_type,
      amount, reference_type, reference_no, payment_mode, notes, created_by
    ) values (
      v_store_id, 'supplier', v_pur.supplier_id, v_return_date, 'debit',
      v_grand_total, 'return', v_return_no, v_mode,
      'Purchase Return ' || v_return_no || ' (Inv ' || v_pur.invoice_no || ')',
      v_user_id
    );

    -- If supplier refunded immediately via Cash/UPI/Bank, post receipt credit entry
    if v_mode <> 'Ledger Debit' then
      insert into public.party_ledger_entries (
        store_id, party_type, supplier_id, entry_date, entry_type,
        amount, reference_type, reference_no, payment_mode, notes, created_by
      ) values (
        v_store_id, 'supplier', v_pur.supplier_id, v_return_date, 'credit',
        v_grand_total, 'receipt', v_return_no, v_mode,
        'Refund received on Purchase Return ' || v_return_no,
        v_user_id
      );
    end if;
  end if;

  return jsonb_build_object(
    'purchase_return_id', v_return_id,
    'return_no', v_return_no,
    'total_amount', v_grand_total,
    'settlement_mode', v_mode
  );
end;
$$;

revoke all on function public.create_purchase_return(uuid, date, text, text, jsonb) from public, anon;
grant execute on function public.create_purchase_return(uuid, date, text, text, jsonb) to authenticated;
