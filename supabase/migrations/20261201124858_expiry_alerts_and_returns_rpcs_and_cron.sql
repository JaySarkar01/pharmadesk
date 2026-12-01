-- Idempotent expiry alert generator (pg_cron daily 6:00 AM IST + manual run_expiry_alerts RPC),
-- one-click expired write-off wrapper, and expiry_returns create/confirm RPCs.

create or replace function private.cron_run_expiry_alerts()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  update public.expiry_alerts ea
  set resolved_at = coalesce(ea.resolved_at, now()),
      is_read     = true,
      updated_at  = now()
  from public.batches b
  where ea.batch_id = b.id
    and ea.resolved_at is null
    and (
      b.qty_available <= 0
      or b.is_active = false
      or ea.alert_tier <> (
        case
          when b.expiry_date < v_today then 'expired'
          when b.expiry_date <= v_today + 30 then '30d'
          when b.expiry_date <= v_today + 60 then '60d'
          when b.expiry_date <= v_today + 90 then '90d'
          else 'ok'
        end
      )
    );

  insert into public.expiry_alerts (
    store_id, batch_id, product_id, alert_tier,
    expiry_date, qty_available, value_cost, is_read, resolved_at, alert_date
  )
  select
    b.store_id,
    b.id,
    b.product_id,
    case
      when b.expiry_date < v_today then 'expired'
      when b.expiry_date <= v_today + 30 then '30d'
      when b.expiry_date <= v_today + 60 then '60d'
      else '90d'
    end as alert_tier,
    b.expiry_date,
    b.qty_available,
    round(((b.qty_available::numeric * b.purchase_rate) / greatest(p.pack_size, 1)::numeric)::numeric, 2) as value_cost,
    false,
    null,
    v_today
  from public.batches b
  join public.products p on p.id = b.product_id
  join public.stores s on s.id = b.store_id
  where s.status = 'active'
    and p.is_active = true
    and b.is_active = true
    and b.qty_available > 0
    and b.expiry_date <= v_today + 90
  on conflict (batch_id, alert_tier)
  do update set
    expiry_date   = excluded.expiry_date,
    qty_available = excluded.qty_available,
    value_cost    = excluded.value_cost,
    resolved_at   = null,
    updated_at    = now();
end;
$$;

-- Schedule daily at 6:00 AM IST (00:30 UTC)
select cron.schedule(
  'daily-expiry-alerts-6am-ist',
  '30 0 * * *',
  $$select private.cron_run_expiry_alerts();$$
);

create or replace function public.run_expiry_alerts()
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_store_id      uuid := (select private.current_active_store_id());
  v_today         date := (now() at time zone 'Asia/Kolkata')::date;
  v_created       integer := 0;
  v_updated       integer := 0;
  v_resolved      integer := 0;
  v_unread        integer := 0;
  v_open_alerts   integer := 0;
