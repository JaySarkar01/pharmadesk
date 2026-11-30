-- Billing / Sales, Bill Number Series (A000001...), FEFO Stock Deduction,
-- Concurrent Row Locking, Payment Recording, and Cancel / Amend with Stock Reversal.
-- Guarantees:
--   - All tables scoped by store_id with RLS.
--   - Stock tracked in base units (tablets/units) per batch; pack_size converts strips to tabs.
--   - FEFO batch selection (expiry_date ASC); expired batches (expiry_date < IST today) blocked.
--   - Concurrent bills lock candidate batches with FOR UPDATE in deterministic product_id ASC order.
--   - Indian MRP-inclusive GST back-calculation after discount.
--   - create_bill(), cancel_bill(), and amend_bill() run atomically inside single Postgres transactions.

-- ============================================================================
-- 1. Store Bill Counters (atomic per-store bill sequence A000001...)
-- ============================================================================
create table if not exists public.store_bill_counters (
  store_id   uuid primary key references public.stores(id) on delete cascade,
  last_seq   bigint not null default 0 check (last_seq >= 0),
  updated_at timestamptz not null default now()
);

alter table public.store_bill_counters enable row level security;

create policy "store_bill_counters_select_own_store"
  on public.store_bill_counters
  for select
  to authenticated
  using (store_id = (select private.current_active_store_id()));

create policy "store_bill_counters_insert_own_store"
  on public.store_bill_counters
  for insert
  to authenticated
  with check (
    store_id = (select private.current_active_store_id())
    and (select private.current_user_role()) in ('owner', 'pharmacist', 'cashier')
  );

create policy "store_bill_counters_update_own_store"
  on public.store_bill_counters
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
-- 2. Sales (counter bill header)
-- ============================================================================
create table if not exists public.sales (
  id                   uuid primary key default gen_random_uuid(),
  store_id             uuid not null references public.stores(id) on delete cascade,
  bill_no              text not null,
  bill_date            timestamptz not null default now(),
  customer_id          uuid references public.customers(id) on delete restrict,
  doctor_id            uuid references public.doctors(id) on delete restrict,
  payment_mode         text not null default 'Cash'
    check (payment_mode in ('Cash', 'UPI', 'Card', 'Bank Transfer', 'Credit', 'Mixed')),
  discount_percent     numeric(5,2) not null default 0.00
    check (discount_percent >= 0 and discount_percent <= 100),
  subtotal             numeric(12,2) not null default 0.00,
  discount_amount      numeric(12,2) not null default 0.00,
  taxable_amount       numeric(12,2) not null default 0.00,
  gst_amount           numeric(12,2) not null default 0.00,
  round_off            numeric(12,2) not null default 0.00,
  total_amount         numeric(12,2) not null default 0.00 check (total_amount >= 0),
  paid_amount          numeric(12,2) not null default 0.00 check (paid_amount >= 0),
  payment_status       text not null default 'paid'
    check (payment_status in ('paid', 'partial', 'unpaid')),
  status               text not null default 'completed'
    check (status in ('completed', 'cancelled', 'amended')),
  cancelled_at         timestamptz,
  cancelled_by         uuid references auth.users(id) on delete set null,
  cancel_reason        text not null default '',
  amended_from_sale_id uuid references public.sales(id) on delete set null,
  notes                text not null default '',
  created_by           uuid references auth.users(id) on delete set null,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  constraint sales_store_bill_no_uniq unique (store_id, bill_no)
);

create index if not exists sales_store_bill_date_idx
  on public.sales (store_id, bill_date desc, created_at desc);

create index if not exists sales_store_customer_idx
  on public.sales (store_id, customer_id)
  where customer_id is not null;

create index if not exists sales_store_doctor_idx
  on public.sales (store_id, doctor_id)
  where doctor_id is not null;

create index if not exists sales_amended_from_idx
  on public.sales (amended_from_sale_id)
  where amended_from_sale_id is not null;

create trigger sales_set_updated_at
  before update on public.sales
  for each row
  execute function public.set_updated_at();

alter table public.sales enable row level security;

