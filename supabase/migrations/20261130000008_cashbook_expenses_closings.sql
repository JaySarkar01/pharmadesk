-- Daily Cash Book, Expenses Entry, and Day-End Closing tables, indexes, and RPCs.
-- Guarantees:
--   - All tables scoped by store_id with RLS.
--   - get_daily_cashbook(p_date) computes exact Cash / UPI / Card / Bank / Credit totals
--     from sale_payments, party_ledger_entries, and expenses in IST (Asia/Kolkata).
--   - close_day(p_closing_date, p_opening_cash, p_physical_cash_counted, p_notes) atomically
--     locks and snapshots day-end cash closing & variance into day_closings.

-- ============================================================================
-- 1. Expenses Table
-- ============================================================================
create table if not exists public.expenses (
  id           uuid primary key default gen_random_uuid(),
  store_id     uuid not null references public.stores(id) on delete cascade,
  expense_date date not null default (now() at time zone 'Asia/Kolkata')::date,
  category     text not null
    check (category in (
      'Rent',
      'Salary',
      'Electricity & Utilities',
      'Transport & Courier',
      'Packaging & Stationery',
      'Maintenance & Repairs',
      'Tea & Refreshments',
      'License & Compliance',
      'Miscellaneous'
    )),
  payment_mode text not null default 'Cash'
    check (payment_mode in ('Cash', 'UPI', 'Card', 'Bank Transfer')),
  amount       numeric(12,2) not null check (amount > 0),
  paid_to      text not null default '',
  reference_no text not null default '',
  notes        text not null default '',
  created_by   uuid references auth.users(id) on delete set null,
  created_at   timestamptz not null default now()
);

create index if not exists expenses_store_date_idx
  on public.expenses (store_id, expense_date desc, created_at desc);

alter table public.expenses enable row level security;

create policy "expenses_select_own_store"
  on public.expenses
  for select
  to authenticated
  using (store_id = (select private.current_active_store_id()));

create policy "expenses_insert_own_store"
  on public.expenses
  for insert
  to authenticated
  with check (
    store_id = (select private.current_active_store_id())
    and (select private.current_user_role()) in ('owner', 'pharmacist', 'cashier')
  );

create policy "expenses_delete_owner_only"
  on public.expenses
  for delete
  to authenticated
  using (
    store_id = (select private.current_active_store_id())
    and (select private.current_user_role()) = 'owner'
  );

-- ============================================================================
-- 2. Day Closings Table
-- ============================================================================
create table if not exists public.day_closings (
  id                       uuid primary key default gen_random_uuid(),
  store_id                 uuid not null references public.stores(id) on delete cascade,
  closing_date             date not null,
  opening_cash             numeric(12,2) not null default 0.00,
  cash_sales               numeric(12,2) not null default 0.00,
  upi_sales                numeric(12,2) not null default 0.00,
  card_sales               numeric(12,2) not null default 0.00,
  bank_sales               numeric(12,2) not null default 0.00,
  credit_bills             numeric(12,2) not null default 0.00,
  customer_receipts_cash   numeric(12,2) not null default 0.00,
  customer_receipts_digital numeric(12,2) not null default 0.00,
  purchase_return_cash     numeric(12,2) not null default 0.00,
  sales_refunds_cash       numeric(12,2) not null default 0.00,
  sales_refunds_digital    numeric(12,2) not null default 0.00,
  supplier_payments_cash   numeric(12,2) not null default 0.00,
  supplier_payments_digital numeric(12,2) not null default 0.00,
  cash_expenses            numeric(12,2) not null default 0.00,
  digital_expenses         numeric(12,2) not null default 0.00,
  expected_closing_cash    numeric(12,2) not null default 0.00,
  physical_cash_counted    numeric(12,2) not null default 0.00 check (physical_cash_counted >= 0),
  cash_variance            numeric(12,2) not null default 0.00,
  notes                    text not null default '',
  closed_by                uuid references auth.users(id) on delete set null,
  closed_at                timestamptz not null default now(),
  updated_at               timestamptz not null default now(),
  constraint day_closings_store_date_uniq unique (store_id, closing_date)
);

create index if not exists day_closings_store_date_idx
  on public.day_closings (store_id, closing_date desc);

