import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

// ── Dashboard Stats ──
export interface AdminDashboardStats {
  totalShops: number;
  pendingRequests: number;
  activeShops: number;
  suspendedShops: number;
}

export async function getAdminDashboardStats(): Promise<AdminDashboardStats> {
  const supabase = createAdminClient();

  const [storesRes, pendingRes] = await Promise.all([
    supabase.from("stores").select("status"),
    supabase
      .from("shop_requests")
      .select("id", { count: "exact", head: true })
      .eq("status", "pending"),
  ]);

  const stores = storesRes.data ?? [];
  const active = stores.filter((s) => s.status === "active").length;
  const suspended = stores.filter((s) => s.status === "suspended").length;

  return {
    totalShops: stores.length,
    pendingRequests: pendingRes.count ?? 0,
    activeShops: active,
    suspendedShops: suspended,
  };
}

// ── Shop Requests ──
export interface ShopRequestRow {
  id: string;
  owner_name: string;
  shop_name: string;
  mobile: string;
  email: string;
  city: string;
  state: string;
  gstin: string | null;
  drug_license_no: string;
  message: string | null;
  status: "pending" | "approved" | "rejected";
  reject_reason: string | null;
  created_at: string;
  reviewed_at: string | null;
}

export async function getShopRequests(
  status?: string
): Promise<ShopRequestRow[]> {
  const supabase = createAdminClient();
  let query = supabase
    .from("shop_requests")
    .select("*")
    .order("created_at", { ascending: false });

  if (status && status !== "all") {
    query = query.eq("status", status);
  }

  const { data, error } = await query;
  if (error) {
    console.error("getShopRequests error:", error.message);
    return [];
  }
  return (data ?? []) as ShopRequestRow[];
}

// ── Stores (Shops) ──
export interface StoreUserRow {
  id: string;
  full_name: string;
  email: string;
  role: "owner" | "pharmacist" | "cashier";
}

export interface StoreRow {
  id: string;
  name: string;
  status: string;
  plan: string;
  owner_name: string;
  mobile: string;
  email: string;
  address: string;
  city: string;
  state: string;
  gstin: string;
  drug_license_no: string;
  approved_at: string | null;
  created_at: string;
  updated_at: string;
  owner_email?: string;
  users: StoreUserRow[];
}

export async function getStores(search?: string): Promise<StoreRow[]> {
  const supabase = createAdminClient();
  let query = supabase
    .from("stores")
    .select("*")
    .order("created_at", { ascending: false });

  if (search && search.trim().length > 0) {
    const q = search.trim().replace(/[%_\\]/g, "\\$&");
    query = query.or(
      `name.ilike.%${q}%,city.ilike.%${q}%,mobile.ilike.%${q}%,owner_name.ilike.%${q}%`
    );
  }

  const { data: stores, error } = await query;
  if (error) {
    console.error("getStores error:", error.message);
    return [];
  }

  if (!stores || stores.length === 0) return [];

  const storeIds = stores.map((s) => s.id);
  const { data: profiles } = await supabase
    .from("profiles")
    .select("id, store_id, role, full_name")
    .in("store_id", storeIds)
    .order("created_at", { ascending: true });

  const allUserIds = new Set((profiles ?? []).map((p) => p.id));
  const emailMap: Record<string, string> = {};

  if (allUserIds.size > 0) {
    const {
      data: { users },
    } = await supabase.auth.admin.listUsers({ perPage: 1000 });

    for (const u of users ?? []) {
      if (allUserIds.has(u.id) && u.email) {
        emailMap[u.id] = u.email;
      }
    }
  }

  const usersByStore = new Map<string, StoreUserRow[]>();
  const ownerEmailByStore = new Map<string, string>();

  for (const p of profiles ?? []) {
    const email = emailMap[p.id] ?? "";
    const row: StoreUserRow = {
      id: p.id,
      full_name: p.full_name || email || "Store User",
      email,
      role: p.role as "owner" | "pharmacist" | "cashier",
    };
    const list = usersByStore.get(p.store_id) ?? [];
    list.push(row);
    usersByStore.set(p.store_id, list);

    if (p.role === "owner" && !ownerEmailByStore.has(p.store_id) && email) {
      ownerEmailByStore.set(p.store_id, email);
    }
  }

  const ROLE_ORDER: Record<StoreUserRow["role"], number> = {
    owner: 0,
    pharmacist: 1,
    cashier: 2,
  };

  return stores.map((s) => {
    const storeUsers = (usersByStore.get(s.id) ?? []).sort(
      (a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role]
    );
    return {
      id: String(s.id),
      name: String(s.name),
      status: String(s.status),
      plan: String(s.plan),
      owner_name: String(s.owner_name ?? ""),
      mobile: String(s.mobile ?? ""),
      email: String(s.email ?? ""),
      address: String(s.address ?? ""),
      city: String(s.city ?? ""),
      state: String(s.state ?? ""),
      gstin: String(s.gstin ?? ""),
      drug_license_no: String(s.drug_license_no ?? ""),
      approved_at: s.approved_at ? String(s.approved_at) : null,
      created_at: String(s.created_at),
      updated_at: String(s.updated_at),
      owner_email: ownerEmailByStore.get(s.id) || String(s.email ?? "") || undefined,
      users: storeUsers,
    };
  });
}

// ── Audit Log ──
export interface AuditLogRow {
  id: string;
  actor_user_id: string | null;
  actor_email: string | null;
  action: string;
  target_type: string;
  target_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export async function getAuditLogs(limit = 100): Promise<AuditLogRow[]> {
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("admin_audit_log")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    console.error("getAuditLogs error:", error.message);
    return [];
  }
  return (data ?? []) as AuditLogRow[];
}
