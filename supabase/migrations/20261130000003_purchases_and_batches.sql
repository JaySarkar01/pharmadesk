-- Purchase Entry, Batches (tablet-level inventory), and atomic Purchase/Payment RPCs.
-- Guarantees:
--   - All tables scoped by store_id with RLS.
--   - Batches track stock in base units (qty + free_qty) * product.pack_size.
--   - create_purchase() runs in one atomic transaction (purchase header + items + batch upsert + supplier ledger).
--   - record_supplier_payment() atomically updates supplier ledger and optional purchase payment_status.

-- ============================================================================
-- 1. Batches (per-batch stock in base units / tablets)
-- ============================================================================
create table if not exists public.batches (
  id             uuid primary key default gen_random_uuid(),
  store_id       uuid not null references public.stores(id) on delete cascade,
  product_id     uuid not null references public.products(id) on delete restrict,
  batch_no       text not null,
  expiry_date    date not null,
  mrp            numeric(12,2) not null check (mrp >= 0),
  purchase_rate  numeric(12,2) not null check (purchase_rate >= 0),
  qty_available  integer not null default 0 check (qty_available >= 0),
  is_active      boolean not null default true,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint batches_store_product_batch_uniq unique (store_id, product_id, batch_no)
);

-- FEFO partial composite index for fast expiry-ordered batch selection during billing
create index if not exists batches_fefo_idx
  on public.batches (store_id, product_id, expiry_date asc)
  where qty_available > 0 and is_active = true;

create index if not exists batches_store_expiry_idx
  on public.batches (store_id, expiry_date asc);

create trigger batches_set_updated_at
  before update on public.batches
  for each row
  execute function public.set_updated_at();

alter table public.batches enable row level security;

create policy "batches_select_own_store"
  on public.batches
  for select
  to authenticated
  using (store_id = (select private.current_active_store_id()));

create policy "batches_insert_own_store"
  on public.batches
  for insert
  to authenticated
  with check (
    store_id = (select private.current_active_store_id())
    and (select private.current_user_role()) in ('owner', 'pharmacist')
  );

create policy "batches_update_own_store"
  on public.batches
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

create policy "batches_delete_owner_only"
  on public.batches
  for delete
  to authenticated
  using (
    store_id = (select private.current_active_store_id())
    and (select private.current_user_role()) = 'owner'
  );