create trigger day_closings_set_updated_at
  before update on public.day_closings
  for each row
  execute function public.set_updated_at();

alter table public.day_closings enable row level security;

create policy "day_closings_select_own_store"
  on public.day_closings
  for select
  to authenticated
  using (store_id = (select private.current_active_store_id()));

create policy "day_closings_insert_own_store"
  on public.day_closings
  for insert
  to authenticated
  with check (
    store_id = (select private.current_active_store_id())
    and (select private.current_user_role()) in ('owner', 'pharmacist')
  );

create policy "day_closings_update_own_store"
  on public.day_closings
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

create policy "day_closings_delete_owner_only"
  on public.day_closings
  for delete
  to authenticated
  using (
    store_id = (select private.current_active_store_id())
    and (select private.current_user_role()) = 'owner'
  );

-- Supporting composite indexes for fast date-range cash book & ledger reports
create index if not exists sale_payments_store_date_idx
  on public.sale_payments (store_id, payment_date desc);

create index if not exists party_ledger_store_date_type_idx
  on public.party_ledger_entries (store_id, entry_date desc, party_type);

-- ============================================================================
-- 3. RPC: get_daily_cashbook
-- ============================================================================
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

  -- Completed sales & credit balance issued on v_date (IST)
  select
    count(*)::integer,
    coalesce(sum(s.total_amount), 0.00),
    coalesce(sum(greatest(s.total_amount - s.paid_amount, 0.00)), 0.00)
  into v_bills_count, v_gross_sales, v_credit_bills
  from public.sales s
  where s.store_id = v_store_id
    and (s.bill_date at time zone 'Asia/Kolkata')::date = v_date
    and s.status = 'completed';

  -- Payment collections (sp.amount > 0) and refunds/reversals (sp.amount < 0)
  select
    coalesce(sum(case when sp.amount > 0 and sp.payment_mode = 'Cash' then sp.amount else 0 end), 0.00),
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

  -- Manual customer credit receipts (excluding receipts auto-created at billing)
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

  -- Immediate supplier refunds on purchase returns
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

  -- Supplier payments recorded on v_date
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

  -- Store expenses on v_date
  select
    coalesce(sum(case when e.payment_mode = 'Cash' then e.amount else 0 end), 0.00),
    coalesce(sum(case when e.payment_mode = 'UPI' then e.amount else 0 end), 0.00),
    coalesce(sum(case when e.payment_mode = 'Card' then e.amount else 0 end), 0.00),
    coalesce(sum(case when e.payment_mode = 'Bank Transfer' then e.amount else 0 end), 0.00)
  into v_exp_cash, v_exp_upi, v_exp_card, v_exp_bank
  from public.expenses e
  where e.store_id = v_store_id
    and e.expense_date = v_date;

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
    'customer_receipts_digital', v_cust_receipts_digital,
    'purchase_return_cash', v_pur_ret_cash,
    'sales_refunds_cash', v_sales_refunds_cash,
    'sales_refunds_digital', v_sales_refunds_digital,
    'supplier_payments_cash', v_sup_pay_cash,
    'supplier_payments_digital', v_sup_pay_digital,
    'cash_expenses', v_exp_cash,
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

revoke all on function public.get_daily_cashbook(date) from public, anon;
grant execute on function public.get_daily_cashbook(date) to authenticated;