begin
  if v_store_id is null or auth.uid() is null then
    raise exception 'Unauthorized: active store required.';
  end if;

  with res as (
    update public.expiry_alerts ea
    set resolved_at = coalesce(ea.resolved_at, now()),
        is_read     = true,
        updated_at  = now()
    from public.batches b
    where ea.batch_id = b.id
      and ea.store_id = v_store_id
      and ea.resolved_at is null
      and (
        b.qty_available <= 0
        or b.is_active = false
        or ea.alert_tier <> (
          case
            when b.expiry_date < v_today then 'expired'
            when b.expiry_date <= v_today + 30 then '30d'
            when b.expiry_date <= v_today + 60 then '60d'
            when b.expiry_date <= v_today + 90 then '90d'
            else 'ok'
          end
        )
      )
    returning ea.id
  )
  select count(*)::integer into v_resolved from res;

  with upserted as (
    insert into public.expiry_alerts (
      store_id, batch_id, product_id, alert_tier,
      expiry_date, qty_available, value_cost, is_read, resolved_at, alert_date
    )
    select
      b.store_id,
      b.id,
      b.product_id,
      case
        when b.expiry_date < v_today then 'expired'
        when b.expiry_date <= v_today + 30 then '30d'
        when b.expiry_date <= v_today + 60 then '60d'
        else '90d'
      end as alert_tier,
      b.expiry_date,
      b.qty_available,
      round(((b.qty_available::numeric * b.purchase_rate) / greatest(p.pack_size, 1)::numeric)::numeric, 2) as value_cost,
      false,
      null,
      v_today
    from public.batches b
    join public.products p on p.id = b.product_id
    where b.store_id = v_store_id
      and p.is_active = true
      and b.is_active = true
      and b.qty_available > 0
      and b.expiry_date <= v_today + 90
    on conflict (batch_id, alert_tier)
    do update set
      expiry_date   = excluded.expiry_date,
      qty_available = excluded.qty_available,
      value_cost    = excluded.value_cost,
      resolved_at   = null,
      updated_at    = now()
    returning (xmax = 0) as was_inserted
  )
  select
    coalesce(count(*) filter (where was_inserted), 0)::integer,
    coalesce(count(*) filter (where not was_inserted), 0)::integer
  into v_created, v_updated
  from upserted;

  select
    coalesce(count(*) filter (where resolved_at is null and is_read = false), 0)::integer,
    coalesce(count(*) filter (where resolved_at is null), 0)::integer
  into v_unread, v_open_alerts
  from public.expiry_alerts
  where store_id = v_store_id;

  return jsonb_build_object(
    'created_count', v_created,
    'updated_count', v_updated,
    'resolved_count', v_resolved,
    'unread_count', v_unread,
    'open_alerts_count', v_open_alerts,
    'run_date', v_today
  );
end;
$$;

grant execute on function public.run_expiry_alerts() to authenticated;
revoke all on function public.run_expiry_alerts() from public, anon;

