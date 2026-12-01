-- Add store contact & compliance details to public.stores so platform admin
-- can edit store information directly and invoices/receipts always show up-to-date details.

alter table public.stores
  add column if not exists owner_name text not null default '',
  add column if not exists mobile text not null default '',
  add column if not exists email text not null default '',
  add column if not exists address text not null default '',
  add column if not exists city text not null default '',
  add column if not exists state text not null default '',
  add column if not exists gstin text not null default '',
  add column if not exists drug_license_no text not null default '';

-- Backfill from approved shop_requests linked via admin_audit_log
update public.stores s
set
  owner_name      = coalesce(nullif(s.owner_name, ''), coalesce(sr.owner_name, '')),
  mobile          = coalesce(nullif(s.mobile, ''), coalesce(sr.mobile, '')),
  email           = coalesce(nullif(s.email, ''), coalesce(sr.email, '')),
  city            = coalesce(nullif(s.city, ''), coalesce(sr.city, '')),
  state           = coalesce(nullif(s.state, ''), coalesce(sr.state, '')),
  gstin           = coalesce(nullif(s.gstin, ''), coalesce(sr.gstin, '')),
  drug_license_no = coalesce(nullif(s.drug_license_no, ''), coalesce(sr.drug_license_no, ''))
from public.admin_audit_log aal
join public.shop_requests sr on sr.id = aal.target_id
where aal.action = 'shop_request_approved'
  and aal.metadata->>'store_id' = s.id::text;

-- Backfill owner_name from owner profiles when still blank
update public.stores s
set owner_name = coalesce(p.full_name, '')
from public.profiles p
where p.store_id = s.id
  and p.role = 'owner'
  and s.owner_name = ''
  and coalesce(p.full_name, '') <> '';