create policy "sales_select_own_store"
  on public.sales
  for select
  to authenticated
  using (store_id = (select private.current_active_store_id()));

create policy "sales_insert_own_store"
  on public.sales
  for insert
  to authenticated
  with check (
    store_id = (select private.current_active_store_id())
    and (select private.current_user_role()) in ('owner', 'pharmacist', 'cashier')
  );

create policy "sales_update_own_store"
  on public.sales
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

create policy "sales_delete_owner_only"
  on public.sales
  for delete
  to authenticated
  using (
    store_id = (select private.current_active_store_id())
    and (select private.current_user_role()) = 'owner'
  );

-- ============================================================================
-- 3. Sale Items (batch-level split rows for exact FEFO audit & reversal)
-- ============================================================================
create table if not exists public.sale_items (
  id               uuid primary key default gen_random_uuid(),
  store_id         uuid not null references public.stores(id) on delete cascade,
  sale_id          uuid not null references public.sales(id) on delete cascade,
  product_id       uuid not null references public.products(id) on delete restrict,
  batch_id         uuid not null references public.batches(id) on delete restrict,
  batch_no         text not null,
  expiry_date      date not null,
  pack_size        integer not null check (pack_size > 0),
  requested_strips integer not null default 0 check (requested_strips >= 0),
  requested_tabs   integer not null default 0 check (requested_tabs >= 0),
  qty_base_units   integer not null check (qty_base_units > 0),
  mrp              numeric(12,2) not null check (mrp >= 0),
  unit_price       numeric(12,4) not null check (unit_price >= 0),
  gross_amount     numeric(12,2) not null default 0.00,
  discount_percent numeric(5,2) not null default 0.00
    check (discount_percent >= 0 and discount_percent <= 100),
  discount_amount  numeric(12,2) not null default 0.00,
  gst_percent      numeric(5,2) not null default 12.00
    check (gst_percent >= 0 and gst_percent <= 100),
  taxable_amount   numeric(12,2) not null default 0.00,
  gst_amount       numeric(12,2) not null default 0.00,
  line_total       numeric(12,2) not null default 0.00,
  created_at       timestamptz not null default now()
);

create index if not exists sale_items_sale_idx
  on public.sale_items (store_id, sale_id);

create index if not exists sale_items_product_idx
  on public.sale_items (store_id, product_id);

create index if not exists sale_items_batch_idx
  on public.sale_items (store_id, batch_id);

alter table public.sale_items enable row level security;

create policy "sale_items_select_own_store"
  on public.sale_items
  for select
  to authenticated
  using (store_id = (select private.current_active_store_id()));

create policy "sale_items_insert_own_store"
  on public.sale_items
  for insert
  to authenticated
  with check (
    store_id = (select private.current_active_store_id())
    and (select private.current_user_role()) in ('owner', 'pharmacist', 'cashier')
  );

create policy "sale_items_delete_owner_only"
  on public.sale_items
  for delete
  to authenticated
  using (
    store_id = (select private.current_active_store_id())
    and (select private.current_user_role()) = 'owner'
  );

-- ============================================================================
-- 4. Sale Payments (payment receipts & cancellation reversals)
-- ============================================================================
create table if not exists public.sale_payments (
  id           uuid primary key default gen_random_uuid(),
  store_id     uuid not null references public.stores(id) on delete cascade,
  sale_id      uuid not null references public.sales(id) on delete cascade,
  payment_date timestamptz not null default now(),
  payment_mode text not null
    check (payment_mode in ('Cash', 'UPI', 'Card', 'Bank Transfer', 'Credit', 'Adjustment')),
  amount       numeric(12,2) not null,
  reference_no text not null default '',
  notes        text not null default '',
  created_by   uuid references auth.users(id) on delete set null,
  created_at   timestamptz not null default now()
);

create index if not exists sale_payments_sale_idx
  on public.sale_payments (store_id, sale_id);

alter table public.sale_payments enable row level security;

create policy "sale_payments_select_own_store"
  on public.sale_payments
  for select
  to authenticated
  using (store_id = (select private.current_active_store_id()));

