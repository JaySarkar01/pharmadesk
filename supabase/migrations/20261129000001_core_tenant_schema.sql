-- Core multi-tenant tables for PharmaDesk:
--   1. stores
--   2. profiles (linked to auth.users, store_id, role)
--   3. shop_requests (public onboarding requests)
--   4. admin_audit_log (platform admin actions)

create extension if not exists pgcrypto;

-- Shared updated_at trigger function
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 1. Stores (tenants)
create table if not exists public.stores (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  status text not null default 'active' check (status in ('active', 'suspended')),
  plan text not null default 'starter',
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists stores_status_idx on public.stores (status);

create trigger stores_set_updated_at
  before update on public.stores
  for each row
  execute function public.set_updated_at();

-- 2. Profiles (store users linked to auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  store_id uuid not null references public.stores(id) on delete cascade,
  role text not null check (role in ('owner', 'pharmacist', 'cashier')),
  full_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists profiles_store_id_idx on public.profiles (store_id);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row
  execute function public.set_updated_at();

-- 3. Shop Requests (onboarding queue)
create table if not exists public.shop_requests (
  id uuid primary key default gen_random_uuid(),
  owner_name text not null,
  shop_name text not null,
  mobile text not null,
  email text not null,
  city text not null,
  state text not null,
  gstin text,
  drug_license_no text not null,
  message text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reject_reason text,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);

create index if not exists shop_requests_status_created_idx
  on public.shop_requests (status, created_at desc);

-- 4. Admin Audit Log
create table if not exists public.admin_audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid references auth.users(id) on delete set null,
  actor_email text,
  action text not null,
  target_type text not null,
  target_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists admin_audit_log_created_idx
  on public.admin_audit_log (created_at desc);

create index if not exists admin_audit_log_target_idx
  on public.admin_audit_log (target_type, target_id);