create or replace function public.write_off_expired_batch(
  p_batch_id uuid,
  p_reason text default 'Expired batch write-off'
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_store_id uuid := (select private.current_active_store_id());
  v_role     text := (select private.current_user_role());
  v_today    date := (now() at time zone 'Asia/Kolkata')::date;
  v_batch    record;
  v_reason   text := coalesce(nullif(trim(coalesce(p_reason, '')), ''), 'Expired batch write-off');
  v_adj_res  jsonb;
begin
  if v_store_id is null or v_role not in ('owner', 'pharmacist') then
    raise exception 'Unauthorized: only owners and pharmacists can write off expired stock.';
  end if;

  select id, batch_no, expiry_date, qty_available
  into v_batch
  from public.batches
  where id = p_batch_id and store_id = v_store_id;

  if v_batch.id is null then
    raise exception 'Batch not found in active store.';
  end if;

  if v_batch.qty_available <= 0 then
    raise exception 'Batch % already has 0 stock.', v_batch.batch_no;
  end if;

  if v_batch.expiry_date >= v_today then
    raise exception 'Batch % has not expired yet (expires %).', v_batch.batch_no, v_batch.expiry_date;
  end if;

  v_adj_res := public.adjust_batch_stock(
    p_batch_id,
    -v_batch.qty_available,
    'expired_writeoff',
    v_reason
  );

  update public.expiry_alerts
  set resolved_at = coalesce(resolved_at, now()),
      is_read     = true,
      read_at     = coalesce(read_at, now()),
      updated_at  = now()
  where batch_id = p_batch_id
    and store_id = v_store_id
    and resolved_at is null;

  return v_adj_res;
end;
$$;

grant execute on function public.write_off_expired_batch(uuid, text) to authenticated;
revoke all on function public.write_off_expired_batch(uuid, text) from public, anon;

create or replace function public.create_expiry_return(
  p_supplier_id uuid,
  p_status text default 'sent',
  p_notes text default '',
  p_items jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_store_id        uuid := (select private.current_active_store_id());
  v_role            text := (select private.current_user_role());
  v_user_id         uuid := auth.uid();
  v_today           date := (now() at time zone 'Asia/Kolkata')::date;
  v_status          text := coalesce(nullif(trim(coalesce(p_status, '')), ''), 'sent');
  v_notes           text := trim(coalesce(p_notes, ''));
  v_seq             bigint;
  v_note_no         text;
  v_er_id           uuid;
  v_req             record;
  v_pi              record;
  v_batch           record;
  v_pack_size       integer;
  v_returned_so_far integer;
  v_returnable      integer;
  v_val_at_risk     numeric(12,2);
  v_total_risk      numeric(12,2) := 0;
begin
  if v_store_id is null or v_role not in ('owner', 'pharmacist') then
    raise exception 'Unauthorized: only active store owners and pharmacists can create expiry returns.';
  end if;

  if v_status not in ('draft', 'sent') then
    raise exception 'Initial expiry return status must be draft or sent.';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Select at least one batch to include in the expiry return note.';
  end if;

  perform 1
  from public.suppliers s
  where s.id = p_supplier_id and s.store_id = v_store_id;
  if not found then
    raise exception 'Supplier not found in active store.';
  end if;

  insert into public.store_return_counters (store_id, sales_seq, purchase_seq, expiry_seq)
  values (v_store_id, 0, 0, 1)
  on conflict (store_id)
  do update set
    expiry_seq = public.store_return_counters.expiry_seq + 1,
    updated_at = now()
  returning expiry_seq into v_seq;

  v_note_no := 'ERN' || lpad(v_seq::text, 6, '0');

  insert into public.expiry_returns (
    store_id, return_note_no, supplier_id, status, sent_date, notes, created_by
  ) values (
    v_store_id, v_note_no, p_supplier_id, v_status, v_today, v_notes, v_user_id
  )
  returning id into v_er_id;

  for v_req in
    select
      (elem->>'purchase_item_id')::uuid as purchase_item_id,
      sum(coalesce((elem->>'qty_base_units')::integer, 0))::integer as qty_base_units,
      min(coalesce((elem->>'qty_base_units')::integer, 0))::integer as min_qty
    from jsonb_array_elements(p_items) as t(elem)
    group by (elem->>'purchase_item_id')::uuid
  loop
    if v_req.min_qty <= 0 or v_req.qty_base_units <= 0 then
      raise exception 'Return quantity must be greater than zero.';
    end if;

    select pi.*, pur.supplier_id as pur_supplier_id, pur.invoice_no
    into v_pi
    from public.purchase_items pi
    join public.purchases pur on pur.id = pi.purchase_id
    where pi.id = v_req.purchase_item_id
      and pi.store_id = v_store_id;

    if v_pi.id is null or v_pi.pur_supplier_id <> p_supplier_id then
      raise exception 'Selected purchase line does not belong to the chosen supplier.';
    end if;

    select coalesce(sum(pri.qty_base_units), 0)::integer
    into v_returned_so_far
    from public.purchase_return_items pri
    where pri.purchase_item_id = v_pi.id and pri.store_id = v_store_id;

    v_returnable := v_pi.total_base_units - v_returned_so_far;
    if v_req.qty_base_units > v_returnable then
      raise exception 'Cannot return % units of batch % (only % returnable from invoice %).',
        v_req.qty_base_units, v_pi.batch_no, v_returnable, v_pi.invoice_no;
    end if;

    select b.id, b.qty_available, b.expiry_date, b.purchase_rate, p.pack_size
    into v_batch
    from public.batches b
    join public.products p on p.id = b.product_id
    where b.id = v_pi.batch_id and b.store_id = v_store_id;

    if v_batch.id is null or v_batch.qty_available < v_req.qty_base_units then
      raise exception 'Batch % only has % available units (requested %).',
        v_pi.batch_no, coalesce(v_batch.qty_available, 0), v_req.qty_base_units;
    end if;

    v_pack_size := greatest(coalesce(v_batch.pack_size, v_pi.pack_size, 1), 1);
    v_val_at_risk := round(
      ((v_req.qty_base_units::numeric * v_batch.purchase_rate) / v_pack_size::numeric)::numeric,
      2
    );

    insert into public.expiry_return_items (
      store_id, expiry_return_id, purchase_id, purchase_item_id, product_id,
      batch_id, batch_no, expiry_date, pack_size, qty_base_units, purchase_rate, value_at_risk
    ) values (
      v_store_id, v_er_id, v_pi.purchase_id, v_pi.id, v_pi.product_id,
      v_pi.batch_id, v_pi.batch_no, v_batch.expiry_date, v_pack_size,
      v_req.qty_base_units, v_batch.purchase_rate, v_val_at_risk
    );

    v_total_risk := v_total_risk + v_val_at_risk;
  end loop;

  update public.expiry_returns
  set total_value_at_risk = v_total_risk
  where id = v_er_id and store_id = v_store_id;

  return jsonb_build_object(
    'expiry_return_id', v_er_id,
    'return_note_no', v_note_no,
    'status', v_status,
    'total_value_at_risk', v_total_risk
  );
end;
$$;

grant execute on function public.create_expiry_return(uuid, text, text, jsonb) to authenticated;
revoke all on function public.create_expiry_return(uuid, text, text, jsonb) from public, anon;

create or replace function public.confirm_expiry_return(
  p_expiry_return_id uuid,
  p_return_date date default null,
  p_settlement_mode text default 'Ledger Debit',
  p_reason text default ''
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_store_id      uuid := (select private.current_active_store_id());
  v_role          text := (select private.current_user_role());
  v_return_date   date := coalesce(p_return_date, (now() at time zone 'Asia/Kolkata')::date);
  v_mode          text := coalesce(nullif(trim(coalesce(p_settlement_mode, '')), ''), 'Ledger Debit');
  v_er            record;
  v_pur_group     record;
  v_pr_res        jsonb;
  v_pr_ids        uuid[] := '{}';
  v_pr_nos        text[] := '{}';
  v_reason_text   text;
begin
  if v_store_id is null or v_role not in ('owner', 'pharmacist') then
    raise exception 'Unauthorized: only owners and pharmacists can confirm supplier credit.';
  end if;

  select * into v_er
  from public.expiry_returns er
  where er.id = p_expiry_return_id and er.store_id = v_store_id
  for update;

  if v_er.id is null then
    raise exception 'Expiry return note not found for this store.';
  end if;

  if v_er.status = 'credited' then
    raise exception 'Expiry return % has already been credited.', v_er.return_note_no;
  end if;

  if v_er.status = 'cancelled' then
    raise exception 'Cannot credit a cancelled expiry return (%).', v_er.return_note_no;
  end if;

  v_reason_text := coalesce(
    nullif(trim(coalesce(p_reason, '')), ''),
    'Expiry return ' || v_er.return_note_no
  );

  for v_pur_group in
    select
      eri.purchase_id,
      jsonb_agg(
        jsonb_build_object(
          'purchase_item_id', eri.purchase_item_id,
          'qty_base_units', eri.qty_base_units
        )
        order by eri.created_at asc
      ) as items_json
    from public.expiry_return_items eri
    where eri.expiry_return_id = p_expiry_return_id
      and eri.store_id = v_store_id
    group by eri.purchase_id
    order by eri.purchase_id asc
  loop
    v_pr_res := public.create_purchase_return(
      v_pur_group.purchase_id,
      v_return_date,
      v_mode,
      v_reason_text,
      v_pur_group.items_json
    );
    v_pr_ids := array_append(v_pr_ids, (v_pr_res->>'purchase_return_id')::uuid);
    v_pr_nos := array_append(v_pr_nos, v_pr_res->>'return_no');
  end loop;

  update public.expiry_returns
  set status              = 'credited',
      credited_date       = v_return_date,
      settlement_mode     = v_mode,
      purchase_return_ids = v_pr_ids,
      purchase_return_nos = v_pr_nos,
      updated_at          = now()
  where id = p_expiry_return_id and store_id = v_store_id;

  update public.expiry_alerts ea
  set resolved_at = coalesce(ea.resolved_at, now()),
      is_read     = true,
      read_at     = coalesce(ea.read_at, now()),
      updated_at  = now()
  from public.batches b
  where ea.batch_id = b.id
    and ea.store_id = v_store_id
    and ea.resolved_at is null
    and b.qty_available <= 0;

  return jsonb_build_object(
    'expiry_return_id', p_expiry_return_id,
    'return_note_no', v_er.return_note_no,
    'purchase_return_ids', v_pr_ids,
    'purchase_return_nos', v_pr_nos,
    'settlement_mode', v_mode
  );
end;
$$;

grant execute on function public.confirm_expiry_return(uuid, date, text, text) to authenticated;
revoke all on function public.confirm_expiry_return(uuid, date, text, text) from public, anon;
