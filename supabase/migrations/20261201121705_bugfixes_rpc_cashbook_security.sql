-- Fix 1: Lock search_path on set_updated_at() trigger helper
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- Fix 2: Record partial payments on Credit bills as Cash in sale_payments & receipt ledger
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
  v_receipt_mode   text;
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

  v_sale_id := gen_random_uuid();
  insert into public.sales (
    id, store_id, bill_no, customer_id, doctor_id, payment_mode,
    discount_percent, amended_from_sale_id, notes, created_by
  ) values (
    v_sale_id, p_store_id, 'TMP-' || v_sale_id::text, p_customer_id, p_doctor_id, v_payment_mode,
    v_disc_pct, p_amended_from_sale_id, v_notes, p_user_id
  );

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

  v_receipt_mode := case when v_payment_mode in ('Credit', 'Mixed') then 'Cash' else v_payment_mode end;

  if v_paid > 0 then
    insert into public.sale_payments (
      store_id, sale_id, payment_mode, amount, reference_no, notes, created_by
    ) values (
      p_store_id, v_sale_id, v_receipt_mode, v_paid, v_bill_no,
      'Payment on Bill ' || v_bill_no, p_user_id
    );
  end if;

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
        v_paid, 'receipt', v_bill_no, v_receipt_mode,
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

-- Fix 3: Block cancelling or amending a bill that already has sales returns recorded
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

  if exists (
    select 1 from public.sales_returns sr
    where sr.sale_id = p_sale_id and sr.store_id = p_store_id
  ) then
    raise exception 'Bill "%" has sales returns recorded against it and cannot be cancelled or amended.', v_sale.bill_no;
  end if;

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

  if v_sale.paid_amount > 0 then
    insert into public.sale_payments (
      store_id, sale_id, payment_mode, amount, reference_no, notes, created_by
    ) values (
      p_store_id, p_sale_id, 'Adjustment', -v_sale.paid_amount, v_sale.bill_no,
      'Reversal on ' || p_new_status || ' of Bill ' || v_sale.bill_no, p_user_id
    );
  end if;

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

