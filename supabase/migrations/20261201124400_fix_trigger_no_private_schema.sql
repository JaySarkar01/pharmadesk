-- Inline composition parser inside trg_products_insert_sync_salts so inserts work
-- under authenticated/service_role without requiring USAGE on private schema.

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
    with raw_tokens as (
      select
        t.ord::integer - 1 as ord0,
        trim(regexp_replace(t.tok, '\s+', ' ', 'g')) as raw_tok
      from regexp_split_to_table(coalesce(NEW.composition, ''), '\s*\+\s*') with ordinality as t(tok, ord)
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
          when raw_name ~* '^B[0-9]+$' and NEW.composition ~* '\yVitamin\y'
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
    order by first_ord asc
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