-- ============================================================================
-- 4. RPC: close_day
-- ============================================================================
create or replace function public.close_day(
  p_closing_date date,
  p_opening_cash numeric default null,
  p_physical_cash_counted numeric default 0,
  p_notes text default ''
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
  v_date          date := coalesce(p_closing_date, (now() at time zone 'Asia/Kolkata')::date);
  v_already       record;
  v_cb            jsonb;
  v_opening       numeric(12,2);
  v_counted       numeric(12,2) := round(coalesce(p_physical_cash_counted, 0)::numeric, 2);
  v_expected      numeric(12,2);
  v_variance      numeric(12,2);
  v_closing_id    uuid;
begin
  if v_store_id is null or v_role not in ('owner', 'pharmacist') then
    raise exception 'Unauthorized: only owners and pharmacists can perform day-end closing.';
  end if;

  if v_counted < 0 then
    raise exception 'Physical cash counted cannot be negative.';
  end if;

  select * into v_already
  from public.day_closings dc
  where dc.store_id = v_store_id
    and dc.closing_date = v_date
  for update;

  if v_already.id is not null and v_role <> 'owner' then
    raise exception 'Day % is already closed. Only the store owner can amend a closed day.', v_date;
  end if;

  v_cb := public.get_daily_cashbook(v_date);

  if p_opening_cash is not null then
    v_opening := round(p_opening_cash::numeric, 2);
  else
    v_opening := (v_cb->>'opening_cash')::numeric(12,2);
  end if;

  v_expected := round((
    v_opening
    + (v_cb->>'cash_inflows')::numeric(12,2)
    - (v_cb->>'cash_outflows')::numeric(12,2)
  )::numeric, 2);

  v_variance := round((v_counted - v_expected)::numeric, 2);

  insert into public.day_closings (
    store_id, closing_date, opening_cash,
    cash_sales, upi_sales, card_sales, bank_sales, credit_bills,
    customer_receipts_cash, customer_receipts_digital, purchase_return_cash,
    sales_refunds_cash, sales_refunds_digital,
    supplier_payments_cash, supplier_payments_digital,
    cash_expenses, digital_expenses,
    expected_closing_cash, physical_cash_counted, cash_variance,
    notes, closed_by, closed_at
  ) values (
    v_store_id, v_date, v_opening,
    (v_cb->>'cash_sales')::numeric(12,2),
    (v_cb->>'upi_sales')::numeric(12,2),
    (v_cb->>'card_sales')::numeric(12,2),
    (v_cb->>'bank_sales')::numeric(12,2),
    (v_cb->>'credit_bills')::numeric(12,2),
    (v_cb->>'customer_receipts_cash')::numeric(12,2),
    (v_cb->>'customer_receipts_digital')::numeric(12,2),
    (v_cb->>'purchase_return_cash')::numeric(12,2),
    (v_cb->>'sales_refunds_cash')::numeric(12,2),
    (v_cb->>'sales_refunds_digital')::numeric(12,2),
    (v_cb->>'supplier_payments_cash')::numeric(12,2),
    (v_cb->>'supplier_payments_digital')::numeric(12,2),
    (v_cb->>'cash_expenses')::numeric(12,2),
    (v_cb->>'digital_expenses')::numeric(12,2),
    v_expected, v_counted, v_variance,
    trim(coalesce(p_notes, '')), v_user_id, now()
  )
  on conflict (store_id, closing_date)
  do update set
    opening_cash              = excluded.opening_cash,
    cash_sales                = excluded.cash_sales,
    upi_sales                 = excluded.upi_sales,
    card_sales                = excluded.card_sales,
    bank_sales                = excluded.bank_sales,
    credit_bills              = excluded.credit_bills,
    customer_receipts_cash    = excluded.customer_receipts_cash,
    customer_receipts_digital = excluded.customer_receipts_digital,
    purchase_return_cash      = excluded.purchase_return_cash,
    sales_refunds_cash        = excluded.sales_refunds_cash,
    sales_refunds_digital     = excluded.sales_refunds_digital,
    supplier_payments_cash    = excluded.supplier_payments_cash,
    supplier_payments_digital = excluded.supplier_payments_digital,
    cash_expenses             = excluded.cash_expenses,
    digital_expenses          = excluded.digital_expenses,
    expected_closing_cash     = excluded.expected_closing_cash,
    physical_cash_counted     = excluded.physical_cash_counted,
    cash_variance             = excluded.cash_variance,
    notes                     = excluded.notes,
    closed_by                 = excluded.closed_by,
    closed_at                 = now()
  returning id into v_closing_id;

  return jsonb_build_object(
    'closing_id', v_closing_id,
    'closing_date', v_date,
    'opening_cash', v_opening,
    'expected_closing_cash', v_expected,
    'physical_cash_counted', v_counted,
    'cash_variance', v_variance
  );
end;
$$;

revoke all on function public.close_day(date, numeric, numeric, text) from public, anon;
grant execute on function public.close_day(date, numeric, numeric, text) to authenticated;