-- ============================================================================
-- 2. Purchases (supplier purchase invoice header)
-- ============================================================================
create table if not exists public.purchases (
  id              uuid primary key default gen_random_uuid(),
  store_id        uuid not null references public.stores(id) on delete cascade,
  supplier_id     uuid not null references public.suppliers(id) on delete restrict,
  invoice_no      text not null,
  invoice_date    date not null,
  subtotal        numeric(12,2) not null default 0.00,
  discount_amount numeric(12,2) not null default 0.00,
  taxable_amount  numeric(12,2) not null default 0.00,
  gst_amount      numeric(12,2) not null default 0.00,
  round_off       numeric(12,2) not null default 0.00,
  total_amount    numeric(12,2) not null default 0.00 check (total_amount >= 0),
  paid_amount     numeric(12,2) not null default 0.00 check (paid_amount >= 0),
  payment_status  text not null default 'unpaid'
    check (payment_status in ('unpaid', 'partial', 'paid')),
  notes           text not null default '',
  created_by      uuid references auth.users(id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint purchases_store_supplier_invoice_uniq unique (store_id, supplier_id, invoice_no)
);

create index if not exists purchases_store_date_idx
  on public.purchases (store_id, invoice_date desc, created_at desc);

create index if not exists purchases_store_supplier_idx
  on public.purchases (store_id, supplier_id, invoice_date desc);

create trigger purchases_set_updated_at
  before update on public.purchases
  for each row
  execute function public.set_updated_at();

alter table public.purchases enable row level security;

create policy "purchases_select_own_store"
  on public.purchases
  for select
  to authenticated
  using (
    store_id = (select private.current_active_store_id())
    and (select private.current_user_role()) in ('owner', 'pharmacist')
  );

create policy "purchases_insert_own_store"
  on public.purchases
  for insert
  to authenticated
  with check (
    store_id = (select private.current_active_store_id())
    and (select private.current_user_role()) in ('owner', 'pharmacist')
  );

create policy "purchases_update_own_store"
  on public.purchases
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

create policy "purchases_delete_owner_only"
  on public.purchases
  for delete
  to authenticated
  using (
    store_id = (select private.current_active_store_id())
    and (select private.current_user_role()) = 'owner'
  );

-- ============================================================================
-- 3. Purchase Items (invoice line items)
-- ============================================================================
create table if not exists public.purchase_items (
  id               uuid primary key default gen_random_uuid(),
  store_id         uuid not null references public.stores(id) on delete cascade,
  purchase_id      uuid not null references public.purchases(id) on delete cascade,
  product_id       uuid not null references public.products(id) on delete restrict,
  batch_id         uuid not null references public.batches(id) on delete restrict,
  batch_no         text not null,
  expiry_date      date not null,
  pack_size        integer not null check (pack_size > 0),
  qty              integer not null check (qty >= 0),
  free_qty         integer not null default 0 check (free_qty >= 0),
  total_base_units integer not null check (total_base_units > 0),
  mrp              numeric(12,2) not null check (mrp >= 0),
  purchase_rate    numeric(12,2) not null check (purchase_rate >= 0),
  discount_percent numeric(5,2) not null default 0.00
    check (discount_percent >= 0 and discount_percent <= 100),
  discount_amount  numeric(12,2) not null default 0.00,
  gst_percent      numeric(5,2) not null default 12.00
    check (gst_percent >= 0 and gst_percent <= 100),
  taxable_amount   numeric(12,2) not null default 0.00,
  gst_amount       numeric(12,2) not null default 0.00,
  line_total       numeric(12,2) not null default 0.00,
  created_at       timestamptz not null default now(),
  constraint purchase_items_qty_nonzero_chk check (qty + free_qty > 0)
);

create index if not exists purchase_items_purchase_idx
  on public.purchase_items (store_id, purchase_id);

create index if not exists purchase_items_product_idx
  on public.purchase_items (store_id, product_id);

alter table public.purchase_items enable row level security;

create policy "purchase_items_select_own_store"
  on public.purchase_items
  for select
  to authenticated
  using (
    store_id = (select private.current_active_store_id())
    and (select private.current_user_role()) in ('owner', 'pharmacist')
  );

create policy "purchase_items_insert_own_store"
  on public.purchase_items
  for insert
  to authenticated
  with check (
    store_id = (select private.current_active_store_id())
    and (select private.current_user_role()) in ('owner', 'pharmacist')
  );

create policy "purchase_items_delete_owner_only"
  on public.purchase_items
  for delete
  to authenticated
  using (
    store_id = (select private.current_active_store_id())
    and (select private.current_user_role()) = 'owner'
  );

-- ============================================================================
-- 4. Atomic Purchase Entry RPC
--    Creates purchase header + line items, upserts batches (adding base units),
--    and posts supplier ledger credit (+ optional debit if paid_amount > 0).
-- ============================================================================
create or replace function public.create_purchase(
  p_supplier_id uuid,
  p_invoice_no text,
  p_invoice_date date,
  p_notes text default '',
  p_paid_amount numeric default 0,
  p_payment_mode text default 'Cash',
  p_items jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_store_id       uuid := private.current_active_store_id();
  v_role           text := private.current_user_role();
  v_user_id        uuid := auth.uid();
  v_invoice_no     text := trim(coalesce(p_invoice_no, ''));
  v_notes          text := trim(coalesce(p_notes, ''));
  v_payment_mode   text := coalesce(nullif(trim(coalesce(p_payment_mode, '')), ''), 'Cash');
  v_paid           numeric(12,2) := round(coalesce(p_paid_amount, 0)::numeric, 2);
  v_purchase_id    uuid;
  v_item           jsonb;
  v_product_id     uuid;
  v_pack_size      integer;
  v_batch_no       text;
  v_expiry_date    date;
  v_qty            integer;
  v_free_qty       integer;
  v_total_units    integer;
  v_mrp            numeric(12,2);
  v_rate           numeric(12,2);
  v_disc_pct       numeric(5,2);
  v_gst_pct        numeric(5,2);
  v_line_gross     numeric(12,2);
  v_line_disc      numeric(12,2);
  v_line_taxable   numeric(12,2);
  v_line_gst       numeric(12,2);
  v_line_total     numeric(12,2);
  v_batch_id       uuid;
  v_subtotal       numeric(12,2) := 0;
  v_discount_tot   numeric(12,2) := 0;
  v_taxable_tot    numeric(12,2) := 0;
  v_gst_tot        numeric(12,2) := 0;
  v_grand_total    numeric(12,2) := 0;
  v_payment_status text;
begin
  if v_store_id is null or v_role not in ('owner', 'pharmacist') then
    raise exception 'Unauthorized: only active store owners and pharmacists can record purchases.';
  end if;

  if v_invoice_no = '' then
    raise exception 'Supplier invoice number is required.';
  end if;

  if p_invoice_date is null then
    raise exception 'Supplier invoice date is required.';
  end if;

  if v_paid < 0 then
    raise exception 'Paid amount cannot be negative.';
  end if;

  if not exists (
    select 1 from public.suppliers s
    where s.id = p_supplier_id and s.store_id = v_store_id
  ) then
    raise exception 'Supplier not found for this store.';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'At least one purchase line item is required.';
  end if;

  insert into public.purchases (
    store_id, supplier_id, invoice_no, invoice_date, notes, created_by
  ) values (
    v_store_id, p_supplier_id, v_invoice_no, p_invoice_date, v_notes, v_user_id
  )
  returning id into v_purchase_id;

  -- Lock/upsert batches in deterministic (product_id, batch_no) order to avoid deadlocks
  for v_item in
    select value
    from jsonb_array_elements(p_items) as t(value)
    order by (value->>'product_id')::uuid, upper(trim(coalesce(value->>'batch_no', '')))
  loop
    v_product_id  := (v_item->>'product_id')::uuid;
    v_batch_no    := upper(trim(coalesce(v_item->>'batch_no', '')));
    v_expiry_date := (v_item->>'expiry_date')::date;
    v_qty         := coalesce((v_item->>'qty')::integer, 0);
    v_free_qty    := coalesce((v_item->>'free_qty')::integer, 0);
    v_mrp         := round(coalesce((v_item->>'mrp')::numeric, 0)::numeric, 2);
    v_rate        := round(coalesce((v_item->>'purchase_rate')::numeric, 0)::numeric, 2);
    v_disc_pct    := round(coalesce((v_item->>'discount_percent')::numeric, 0)::numeric, 2);
    v_gst_pct     := round(coalesce((v_item->>'gst_percent')::numeric, 12)::numeric, 2);

    if v_batch_no = '' then
      raise exception 'Batch number is required for every line item.';
    end if;
    if v_expiry_date is null then
      raise exception 'Expiry date is required for batch %.', v_batch_no;
    end if;
    if v_qty < 0 or v_free_qty < 0 or (v_qty + v_free_qty) <= 0 then
      raise exception 'Quantity + Free Qty must be greater than zero for batch %.', v_batch_no;
    end if;
    if v_mrp < 0 or v_rate < 0 then
      raise exception 'MRP and purchase rate cannot be negative for batch %.', v_batch_no;
    end if;
    if v_disc_pct < 0 or v_disc_pct > 100 or v_gst_pct < 0 or v_gst_pct > 100 then
      raise exception 'Discount and GST percentages must be between 0 and 100 for batch %.', v_batch_no;
    end if;

    select p.pack_size into v_pack_size
    from public.products p
    where p.id = v_product_id and p.store_id = v_store_id;

    if v_pack_size is null then
      raise exception 'Selected product does not exist in this store.';
    end if;

    v_total_units  := (v_qty + v_free_qty) * v_pack_size;
    v_line_gross   := round((v_qty * v_rate)::numeric, 2);
    v_line_disc    := round((v_line_gross * v_disc_pct / 100.0)::numeric, 2);
    v_line_taxable := v_line_gross - v_line_disc;
    v_line_gst     := round((v_line_taxable * v_gst_pct / 100.0)::numeric, 2);
    v_line_total   := v_line_taxable + v_line_gst;

    insert into public.batches (
      store_id, product_id, batch_no, expiry_date, mrp, purchase_rate, qty_available, is_active
    ) values (
      v_store_id, v_product_id, v_batch_no, v_expiry_date, v_mrp, v_rate, v_total_units, true
    )
    on conflict (store_id, product_id, batch_no)
    do update set
      expiry_date   = excluded.expiry_date,
      mrp           = excluded.mrp,
      purchase_rate = excluded.purchase_rate,
      qty_available = public.batches.qty_available + excluded.qty_available,
      is_active     = true,
      updated_at    = now()
    returning id into v_batch_id;

    insert into public.purchase_items (
      store_id, purchase_id, product_id, batch_id, batch_no, expiry_date,
      pack_size, qty, free_qty, total_base_units,
      mrp, purchase_rate, discount_percent, discount_amount,
      gst_percent, taxable_amount, gst_amount, line_total
    ) values (
      v_store_id, v_purchase_id, v_product_id, v_batch_id, v_batch_no, v_expiry_date,
      v_pack_size, v_qty, v_free_qty, v_total_units,
      v_mrp, v_rate, v_disc_pct, v_line_disc,
      v_gst_pct, v_line_taxable, v_line_gst, v_line_total
    );

    v_subtotal     := v_subtotal + v_line_gross;
    v_discount_tot := v_discount_tot + v_line_disc;
    v_taxable_tot  := v_taxable_tot + v_line_taxable;
    v_gst_tot      := v_gst_tot + v_line_gst;
  end loop;

  v_grand_total := v_taxable_tot + v_gst_tot;

  if v_paid > v_grand_total then
    raise exception 'Paid amount cannot exceed purchase total (%).', v_grand_total;
  end if;

  if v_grand_total = 0 or v_paid >= v_grand_total then
    v_payment_status := 'paid';
  elsif v_paid > 0 then
    v_payment_status := 'partial';
  else
    v_payment_status := 'unpaid';
  end if;

  update public.purchases
  set
    subtotal        = v_subtotal,
    discount_amount = v_discount_tot,
    taxable_amount  = v_taxable_tot,
    gst_amount      = v_gst_tot,
    round_off       = 0.00,
    total_amount    = v_grand_total,
    paid_amount     = v_paid,
    payment_status  = v_payment_status
  where id = v_purchase_id and store_id = v_store_id;

  -- Post credit entry to supplier ledger for the purchase bill
  if v_grand_total > 0 then
    insert into public.party_ledger_entries (
      store_id, party_type, supplier_id, entry_date, entry_type,
      amount, reference_type, reference_no, notes, created_by
    ) values (
      v_store_id, 'supplier', p_supplier_id, p_invoice_date, 'credit',
      v_grand_total, 'purchase', v_invoice_no,
      coalesce(nullif(v_notes, ''), 'Purchase Invoice ' || v_invoice_no),
      v_user_id
    );
  end if;

  -- If an immediate payment was made with the bill, post debit entry too
  if v_paid > 0 then
    insert into public.party_ledger_entries (
      store_id, party_type, supplier_id, entry_date, entry_type,
      amount, reference_type, reference_no, payment_mode, notes, created_by
    ) values (
      v_store_id, 'supplier', p_supplier_id, p_invoice_date, 'debit',
      v_paid, 'payment', v_invoice_no, v_payment_mode,
      'Payment with Purchase Invoice ' || v_invoice_no,
      v_user_id
    );
  end if;

  return jsonb_build_object(
    'purchase_id', v_purchase_id,
    'total_amount', v_grand_total,
    'payment_status', v_payment_status
  );
end;
$$;

revoke all on function public.create_purchase(uuid, text, date, text, numeric, text, jsonb) from public, anon;
grant execute on function public.create_purchase(uuid, text, date, text, numeric, text, jsonb) to authenticated;

-- ============================================================================
-- 5. Atomic Supplier Payment RPC
--    Records a supplier debit entry in party_ledger_entries and optionally
--    applies the payment toward a specific purchase invoice.
-- ============================================================================
create or replace function public.record_supplier_payment(
  p_supplier_id uuid,
  p_payment_date date,
  p_amount numeric,
  p_payment_mode text default 'Cash',
  p_reference_no text default '',
  p_notes text default '',
  p_purchase_id uuid default null
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_store_id     uuid := private.current_active_store_id();
  v_role         text := private.current_user_role();
  v_user_id      uuid := auth.uid();
  v_amount       numeric(12,2) := round(coalesce(p_amount, 0)::numeric, 2);
  v_mode         text := coalesce(nullif(trim(coalesce(p_payment_mode, '')), ''), 'Cash');
  v_ref          text := trim(coalesce(p_reference_no, ''));
  v_notes        text := trim(coalesce(p_notes, ''));
  v_pur_total    numeric(12,2);
  v_pur_paid     numeric(12,2);
  v_pur_inv      text;
  v_new_paid     numeric(12,2);
  v_new_status   text;
  v_entry_id     uuid;
begin
  if v_store_id is null or v_role not in ('owner', 'pharmacist') then
    raise exception 'Unauthorized: only active store owners and pharmacists can record supplier payments.';
  end if;

  if p_payment_date is null then
    raise exception 'Payment date is required.';
  end if;

  if v_amount <= 0 then
    raise exception 'Payment amount must be greater than zero.';
  end if;

  if not exists (
    select 1 from public.suppliers s
    where s.id = p_supplier_id and s.store_id = v_store_id
  ) then
    raise exception 'Supplier not found for this store.';
  end if;

  if p_purchase_id is not null then
    select p.total_amount, p.paid_amount, p.invoice_no
    into v_pur_total, v_pur_paid, v_pur_inv
    from public.purchases p
    where p.id = p_purchase_id
      and p.store_id = v_store_id
      and p.supplier_id = p_supplier_id
    for update;

    if v_pur_inv is null then
      raise exception 'Purchase invoice not found for this supplier.';
    end if;

    v_new_paid := v_pur_paid + v_amount;
    if v_new_paid > v_pur_total then
      raise exception 'Payment (%) exceeds remaining invoice balance (%).', v_amount, (v_pur_total - v_pur_paid);
    end if;

    v_new_status := case when v_new_paid >= v_pur_total then 'paid' else 'partial' end;

    update public.purchases
    set paid_amount = v_new_paid,
        payment_status = v_new_status
    where id = p_purchase_id and store_id = v_store_id;

    if v_ref = '' then
      v_ref := v_pur_inv;
    end if;
    if v_notes = '' then
      v_notes := 'Payment against Invoice ' || v_pur_inv;
    end if;
  end if;

  insert into public.party_ledger_entries (
    store_id, party_type, supplier_id, entry_date, entry_type,
    amount, reference_type, reference_no, payment_mode, notes, created_by
  ) values (
    v_store_id, 'supplier', p_supplier_id, p_payment_date, 'debit',
    v_amount, 'payment', v_ref, v_mode,
    coalesce(nullif(v_notes, ''), 'Supplier payment'),
    v_user_id
  )
  returning id into v_entry_id;

  return jsonb_build_object(
    'ledger_entry_id', v_entry_id,
    'purchase_id', p_purchase_id,
    'payment_status', v_new_status
  );
end;
$$;

revoke all on function public.record_supplier_payment(uuid, date, numeric, text, text, text, uuid) from public, anon;
grant execute on function public.record_supplier_payment(uuid, date, numeric, text, text, text, uuid) to authenticated;
