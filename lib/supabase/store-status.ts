import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

export type UserStoreStatus = "active" | "suspended" | "none";

/**
 * Resolves the tenant store status for an authenticated user.
 * Uses the server-only admin client so suspended stores can be distinguished
 * from users with no store (since RLS returns 0 rows for suspended stores).
 */
export async function getUserStoreStatus(
  userId: string
): Promise<UserStoreStatus> {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return "none";
  }

  const admin = createAdminClient();
  const { data: profile, error } = await admin
    .from("profiles")
    .select("store_id, stores(status)")
    .eq("id", userId)
    .maybeSingle();

  if (error || !profile || !profile.store_id) {
    return "none";
  }

  const storeRelation = profile.stores as
    | { status?: string }
    | { status?: string }[]
    | null;
  const status = Array.isArray(storeRelation)
    ? storeRelation[0]?.status
    : storeRelation?.status;

  if (status === "active") return "active";
  if (status === "suspended") return "suspended";
  return "none";
}

export function getPostLoginRedirect(status: UserStoreStatus): string {
  switch (status) {
    case "active":
      return "/dashboard";
    case "suspended":
      return "/account-suspended";
    case "none":
    default:
      return "/request-access";
  }
}
