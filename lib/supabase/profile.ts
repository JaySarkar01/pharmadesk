import "server-only";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { UserRole } from "@/types";

export interface CurrentProfile {
  id: string;
  store_id: string;
  role: UserRole;
  full_name: string;
  email: string;
  store_name: string;
}

export async function getCurrentProfile(): Promise<CurrentProfile | null> {
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
    error: authErr,
  } = await supabase.auth.getUser();

  if (authErr || !user) {
    return null;
  }

  const { data: profile, error: profErr } = await supabase
    .from("profiles")
    .select("id, store_id, role, full_name, stores(name, status)")
    .eq("id", user.id)
    .maybeSingle();

  if (profErr || !profile) {
    return null;
  }

  const storeRelation = profile.stores as
    | { name?: string; status?: string }
    | { name?: string; status?: string }[]
    | null;
  const store = Array.isArray(storeRelation)
    ? storeRelation[0]
    : storeRelation;

  if (!store || store.status !== "active") {
    return null;
  }

  return {
    id: profile.id,
    store_id: profile.store_id,
    role: profile.role as UserRole,
    full_name: profile.full_name || user.email || "Store User",
    email: user.email || "",
    store_name: store.name || "Pharmacy Store",
  };
}
