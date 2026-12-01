-- Composition text parser and get_alternatives(product_id) RPC

create or replace function private.parse_composition_parts(
  p_composition text
)
returns table (
  salt_name  text,
  strength   text,
  sort_order integer
)
language sql
immutable
set search_path = ''
as $$
  with raw_tokens as (
    select
      t.ord::integer - 1 as ord0,
      trim(regexp_replace(t.tok, '\s+', ' ', 'g')) as raw_tok
    from regexp_split_to_table(coalesce(p_composition, ''), '\s*\+\s*') with ordinality as t(tok, ord)
    where trim(t.tok) <> ''
  ),
  matched as (
    select
      ord0,
      raw_tok,
      regexp_match(
        raw_tok,
        '([0-9]+(?:\.[0-9]+)?\s*(?:mcg|µg|ug|mg|gm|ml|iu|g|l|%)(?:\s*/\s*[0-9]*(?:\.[0-9]+)?\s*(?:ml|g|l))?)',
        'i'
      ) as m
    from raw_tokens
  ),
  cleaned as (
    select
      ord0,
      trim(both ' ,-/+' from regexp_replace(
        regexp_replace(
          case
            when m is not null then regexp_replace(
              raw_tok,
              '([0-9]+(?:\.[0-9]+)?\s*(?:mcg|µg|ug|mg|gm|ml|iu|g|l|%)(?:\s*/\s*[0-9]*(?:\.[0-9]+)?\s*(?:ml|g|l))?)',
              ' ',
              'i'
            )
            else raw_tok
          end,
          '(\y(IP|BP|USP|NF|SR|ER|CR|DR|XR|MR|PR|LA|MD|DT|Gastro-Resistant|Sustained-Release|Extended-Release)\y|w/w|w/v|v/v)',
          ' ',
          'gi'
        ),
        '\s+', ' ', 'g'
      )) as raw_name,
      case
        when m is not null then
          regexp_replace(
            regexp_replace(trim(m[1]), '\s+', ' ', 'g'),
            '\s+(mcg|µg|ug|mg|gm|ml|g|l|%)',
            '\1',
            'gi'
          )
        else ''
      end as strength
    from matched
  ),
  normalized_vitamins as (
    select
      ord0,
      case
        when raw_name ~* '^B[0-9]+$' and p_composition ~* '\yVitamin\y'
          then 'Vitamin ' || upper(raw_name)
        else raw_name
      end as salt_name,
      strength
    from cleaned
    where raw_name <> ''
  ),
  deduped as (
    select
      salt_name,
      strength,
      min(ord0) as first_ord
    from normalized_vitamins
    group by lower(salt_name), salt_name, strength
  ),
  unique_by_norm as (
    select distinct on (lower(salt_name))
      salt_name,
      strength,
      first_ord
    from deduped
    order by lower(salt_name), first_ord asc
  )
  select
    salt_name,
    strength,
    (row_number() over (order by first_ord asc) - 1)::integer as sort_order
  from unique_by_norm
  order by first_ord asc;
$$;

create or replace function public.get_alternatives(
  p_product_id uuid
)
returns table (
  id                    uuid,
  name                  text,
  company               text,
  composition           text,
  pack_size             integer,
  unit                  text,
  hsn_code              text,
  gst_percent           numeric,
  rack                  text,
  schedule              text,
  mrp                   numeric,
  purchase_rate         numeric,
  price_per_tablet      numeric,
  total_available_stock integer,
  nearest_expiry        date,
  margin_percent        numeric,
  is_in_stock           boolean
)
language sql
stable
security invoker
set search_path = ''
as $$
  with ctx as (
    select
      (select private.current_active_store_id()) as store_id,
      (now() at time zone 'Asia/Kolkata')::date as today_ist
  ),
  target_salts as (
    select
      ps.salt_id,
      ps.normalized_strength,
      count(*) over () as salt_count
    from public.product_salts ps
    join public.products tp on tp.id = ps.product_id
    join ctx on tp.store_id = ctx.store_id
    where ps.product_id = p_product_id
  ),
  matching_products as (
    select p.*
    from public.products p
    join ctx on p.store_id = ctx.store_id
    join public.product_salts ps on ps.product_id = p.id
    left join target_salts ts
      on ts.salt_id = ps.salt_id
     and ts.normalized_strength = ps.normalized_strength
    where p.id <> p_product_id
      and p.is_active = true
      and exists (select 1 from target_salts)
    group by p.id
    having count(*) = max(ts.salt_count)
       and count(ts.salt_id) = max(ts.salt_count)
       and count(*) > 0
  ),
  stock_summary as (
    select
      b.product_id,
      coalesce(sum(b.qty_available), 0)::integer as total_available_stock,
      min(b.expiry_date) as nearest_expiry
    from public.batches b
    join ctx on b.store_id = ctx.store_id
    join matching_products mp on mp.id = b.product_id
    where b.is_active = true
      and b.qty_available > 0
      and b.expiry_date >= ctx.today_ist
    group by b.product_id
  ),
  rep_batch as (
    select distinct on (b.product_id)
      b.product_id,
      b.mrp,
      b.purchase_rate
    from public.batches b
    join ctx on b.store_id = ctx.store_id
    join matching_products mp on mp.id = b.product_id
    where b.is_active = true
    order by
      b.product_id,
      (b.qty_available > 0 and b.expiry_date >= ctx.today_ist) desc,
      case
        when b.qty_available > 0 and b.expiry_date >= ctx.today_ist then b.expiry_date
      end asc nulls last,
      b.created_at desc
  )
  select
    mp.id,
    mp.name,
    mp.company,
    mp.composition,
    mp.pack_size,
    mp.unit,
    mp.hsn_code,
    mp.gst_percent,
    mp.rack,
    mp.schedule,
    rb.mrp,
    rb.purchase_rate,
    case
      when rb.mrp is not null and mp.pack_size > 0
        then round((rb.mrp / mp.pack_size)::numeric, 2)
      else null
    end as price_per_tablet,
    coalesce(ss.total_available_stock, 0)::integer as total_available_stock,
    ss.nearest_expiry,
    case
      when rb.mrp is not null and rb.mrp > 0 and rb.purchase_rate is not null
        then round((((rb.mrp - rb.purchase_rate) / rb.mrp) * 100.0)::numeric, 2)
      else null
    end as margin_percent,
    coalesce(ss.total_available_stock, 0) > 0 as is_in_stock
  from matching_products mp
  left join stock_summary ss on ss.product_id = mp.id
  left join rep_batch rb on rb.product_id = mp.id
  order by
    (coalesce(ss.total_available_stock, 0) > 0) desc,
    case
      when rb.mrp is not null and mp.pack_size > 0
        then (rb.mrp / mp.pack_size)
      else null
    end asc nulls last,
    rb.mrp asc nulls last,
    mp.name asc;
$$;

grant execute on function public.get_alternatives(uuid) to authenticated;
revoke all on function public.get_alternatives(uuid) from public, anon;
