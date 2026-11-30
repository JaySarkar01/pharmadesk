import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

export async function logAdminAuditEvent(params: {
  actorEmail?: string | null;
  action: string;
  targetType: string;
  targetId?: string | null;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return;
  }

  try {
    const supabase = createAdminClient();
    const { error } = await supabase.from("admin_audit_log").insert({
      actor_user_id: null,
      actor_email: params.actorEmail ?? null,
      action: params.action,
      target_type: params.targetType,
      target_id: params.targetId ?? null,
      metadata: params.metadata ?? {},
    });

    if (error) {
      console.error("Failed to write admin_audit_log:", error.message);
    }
  } catch (err) {
    console.error("admin_audit_log error:", err);
  }
}
