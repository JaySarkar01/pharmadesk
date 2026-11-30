-- Row-Level Security (RLS) policies for PharmaDesk core tables.
-- Guarantees:
--   - Users only see their own store's rows.
--   - Suspended store users get zero data access.
--   - shop_requests has no public SELECT (anon/authenticated cannot read).
--   - admin_audit_log is inaccessible to anon/authenticated (service_role only).

-- Private schema for internal RLS helper functions (not exposed via PostgREST)
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

-- Returns the active store_id for the current authenticated user, or NULL if
-- the user has no profile or their store is suspended.
create or replace function private.current_active_store_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.store_id
  from public.profiles p
  join public.stores s on s.id = p.store_id
  where p.id = (select auth.uid())
    and s.status = 'active'
  limit 1;
$$;

-- Returns the role of the current authenticated user in an active store, or NULL.
create or replace function private.current_user_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select p.role
  from public.profiles p
  join public.stores s on s.id = p.store_id
  where p.id = (select auth.uid())
    and s.status = 'active'
  limit 1;
$$;

revoke all on function private.current_active_store_id() from public, anon;
grant execute on function private.current_active_store_id() to authenticated;

revoke all on function private.current_user_role() from public, anon;
grant execute on function private.current_user_role() to authenticated;

-- Enable RLS on all business/admin tables
alter table public.stores enable row level security;
alter table public.profiles enable row level security;
alter table public.shop_requests enable row level security;
alter table public.admin_audit_log enable row level security;

-- 1. stores policies
-- Active store members can read only their own store row.
-- Suspended store users get NULL from current_active_store_id(), so 0 rows.
create policy "stores_select_own_active"
  on public.stores
  for select
  to authenticated
  using (id = (select private.current_active_store_id()));

-- 2. profiles policies
-- Active store members can read profiles belonging to their own store only.
create policy "profiles_select_own_store"
  on public.profiles
  for select
  to authenticated
  using (store_id = (select private.current_active_store_id()));

-- Active store members can update only their own profile name, without changing store_id or role.
create policy "profiles_update_self_active"
  on public.profiles
  for update
  to authenticated
  using (
    id = (select auth.uid())
    and store_id = (select private.current_active_store_id())
  )
  with check (
    id = (select auth.uid())
    and store_id = (select private.current_active_store_id())
    and role = (select private.current_user_role())
  );

-- 3. shop_requests policies
-- No SELECT/UPDATE/DELETE policies for anon or authenticated:
-- public cannot read anyone's shop_requests.
-- Public visitors (anon/authenticated) may submit a pending request only.
create policy "shop_requests_insert_public"
  on public.shop_requests
  for insert
  to anon, authenticated
  with check (
    status = 'pending'
    and reject_reason is null
    and reviewed_at is null
  );

-- 4. admin_audit_log policies
-- RLS enabled with no anon/authenticated policies: service_role only.
