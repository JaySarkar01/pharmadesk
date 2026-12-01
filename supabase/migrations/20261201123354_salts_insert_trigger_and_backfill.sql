-- Auto-sync trigger on product insert + set-based backfill of existing compositions

create or replace function public.trg_products_insert_sync_salts()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_part    record;
  v_salt_id uuid;
  v_norm    text;
begin
  if trim(coalesce(NEW.composition, '')) = '' then
    return NEW;
  end if;

  for v_part in
    select salt_name, strength, sort_order
    from private.parse_composition_parts(NEW.composition)
  loop
    v_norm := lower(trim(regexp_replace(v_part.salt_name, '\s+', ' ', 'g')));

    insert into public.salts (name)
    values (v_part.salt_name)
    on conflict (normalized_name) do nothing;

    select id into v_salt_id
    from public.salts
    where normalized_name = v_norm;

    insert into public.product_salts (
      store_id,
      product_id,
      salt_id,
      strength,
      sort_order
    )
    values (
      NEW.store_id,
      NEW.id,
      v_salt_id,
      v_part.strength,
      v_part.sort_order
    )
    on conflict (product_id, salt_id) do nothing;
  end loop;

  return NEW;
end;
$$;

create trigger products_sync_salts_after_insert
  after insert on public.products
  for each row
  execute function public.trg_products_insert_sync_salts();

insert into public.salts (name)
select distinct on (lower(parsed.salt_name)) parsed.salt_name
from public.products p
cross join lateral private.parse_composition_parts(p.composition) as parsed
where trim(coalesce(p.composition, '')) <> ''
order by lower(parsed.salt_name), parsed.sort_order asc
on conflict (normalized_name) do nothing;

insert into public.product_salts (store_id, product_id, salt_id, strength, sort_order)
select
  p.store_id,
  p.id,
  s.id,
  parsed.strength,
  parsed.sort_order
from public.products p
cross join lateral private.parse_composition_parts(p.composition) as parsed
join public.salts s
  on s.normalized_name = lower(trim(regexp_replace(parsed.salt_name, '\s+', ' ', 'g')))
where trim(coalesce(p.composition, '')) <> ''
on conflict (product_id, salt_id) do nothing;