-- Fix 4: Include Credit partial payments in cash_sales & return per-mode digital breakdowns + purchase_return_digital
create or replace function public.get_daily_cashbook(
  p_date date default null
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_store_id                uuid := private.current_active_store_id();
  v_role                    text := private.current_user_role();
  v_date                    date := coalesce(p_date, (now() at time zone 'Asia/Kolkata')::date);
  v_prev_closing            numeric(12,2);
  v_closing                 record;
  v_opening_cash            numeric(12,2) := 0;
  v_bills_count             integer := 0;
  v_gross_sales             numeric(12,2) := 0;
  v_credit_bills            numeric(12,2) := 0;
  v_cash_sales              numeric(12,2) := 0;
  v_upi_sales               numeric(12,2) := 0;
  v_card_sales              numeric(12,2) := 0;
  v_bank_sales              numeric(12,2) := 0;
  v_sales_refunds_cash      numeric(12,2) := 0;
  v_sales_refunds_upi       numeric(12,2) := 0;
  v_sales_refunds_card      numeric(12,2) := 0;
  v_sales_refunds_bank      numeric(12,2) := 0;
  v_cust_receipts_cash      numeric(12,2) := 0;
  v_cust_receipts_upi       numeric(12,2) := 0;
  v_cust_receipts_card      numeric(12,2) := 0;
  v_cust_receipts_bank      numeric(12,2) := 0;
  v_pur_ret_cash            numeric(12,2) := 0;
  v_pur_ret_upi             numeric(12,2) := 0;
  v_pur_ret_card            numeric(12,2) := 0;
  v_pur_ret_bank            numeric(12,2) := 0;
  v_pur_ret_digital         numeric(12,2) := 0;
  v_sup_pay_cash            numeric(12,2) := 0;
  v_sup_pay_upi             numeric(12,2) := 0;
  v_sup_pay_card            numeric(12,2) := 0;
  v_sup_pay_bank            numeric(12,2) := 0;
  v_exp_cash                numeric(12,2) := 0;
  v_exp_upi                 numeric(12,2) := 0;
  v_exp_card                numeric(12,2) := 0;
  v_exp_bank                numeric(12,2) := 0;
  v_cash_inflows            numeric(12,2) := 0;
  v_cash_outflows           numeric(12,2) := 0;
  v_expected_closing_cash   numeric(12,2) := 0;
  v_net_upi                 numeric(12,2) := 0;
  v_net_card                numeric(12,2) := 0;
  v_net_bank                numeric(12,2) := 0;
  v_sales_refunds_digital   numeric(12,2) := 0;
  v_cust_receipts_digital   numeric(12,2) := 0;
  v_sup_pay_digital         numeric(12,2) := 0;
  v_exp_digital             numeric(12,2) := 0;
begin
  if v_store_id is null or v_role not in ('owner', 'pharmacist', 'cashier') then
    raise exception 'Unauthorized: active store access required.';
  end if;

  select dc.physical_cash_counted
  into v_prev_closing
  from public.day_closings dc
  where dc.store_id = v_store_id
    and dc.closing_date < v_date
  order by dc.closing_date desc
  limit 1;

  select *
  into v_closing
  from public.day_closings dc
  where dc.store_id = v_store_id
    and dc.closing_date = v_date;

  v_opening_cash := coalesce(v_closing.opening_cash, v_prev_closing, 0.00);

  select
    count(*)::integer,
    coalesce(sum(s.total_amount), 0.00),
    coalesce(sum(greatest(s.total_amount - s.paid_amount, 0.00)), 0.00)
  into v_bills_count, v_gross_sales, v_credit_bills
  from public.sales s
  where s.store_id = v_store_id
    and (s.bill_date at time zone 'Asia/Kolkata')::date = v_date
    and s.status = 'completed';

  select
    coalesce(sum(case when sp.amount > 0 and sp.payment_mode in ('Cash', 'Credit') then sp.amount else 0 end), 0.00),
    coalesce(sum(case when sp.amount > 0 and sp.payment_mode = 'UPI' then sp.amount else 0 end), 0.00),
    coalesce(sum(case when sp.amount > 0 and sp.payment_mode = 'Card' then sp.amount else 0 end), 0.00),
    coalesce(sum(case when sp.amount > 0 and sp.payment_mode = 'Bank Transfer' then sp.amount else 0 end), 0.00),
    coalesce(sum(case when sp.amount < 0 and (case when sp.payment_mode = 'Adjustment' then coalesce(nullif(s.payment_mode, 'Credit'), 'Cash') else sp.payment_mode end) = 'Cash' then -sp.amount else 0 end), 0.00),
    coalesce(sum(case when sp.amount < 0 and (case when sp.payment_mode = 'Adjustment' then coalesce(nullif(s.payment_mode, 'Credit'), 'Cash') else sp.payment_mode end) = 'UPI' then -sp.amount else 0 end), 0.00),
    coalesce(sum(case when sp.amount < 0 and (case when sp.payment_mode = 'Adjustment' then coalesce(nullif(s.payment_mode, 'Credit'), 'Cash') else sp.payment_mode end) = 'Card' then -sp.amount else 0 end), 0.00),
    coalesce(sum(case when sp.amount < 0 and (case when sp.payment_mode = 'Adjustment' then coalesce(nullif(s.payment_mode, 'Credit'), 'Cash') else sp.payment_mode end) = 'Bank Transfer' then -sp.amount else 0 end), 0.00)
  into
    v_cash_sales, v_upi_sales, v_card_sales, v_bank_sales,
    v_sales_refunds_cash, v_sales_refunds_upi, v_sales_refunds_card, v_sales_refunds_bank
  from public.sale_payments sp
  join public.sales s on s.id = sp.sale_id
  where sp.store_id = v_store_id
    and (sp.payment_date at time zone 'Asia/Kolkata')::date = v_date;

  select
    coalesce(sum(case when ple.payment_mode = 'Cash' then ple.amount else 0 end), 0.00),
    coalesce(sum(case when ple.payment_mode = 'UPI' then ple.amount else 0 end), 0.00),
    coalesce(sum(case when ple.payment_mode = 'Card' then ple.amount else 0 end), 0.00),
    coalesce(sum(case when ple.payment_mode = 'Bank Transfer' then ple.amount else 0 end), 0.00)
  into v_cust_receipts_cash, v_cust_receipts_upi, v_cust_receipts_card, v_cust_receipts_bank
  from public.party_ledger_entries ple
  where ple.store_id = v_store_id
    and ple.entry_date = v_date
    and ple.party_type = 'customer'
    and ple.reference_type = 'receipt'
    and ple.entry_type = 'credit'
    and ple.notes not like 'Receipt on Bill %';

  select
    coalesce(sum(case when ple.payment_mode = 'Cash' then ple.amount else 0 end), 0.00),
    coalesce(sum(case when ple.payment_mode = 'UPI' then ple.amount else 0 end), 0.00),
    coalesce(sum(case when ple.payment_mode = 'Card' then ple.amount else 0 end), 0.00),
    coalesce(sum(case when ple.payment_mode = 'Bank Transfer' then ple.amount else 0 end), 0.00)
  into v_pur_ret_cash, v_pur_ret_upi, v_pur_ret_card, v_pur_ret_bank
  from public.party_ledger_entries ple
  where ple.store_id = v_store_id
    and ple.entry_date = v_date
    and ple.party_type = 'supplier'
    and ple.reference_type = 'receipt'
    and ple.entry_type = 'credit';

  select
    coalesce(sum(case when ple.payment_mode = 'Cash' then ple.amount else 0 end), 0.00),
    coalesce(sum(case when ple.payment_mode = 'UPI' then ple.amount else 0 end), 0.00),
    coalesce(sum(case when ple.payment_mode = 'Card' then ple.amount else 0 end), 0.00),
    coalesce(sum(case when ple.payment_mode = 'Bank Transfer' then ple.amount else 0 end), 0.00)
  into v_sup_pay_cash, v_sup_pay_upi, v_sup_pay_card, v_sup_pay_bank
  from public.party_ledger_entries ple
  where ple.store_id = v_store_id
    and ple.entry_date = v_date
    and ple.party_type = 'supplier'
    and ple.reference_type = 'payment'
    and ple.entry_type = 'debit';

  select
    coalesce(sum(case when e.payment_mode = 'Cash' then e.amount else 0 end), 0.00),
    coalesce(sum(case when e.payment_mode = 'UPI' then e.amount else 0 end), 0.00),
    coalesce(sum(case when e.payment_mode = 'Card' then e.amount else 0 end), 0.00),
    coalesce(sum(case when e.payment_mode = 'Bank Transfer' then e.amount else 0 end), 0.00)
  into v_exp_cash, v_exp_upi, v_exp_card, v_exp_bank
  from public.expenses e
  where e.store_id = v_store_id
    and e.expense_date = v_date;

  v_pur_ret_digital       := v_pur_ret_upi + v_pur_ret_card + v_pur_ret_bank;
  v_sales_refunds_digital := v_sales_refunds_upi + v_sales_refunds_card + v_sales_refunds_bank;
  v_cust_receipts_digital := v_cust_receipts_upi + v_cust_receipts_card + v_cust_receipts_bank;
  v_sup_pay_digital       := v_sup_pay_upi + v_sup_pay_card + v_sup_pay_bank;
  v_exp_digital           := v_exp_upi + v_exp_card + v_exp_bank;

  v_cash_inflows  := v_cash_sales + v_cust_receipts_cash + v_pur_ret_cash;
  v_cash_outflows := v_sales_refunds_cash + v_sup_pay_cash + v_exp_cash;
  v_expected_closing_cash := round((v_opening_cash + v_cash_inflows - v_cash_outflows)::numeric, 2);

  v_net_upi  := round((v_upi_sales + v_cust_receipts_upi + v_pur_ret_upi - v_sales_refunds_upi - v_sup_pay_upi - v_exp_upi)::numeric, 2);
  v_net_card := round((v_card_sales + v_cust_receipts_card + v_pur_ret_card - v_sales_refunds_card - v_sup_pay_card - v_exp_card)::numeric, 2);
  v_net_bank := round((v_bank_sales + v_cust_receipts_bank + v_pur_ret_bank - v_sales_refunds_bank - v_sup_pay_bank - v_exp_bank)::numeric, 2);

  return jsonb_build_object(
    'date', v_date,
    'opening_cash', v_opening_cash,
    'bills_count', v_bills_count,
    'gross_sales', v_gross_sales,
    'cash_sales', v_cash_sales,
    'upi_sales', v_upi_sales,
    'card_sales', v_card_sales,
    'bank_sales', v_bank_sales,
    'credit_bills', v_credit_bills,
    'customer_receipts_cash', v_cust_receipts_cash,
    'customer_receipts_upi', v_cust_receipts_upi,
    'customer_receipts_card', v_cust_receipts_card,
    'customer_receipts_bank', v_cust_receipts_bank,
    'customer_receipts_digital', v_cust_receipts_digital,
    'purchase_return_cash', v_pur_ret_cash,
    'purchase_return_upi', v_pur_ret_upi,
    'purchase_return_card', v_pur_ret_card,
    'purchase_return_bank', v_pur_ret_bank,
    'purchase_return_digital', v_pur_ret_digital,
    'sales_refunds_cash', v_sales_refunds_cash,
    'sales_refunds_upi', v_sales_refunds_upi,
    'sales_refunds_card', v_sales_refunds_card,
    'sales_refunds_bank', v_sales_refunds_bank,
    'sales_refunds_digital', v_sales_refunds_digital,
    'supplier_payments_cash', v_sup_pay_cash,
    'supplier_payments_upi', v_sup_pay_upi,
    'supplier_payments_card', v_sup_pay_card,
    'supplier_payments_bank', v_sup_pay_bank,
    'supplier_payments_digital', v_sup_pay_digital,
    'cash_expenses', v_exp_cash,
    'expenses_upi', v_exp_upi,
    'expenses_card', v_exp_card,
    'expenses_bank', v_exp_bank,
    'digital_expenses', v_exp_digital,
    'cash_inflows', v_cash_inflows,
    'cash_outflows', v_cash_outflows,
    'expected_closing_cash', v_expected_closing_cash,
    'net_upi', v_net_upi,
    'net_card', v_net_card,
    'net_bank', v_net_bank,
    'is_closed', (v_closing.id is not null),
    'closing', case
      when v_closing.id is not null then jsonb_build_object(
        'id', v_closing.id,
        'opening_cash', v_closing.opening_cash,
        'expected_closing_cash', v_closing.expected_closing_cash,
        'physical_cash_counted', v_closing.physical_cash_counted,
        'cash_variance', v_closing.cash_variance,
        'notes', v_closing.notes,
        'closed_at', v_closing.closed_at
      )
      else null
    end
  );
end;
$$;