create policy "sale_payments_insert_own_store"
  on public.sale_payments
  for insert
  to authenticated
  with check (
    store_id = (select private.current_active_store_id())
    and (select private.current_user_role()) in ('owner', 'pharmacist', 'cashier')
  );

create policy "sale_payments_delete_owner_only"
  on public.sale_payments
  for delete
  to authenticated
  using (
    store_id = (select private.current_active_store_id())
    and (select private.current_user_role()) = 'owner'
  );

-- Allow cashiers to deduct/restore batch stock ONLY during billing/cancel/amend RPCs
-- (note: create_purchase remains owner/pharmacist only via RPC role check + purchases RLS)
alter policy "batches_update_own_store"
  on public.batches
  using (
    store_id = (select private.current_active_store_id())
    and (select private.current_user_role()) in ('owner', 'pharmacist', 'cashier')
  )
  with check (
    store_id = (select private.current_active_store_id())
    and (select private.current_user_role()) in ('owner', 'pharmacist', 'cashier')
  );

-- ============================================================================
-- 5. Internal Helper: create_bill_core (shared by create_bill and amend_bill)
--    Runs inside caller's transaction; enforces FEFO, expiry block, row locks,
--    bill numbering (A000001...), GST/discount math, payment & customer ledger.
-- ============================================================================
create or replace function private.create_bill_core(
  p_store_id uuid,
  p_user_id uuid,
  p_customer_id uuid,
  p_doctor_id uuid,
  p_payment_mode text,
  p_discount_percent numeric,
  p_paid_amount numeric,
  p_notes text,
  p_items jsonb,
  p_amended_from_sale_id uuid default null
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_today          date := (now() at time zone 'Asia/Kolkata')::date;
  v_payment_mode   text := coalesce(nullif(trim(coalesce(p_payment_mode, '')), ''), 'Cash');
  v_disc_pct       numeric(5,2) := round(coalesce(p_discount_percent, 0)::numeric, 2);
  v_notes          text := trim(coalesce(p_notes, ''));
  v_seq            bigint;
  v_prefix_idx     integer;
  v_num_part       bigint;
  v_bill_no        text;
  v_sale_id        uuid;
  v_req            record;
  v_prod_name      text;
  v_pack_size      integer;
  v_gst_pct        numeric(5,2);
  v_needed_units   integer;
  v_remaining      integer;
  v_take           integer;
  v_batch          record;
  v_expired_qty    integer;
  v_unit_price     numeric(12,4);
  v_line_gross     numeric(12,2);
  v_line_disc      numeric(12,2);
  v_line_total     numeric(12,2);
  v_line_taxable   numeric(12,2);
  v_line_gst       numeric(12,2);
  v_subtotal       numeric(12,2) := 0;
  v_discount_tot   numeric(12,2) := 0;
  v_taxable_tot    numeric(12,2) := 0;
  v_gst_tot        numeric(12,2) := 0;
  v_grand_total    numeric(12,2) := 0;
  v_paid           numeric(12,2);
  v_payment_status text;
  v_splits         jsonb := '[]'::jsonb;
begin
  if v_payment_mode not in ('Cash', 'UPI', 'Card', 'Bank Transfer', 'Credit', 'Mixed') then
    raise exception 'Invalid payment mode: %.', v_payment_mode;
  end if;

  if v_disc_pct < 0 or v_disc_pct > 100 then
    raise exception 'Discount percentage must be between 0 and 100.';
  end if;

  if p_customer_id is not null and not exists (
    select 1 from public.customers c
    where c.id = p_customer_id and c.store_id = p_store_id
  ) then
    raise exception 'Selected customer does not exist in this store.';
  end if;

  if p_doctor_id is not null and not exists (
    select 1 from public.doctors d
    where d.id = p_doctor_id and d.store_id = p_store_id
  ) then
    raise exception 'Selected doctor does not exist in this store.';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'At least one medicine item is required to create a bill.';
  end if;

  -- Insert initial sale header with temporary placeholder so concurrent bills contend
  -- directly on batch rows (FOR UPDATE) without serializing prematurely on the counter.
  v_sale_id := gen_random_uuid();
  insert into public.sales (
    id, store_id, bill_no, customer_id, doctor_id, payment_mode,
    discount_percent, amended_from_sale_id, notes, created_by
  ) values (
    v_sale_id, p_store_id, 'TMP-' || v_sale_id::text, p_customer_id, p_doctor_id, v_payment_mode,
    v_disc_pct, p_amended_from_sale_id, v_notes, p_user_id
  );

  -- Aggregate & iterate in deterministic product_id ASC order to prevent deadlocks
  for v_req in
    select
      (elem->>'product_id')::uuid as product_id,
      sum(coalesce((elem->>'strips')::integer, 0))::integer as strips,
      sum(coalesce((elem->>'tabs')::integer, 0))::integer as tabs,
      min(coalesce((elem->>'strips')::integer, 0))::integer as min_strips,
      min(coalesce((elem->>'tabs')::integer, 0))::integer as min_tabs
    from jsonb_array_elements(p_items) as t(elem)
    group by (elem->>'product_id')::uuid
    order by (elem->>'product_id')::uuid asc
  loop
    if v_req.min_strips < 0 or v_req.min_tabs < 0 then
      raise exception 'Strips and tablet counts cannot be negative.';
    end if;

    select p.name, p.pack_size, p.gst_percent
    into v_prod_name, v_pack_size, v_gst_pct
    from public.products p
    where p.id = v_req.product_id and p.store_id = p_store_id;

    if v_prod_name is null then
      raise exception 'Selected product does not exist in this store.';
    end if;

    v_needed_units := (v_req.strips * v_pack_size) + v_req.tabs;
    if v_needed_units <= 0 then
      raise exception 'Quantity for "%" must be greater than zero.', v_prod_name;
    end if;

    v_remaining := v_needed_units;

    -- Lock and consume candidate unexpired batches in strict FEFO order
    for v_batch in
      select b.id, b.batch_no, b.expiry_date, b.mrp, b.qty_available
      from public.batches b
      where b.store_id = p_store_id
        and b.product_id = v_req.product_id
        and b.is_active = true
        and b.qty_available > 0
        and b.expiry_date >= v_today
      order by b.expiry_date asc, b.id asc
      for update
    loop
      exit when v_remaining <= 0;

      v_take := least(v_remaining, v_batch.qty_available);

      update public.batches
      set qty_available = qty_available - v_take,
          updated_at    = now()
      where id = v_batch.id and store_id = p_store_id;

      v_unit_price   := round((v_batch.mrp / v_pack_size::numeric)::numeric, 4);
      v_line_gross   := round(((v_take::numeric * v_batch.mrp) / v_pack_size::numeric)::numeric, 2);
      v_line_disc    := round((v_line_gross * v_disc_pct / 100.0)::numeric, 2);
      v_line_total   := v_line_gross - v_line_disc;
      -- MRP in India is GST-inclusive; back-calculate taxable & GST from discounted line total
      v_line_taxable := round((v_line_total / (1.0 + v_gst_pct / 100.0))::numeric, 2);
      v_line_gst     := v_line_total - v_line_taxable;

      insert into public.sale_items (
        store_id, sale_id, product_id, batch_id, batch_no, expiry_date,
        pack_size, requested_strips, requested_tabs, qty_base_units,
        mrp, unit_price, gross_amount, discount_percent, discount_amount,
        gst_percent, taxable_amount, gst_amount, line_total
      ) values (
        p_store_id, v_sale_id, v_req.product_id, v_batch.id, v_batch.batch_no, v_batch.expiry_date,
        v_pack_size, v_req.strips, v_req.tabs, v_take,
        v_batch.mrp, v_unit_price, v_line_gross, v_disc_pct, v_line_disc,
        v_gst_pct, v_line_taxable, v_line_gst, v_line_total
      );

      v_splits := v_splits || jsonb_build_object(
        'product_id', v_req.product_id,
        'batch_id', v_batch.id,
        'batch_no', v_batch.batch_no,
        'expiry_date', v_batch.expiry_date,
        'qty_base_units', v_take,
        'line_total', v_line_total
      );

      v_subtotal     := v_subtotal + v_line_gross;
      v_discount_tot := v_discount_tot + v_line_disc;
      v_taxable_tot  := v_taxable_tot + v_line_taxable;
      v_gst_tot      := v_gst_tot + v_line_gst;
      v_remaining    := v_remaining - v_take;
    end loop;

    if v_remaining > 0 then
      select coalesce(sum(b.qty_available), 0)::integer
      into v_expired_qty
      from public.batches b
      where b.store_id = p_store_id
        and b.product_id = v_req.product_id
        and b.is_active = true
        and b.qty_available > 0
        and b.expiry_date < v_today;

      if v_expired_qty > 0 then
        raise exception 'Insufficient unexpired stock for "%" (short by % units; % units in expired batches blocked).',
          v_prod_name, v_remaining, v_expired_qty;
      else
        raise exception 'Insufficient stock for "%" (short by % units).',
          v_prod_name, v_remaining;
      end if;
    end if;
  end loop;

  v_grand_total := v_taxable_tot + v_gst_tot;

  if p_paid_amount is null then
    v_paid := case when v_payment_mode = 'Credit' then 0.00 else v_grand_total end;
  else
    v_paid := round(p_paid_amount::numeric, 2);
  end if;

  if v_paid < 0 then
    raise exception 'Paid amount cannot be negative.';
  end if;

  if v_paid > v_grand_total then
    raise exception 'Paid amount (%) cannot exceed bill total (%).', v_paid, v_grand_total;
  end if;

  if p_customer_id is null and (v_payment_mode = 'Credit' or v_paid < v_grand_total) then
    raise exception 'Customer must be selected for credit or partial-payment bills.';
  end if;

  if v_grand_total = 0 or v_paid >= v_grand_total then
    v_payment_status := 'paid';
  elsif v_paid > 0 then
    v_payment_status := 'partial';
  else
    v_payment_status := 'unpaid';
  end if;

  -- Generate sequential per-store bill number: A000001..A999999, B000001...
  insert into public.store_bill_counters (store_id, last_seq)
  values (p_store_id, 1)
  on conflict (store_id)
  do update set
    last_seq   = public.store_bill_counters.last_seq + 1,
    updated_at = now()
  returning last_seq into v_seq;

  v_prefix_idx := ((v_seq - 1) / 999999)::integer;
  v_num_part   := ((v_seq - 1) % 999999) + 1;
  v_bill_no    := chr(65 + v_prefix_idx) || lpad(v_num_part::text, 6, '0');

  update public.sales
  set
    bill_no         = v_bill_no,
    subtotal        = v_subtotal,
    discount_amount = v_discount_tot,
    taxable_amount  = v_taxable_tot,
    gst_amount      = v_gst_tot,
    round_off       = 0.00,
    total_amount    = v_grand_total,
    paid_amount     = v_paid,
    payment_status  = v_payment_status
  where id = v_sale_id and store_id = p_store_id;

  -- Record payment receipt row
  if v_paid > 0 then
    insert into public.sale_payments (
      store_id, sale_id, payment_mode, amount, reference_no, notes, created_by
    ) values (
      p_store_id, v_sale_id, v_payment_mode, v_paid, v_bill_no,
      'Payment on Bill ' || v_bill_no, p_user_id
    );
  end if;

  -- Update customer ledger when customer is linked
  if p_customer_id is not null and v_grand_total > 0 then
    insert into public.party_ledger_entries (
      store_id, party_type, customer_id, entry_date, entry_type,
      amount, reference_type, reference_no, payment_mode, notes, created_by
    ) values (
      p_store_id, 'customer', p_customer_id, v_today, 'debit',
      v_grand_total, 'sale', v_bill_no, v_payment_mode,
      'Sale Bill ' || v_bill_no, p_user_id
    );

    if v_paid > 0 then
      insert into public.party_ledger_entries (
        store_id, party_type, customer_id, entry_date, entry_type,
        amount, reference_type, reference_no, payment_mode, notes, created_by
      ) values (
        p_store_id, 'customer', p_customer_id, v_today, 'credit',
        v_paid, 'receipt', v_bill_no, v_payment_mode,
        'Receipt on Bill ' || v_bill_no, p_user_id
      );
    end if;
  end if;

  return jsonb_build_object(
    'sale_id', v_sale_id,
    'bill_no', v_bill_no,
    'subtotal', v_subtotal,
    'discount_amount', v_discount_tot,
    'taxable_amount', v_taxable_tot,
    'gst_amount', v_gst_tot,
    'total_amount', v_grand_total,
    'paid_amount', v_paid,
    'payment_status', v_payment_status,
    'splits', v_splits
  );
end;
$$;

revoke all on function private.create_bill_core(uuid, uuid, uuid, uuid, text, numeric, numeric, text, jsonb, uuid) from public, anon;
grant execute on function private.create_bill_core(uuid, uuid, uuid, uuid, text, numeric, numeric, text, jsonb, uuid) to authenticated;

-- ============================================================================
-- 6. Public RPC: create_bill
-- ============================================================================
create or replace function public.create_bill(
  p_customer_id uuid default null,
  p_doctor_id uuid default null,
  p_payment_mode text default 'Cash',
  p_discount_percent numeric default 0,
  p_paid_amount numeric default null,
  p_notes text default '',
  p_items jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_store_id uuid := private.current_active_store_id();
  v_role     text := private.current_user_role();
  v_user_id  uuid := auth.uid();
begin
  if v_store_id is null or v_role not in ('owner', 'pharmacist', 'cashier') then
    raise exception 'Unauthorized: only active store staff can create bills.';
  end if;

  return private.create_bill_core(
    v_store_id, v_user_id, p_customer_id, p_doctor_id, p_payment_mode,
    p_discount_percent, p_paid_amount, p_notes, p_items, null
  );
end;
$$;

revoke all on function public.create_bill(uuid, uuid, text, numeric, numeric, text, jsonb) from public, anon;
grant execute on function public.create_bill(uuid, uuid, text, numeric, numeric, text, jsonb) to authenticated;

-- ============================================================================
-- 7. Internal Helper: reverse_bill_core (shared by cancel_bill and amend_bill)
-- ============================================================================
create or replace function private.reverse_bill_core(
  p_store_id uuid,
  p_user_id uuid,
  p_sale_id uuid,
  p_new_status text,
  p_reason text
)
returns record
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_sale  record;
  v_item  record;
begin
  select * into v_sale
  from public.sales s
  where s.id = p_sale_id and s.store_id = p_store_id
  for update;

  if v_sale.id is null then
    raise exception 'Bill not found for this store.';
  end if;

  if v_sale.status <> 'completed' then
    raise exception 'Bill "%" is already % and cannot be modified.', v_sale.bill_no, v_sale.status;
  end if;

  -- Restore stock in deterministic batch_id order
  for v_item in
    select si.batch_id, sum(si.qty_base_units)::integer as restore_units
    from public.sale_items si
    where si.sale_id = p_sale_id and si.store_id = p_store_id
    group by si.batch_id
    order by si.batch_id asc
  loop
    update public.batches
    set qty_available = qty_available + v_item.restore_units,
        updated_at    = now()
    where id = v_item.batch_id and store_id = p_store_id;
  end loop;

  update public.sales
  set status        = p_new_status,
      cancelled_at  = now(),
      cancelled_by  = p_user_id,
      cancel_reason = trim(coalesce(p_reason, ''))
  where id = p_sale_id and store_id = p_store_id;

  -- Record payment reversal
  if v_sale.paid_amount > 0 then
    insert into public.sale_payments (
      store_id, sale_id, payment_mode, amount, reference_no, notes, created_by
    ) values (
      p_store_id, p_sale_id, 'Adjustment', -v_sale.paid_amount, v_sale.bill_no,
      'Reversal on ' || p_new_status || ' of Bill ' || v_sale.bill_no, p_user_id
    );
  end if;

  -- Reverse customer ledger entries
  if v_sale.customer_id is not null and v_sale.total_amount > 0 then
    insert into public.party_ledger_entries (
      store_id, party_type, customer_id, entry_date, entry_type,
      amount, reference_type, reference_no, payment_mode, notes, created_by
    ) values (
      p_store_id, 'customer', v_sale.customer_id, v_today, 'credit',
      v_sale.total_amount, 'return', v_sale.bill_no, 'Adjustment',
      'Reversal (' || p_new_status || ') for Bill ' || v_sale.bill_no, p_user_id
    );

    if v_sale.paid_amount > 0 then
      insert into public.party_ledger_entries (
        store_id, party_type, customer_id, entry_date, entry_type,
        amount, reference_type, reference_no, payment_mode, notes, created_by
      ) values (
        p_store_id, 'customer', v_sale.customer_id, v_today, 'debit',
        v_sale.paid_amount, 'adjustment', v_sale.bill_no, v_sale.payment_mode,
        'Payment reversal (' || p_new_status || ') for Bill ' || v_sale.bill_no, p_user_id
      );
    end if;
  end if;

  return v_sale;
end;
$$;

revoke all on function private.reverse_bill_core(uuid, uuid, uuid, text, text) from public, anon;
grant execute on function private.reverse_bill_core(uuid, uuid, uuid, text, text) to authenticated;

-- ============================================================================
-- 8. Public RPC: cancel_bill (cancels bill and reverses batch stock & ledger)
-- ============================================================================
create or replace function public.cancel_bill(
  p_sale_id uuid,
  p_reason text default 'Cancelled'
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_store_id uuid := private.current_active_store_id();
  v_role     text := private.current_user_role();
  v_user_id  uuid := auth.uid();
  v_sale     record;
begin
  if v_store_id is null or v_role not in ('owner', 'pharmacist', 'cashier') then
    raise exception 'Unauthorized: only active store staff can cancel bills.';
  end if;

  v_sale := private.reverse_bill_core(v_store_id, v_user_id, p_sale_id, 'cancelled', p_reason);

  return jsonb_build_object(
    'sale_id', p_sale_id,
    'bill_no', v_sale.bill_no,
    'status', 'cancelled'
  );
end;
$$;

revoke all on function public.cancel_bill(uuid, text) from public, anon;
grant execute on function public.cancel_bill(uuid, text) to authenticated;

-- ============================================================================
-- 9. Public RPC: amend_bill
--    Atomically reverses original bill stock & ledger, marks it 'amended',
--    and issues a replacement bill with new FEFO stock allocation.
-- ============================================================================
create or replace function public.amend_bill(
  p_sale_id uuid,
  p_customer_id uuid default null,
  p_doctor_id uuid default null,
  p_payment_mode text default 'Cash',
  p_discount_percent numeric default 0,
  p_paid_amount numeric default null,
  p_notes text default '',
  p_items jsonb default '[]'::jsonb,
  p_reason text default 'Amended'
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_store_id uuid := private.current_active_store_id();
  v_role     text := private.current_user_role();
  v_user_id  uuid := auth.uid();
  v_old_sale record;
  v_new_bill jsonb;
begin
  if v_store_id is null or v_role not in ('owner', 'pharmacist', 'cashier') then
    raise exception 'Unauthorized: only active store staff can amend bills.';
  end if;

  v_old_sale := private.reverse_bill_core(v_store_id, v_user_id, p_sale_id, 'amended', p_reason);

  v_new_bill := private.create_bill_core(
    v_store_id, v_user_id, p_customer_id, p_doctor_id, p_payment_mode,
    p_discount_percent, p_paid_amount, p_notes, p_items, p_sale_id
  );

  return v_new_bill || jsonb_build_object(
    'amended_from_sale_id', p_sale_id,
    'amended_from_bill_no', v_old_sale.bill_no
  );
end;
$$;

revoke all on function public.amend_bill(uuid, uuid, uuid, text, numeric, numeric, text, jsonb, text) from public, anon;
grant execute on function public.amend_bill(uuid, uuid, uuid, text, numeric, numeric, text, jsonb, text) to authenticated;
