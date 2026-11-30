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
export interface StoreRow {
  id: string;
  name: string;
  status: string;
  plan: string;
  approved_at: string | null;
  created_at: string;
  updated_at: string;
  owner_email?: string;
}

export async function getStores(search?: string): Promise<StoreRow[]> {
  const supabase = createAdminClient();
  let query = supabase
    .from("stores")
    .select("*")
    .order("created_at", { ascending: false });

  if (search && search.trim().length > 0) {
    query = query.ilike("name", `%${search.trim()}%`);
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
    .select("store_id, id")
    .in("store_id", storeIds)
    .eq("role", "owner");

  const ownerUserIds = (profiles ?? []).reduce(
    (acc, p) => {
      if (!acc[p.store_id]) acc[p.store_id] = p.id;
      return acc;
    },
    {} as Record<string, string>
  );

  const userIds = Object.values(ownerUserIds);
  const emailMap: Record<string, string> = {};

  if (userIds.length > 0) {
    const {
      data: { users },
    } = await supabase.auth.admin.listUsers({ perPage: 1000 });

    for (const u of users ?? []) {
      if (userIds.includes(u.id) && u.email) {
        emailMap[u.id] = u.email;
      }
    }
  }

  return stores.map((s) => ({
    ...(s as StoreRow),
    owner_email: ownerUserIds[s.id]
      ? emailMap[ownerUserIds[s.id]] ?? undefined
      : undefined,
  }));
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
