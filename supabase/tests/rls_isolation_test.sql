-- Pure SQL RLS isolation test (runs inside a transaction and rolls back).
-- Can be executed in Supabase SQL Editor or via psql.

begin;

do $$
declare
  v_store_a uuid := gen_random_uuid();
  v_store_b uuid := gen_random_uuid();
  v_user_a uuid := gen_random_uuid();
  v_user_b uuid := gen_random_uuid();
  v_count int;
begin
  -- Seed auth.users
  insert into auth.users (id, email)
  values
    (v_user_a, 'rls-a@example.test'),
    (v_user_b, 'rls-b@example.test');

  -- Seed stores
  insert into public.stores (id, name, status)
  values
    (v_store_a, 'RLS Test Store A', 'active'),
    (v_store_b, 'RLS Test Store B', 'active');

  -- Seed profiles
  insert into public.profiles (id, store_id, role, full_name)
  values
    (v_user_a, v_store_a, 'owner', 'Owner A'),
    (v_user_b, v_store_b, 'owner', 'Owner B');

  -- Seed shop_request
  insert into public.shop_requests (
    owner_name, shop_name, mobile, email, city, state, drug_license_no
  ) values (
    'Req Owner', 'Req Shop', '9876543210', 'req@example.test', 'Pune', 'MH', 'DL-123'
  );

  -- Impersonate User A
  perform set_config('request.jwt.claim.sub', v_user_a::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  execute 'set local role authenticated';

  -- Store A user sees only Store A
  select count(*) into v_count from public.stores;
  if v_count <> 1 then
    raise exception 'Expected Store A user to see 1 store, got %', v_count;
  end if;

  select count(*) into v_count from public.stores where id = v_store_b;
  if v_count <> 0 then
    raise exception 'Expected Store A user to see 0 rows for Store B, got %', v_count;
  end if;

  select count(*) into v_count from public.profiles where store_id = v_store_b;
  if v_count <> 0 then
    raise exception 'Expected Store A user to see 0 profiles for Store B, got %', v_count;
  end if;

  -- shop_requests has no SELECT for authenticated
  select count(*) into v_count from public.shop_requests;
  if v_count <> 0 then
    raise exception 'Expected 0 shop_requests visible to authenticated, got %', v_count;
  end if;

  -- Suspend Store A as postgres, then re-check as User A
  execute 'reset role';
  update public.stores set status = 'suspended' where id = v_store_a;
  execute 'set local role authenticated';

  select count(*) into v_count from public.stores;
  if v_count <> 0 then
    raise exception 'Expected suspended Store A user to see 0 stores, got %', v_count;
  end if;

  select count(*) into v_count from public.profiles;
  if v_count <> 0 then
    raise exception 'Expected suspended Store A user to see 0 profiles, got %', v_count;
  end if;
end $$;

rollback;
