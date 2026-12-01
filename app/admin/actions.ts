"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { logAdminAuditEvent } from "@/lib/admin/audit";
import {
  ADMIN_SESSION_COOKIE,
  verifyAdminSessionToken,
} from "@/lib/admin/session";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  type AdminResetPasswordInput,
  adminResetPasswordSchema,
  type UpdateStoreInfoInput,
  updateStoreInfoSchema,
} from "@/lib/validations/admin-store";

async function requireAdminSession() {
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_SESSION_COOKIE)?.value;
  return verifyAdminSessionToken(token);
}

export interface AdminActionResult {
  ok: boolean;
  error?: string;
  message?: string;
  tempPassword?: string;
  resetLink?: string;
}

// ── Approve a shop request ──
export async function approveShopRequestAction(
  requestId: string
): Promise<AdminActionResult> {
  const session = await requireAdminSession();
  if (!session) {
    return { ok: false, error: "Unauthorized: admin session required." };
  }

  const supabase = createAdminClient();

  const { data: req, error: fetchErr } = await supabase
    .from("shop_requests")
    .select("*")
    .eq("id", requestId)
    .single();

  if (fetchErr || !req) {
    return { ok: false, error: "Shop request not found." };
  }

  if (req.status !== "pending") {
    return {
      ok: false,
      error: `This request is already ${req.status}.`,
    };
  }

  // Create the store
  const { data: store, error: storeErr } = await supabase
    .from("stores")
    .insert({
      name: req.shop_name,
      status: "active",
      plan: "starter",
      owner_name: req.owner_name ?? "",
      mobile: req.mobile ?? "",
      email: req.email ?? "",
      city: req.city ?? "",
      state: req.state ?? "",
      gstin: req.gstin ?? "",
      drug_license_no: req.drug_license_no ?? "",
      approved_at: new Date().toISOString(),
    })
    .select("id")
    .single();

  if (storeErr || !store) {
    return {
      ok: false,
      error: `Failed to create store: ${storeErr?.message ?? "unknown"}`,
    };
  }

  // Generate a temporary password for the owner
  const tempPassword =
    crypto.randomBytes(4).toString("hex").toUpperCase() + "!1a";

  // Create auth user
  const { data: authUser, error: authErr } =
    await supabase.auth.admin.createUser({
      email: req.email,
      password: tempPassword,
      email_confirm: true,
      user_metadata: {
        full_name: req.owner_name,
        store_id: store.id,
      },
    });

  if (authErr || !authUser.user) {
    // Clean up the store we just created
    await supabase.from("stores").delete().eq("id", store.id);
    return {
      ok: false,
      error: `Failed to create auth user: ${authErr?.message ?? "unknown"}`,
    };
  }

  // Create profile
  const { error: profileErr } = await supabase.from("profiles").insert({
    id: authUser.user.id,
    store_id: store.id,
    role: "owner",
    full_name: req.owner_name,
  });

  if (profileErr) {
    // Clean up
    await supabase.auth.admin.deleteUser(authUser.user.id);
    await supabase.from("stores").delete().eq("id", store.id);
    return {
      ok: false,
      error: `Failed to create profile: ${profileErr.message}`,
    };
  }

  // Mark request as approved
  const { error: updateErr } = await supabase
    .from("shop_requests")
    .update({
      status: "approved",
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", requestId);

  if (updateErr) {
    return {
      ok: false,
      error: `Store created but failed to update request status: ${updateErr.message}`,
    };
  }

  await logAdminAuditEvent({
    actorEmail: session.sub,
    action: "shop_request_approved",
    targetType: "shop_request",
    targetId: requestId,
    metadata: {
      store_id: store.id,
      owner_email: req.email,
      shop_name: req.shop_name,
    },
  });

  revalidatePath("/admin", "layout");
  return {
    ok: true,
    message: `Store "${req.shop_name}" created. Owner: ${req.email}`,
    tempPassword,
  };
}

// ── Reject a shop request ──
export async function rejectShopRequestAction(
  requestId: string,
  reason: string
): Promise<AdminActionResult> {
  const session = await requireAdminSession();
  if (!session) {
    return { ok: false, error: "Unauthorized: admin session required." };
  }

  if (!reason || reason.trim().length < 3) {
    return { ok: false, error: "Please provide a rejection reason." };
  }

  const supabase = createAdminClient();

  const { data: req, error: fetchErr } = await supabase
    .from("shop_requests")
    .select("id, status, shop_name, email")
    .eq("id", requestId)
    .single();

  if (fetchErr || !req) {
    return { ok: false, error: "Shop request not found." };
  }

  if (req.status !== "pending") {
    return {
      ok: false,
      error: `This request is already ${req.status}.`,
    };
  }

  const { error: updateErr } = await supabase
    .from("shop_requests")
    .update({
      status: "rejected",
      reject_reason: reason.trim(),
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", requestId);

  if (updateErr) {
    return { ok: false, error: updateErr.message };
  }

  await logAdminAuditEvent({
    actorEmail: session.sub,
    action: "shop_request_rejected",
    targetType: "shop_request",
    targetId: requestId,
    metadata: {
      shop_name: req.shop_name,
      email: req.email,
      reason: reason.trim(),
    },
  });

  revalidatePath("/admin", "layout");
  return { ok: true, message: `Request for "${req.shop_name}" rejected.` };
}

// ── Suspend Store ──
export async function suspendStoreAction(
  storeId: string
): Promise<AdminActionResult> {
  const session = await requireAdminSession();
  if (!session) {
    return { ok: false, error: "Unauthorized: admin session required." };
  }

  const supabase = createAdminClient();

  const { error } = await supabase
    .from("stores")
    .update({ status: "suspended" })
    .eq("id", storeId);

  if (error) return { ok: false, error: error.message };

  await logAdminAuditEvent({
    actorEmail: session.sub,
    action: "store_suspended",
    targetType: "store",
    targetId: storeId,
  });

  revalidatePath("/admin", "layout");
  return { ok: true, message: "Store suspended." };
}

// ── Reactivate Store ──
export async function reactivateStoreAction(
  storeId: string
): Promise<AdminActionResult> {
  const session = await requireAdminSession();
  if (!session) {
    return { ok: false, error: "Unauthorized: admin session required." };
  }

  const supabase = createAdminClient();

  const { error } = await supabase
    .from("stores")
    .update({ status: "active" })
    .eq("id", storeId);

  if (error) return { ok: false, error: error.message };

  await logAdminAuditEvent({
    actorEmail: session.sub,
    action: "store_reactivated",
    targetType: "store",
    targetId: storeId,
  });

  revalidatePath("/admin", "layout");
  return { ok: true, message: "Store reactivated." };
}

// ── Reset Owner Password ──
export async function resetOwnerPasswordAction(
  storeId: string
): Promise<AdminActionResult> {
  const session = await requireAdminSession();
  if (!session) {
    return { ok: false, error: "Unauthorized: admin session required." };
  }

  const supabase = createAdminClient();

  const { data: profile, error: profErr } = await supabase
    .from("profiles")
    .select("id")
    .eq("store_id", storeId)
    .eq("role", "owner")
    .limit(1)
    .maybeSingle();

  if (profErr || !profile) {
    return { ok: false, error: "No owner profile found for this store." };
  }

  const newPassword =
    crypto.randomBytes(4).toString("hex").toUpperCase() + "!1a";

  const { error: resetErr } = await supabase.auth.admin.updateUserById(
    profile.id,
    { password: newPassword }
  );

  if (resetErr) {
    return { ok: false, error: `Password reset failed: ${resetErr.message}` };
  }

  await logAdminAuditEvent({
    actorEmail: session.sub,
    action: "owner_password_reset",
    targetType: "store",
    targetId: storeId,
    metadata: { owner_user_id: profile.id },
  });

  revalidatePath("/admin", "layout");
  return {
    ok: true,
    message: "Owner password has been reset.",
    tempPassword: newPassword,
  };
}

// ── Soft-Delete Store ──
export async function softDeleteStoreAction(
  storeId: string
): Promise<AdminActionResult> {
  const session = await requireAdminSession();
  if (!session) {
    return { ok: false, error: "Unauthorized: admin session required." };
  }

  const supabase = createAdminClient();

  const { error: delErr } = await supabase
    .from("stores")
    .update({ status: "suspended", plan: "deleted" })
    .eq("id", storeId);

  if (delErr) {
    return { ok: false, error: delErr.message };
  }

  await logAdminAuditEvent({
    actorEmail: session.sub,
    action: "store_soft_deleted",
    targetType: "store",
    targetId: storeId,
  });

  revalidatePath("/admin", "layout");
  return { ok: true, message: "Store soft-deleted (suspended with plan=deleted)." };
}

// ── Edit Store Information ──
export async function updateStoreInfoAction(
  rawInput: UpdateStoreInfoInput
): Promise<AdminActionResult> {
  const session = await requireAdminSession();
  if (!session) {
    return { ok: false, error: "Unauthorized: admin session required." };
  }

  const parsed = updateStoreInfoSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid store information.",
    };
  }

  const data = parsed.data;
  const supabase = createAdminClient();

  const { data: existing, error: fetchErr } = await supabase
    .from("stores")
    .select("id, name")
    .eq("id", data.storeId)
    .maybeSingle();

  if (fetchErr || !existing) {
    return { ok: false, error: "Store not found." };
  }

  const { error: updateErr } = await supabase
    .from("stores")
    .update({
      name: data.name,
      plan: data.plan,
      owner_name: data.owner_name,
      mobile: data.mobile,
      email: data.email,
      address: data.address,
      city: data.city,
      state: data.state,
      gstin: data.gstin,
      drug_license_no: data.drug_license_no,
    })
    .eq("id", data.storeId);

  if (updateErr) {
    return { ok: false, error: `Failed to update store: ${updateErr.message}` };
  }

  if (data.owner_name) {
    await supabase
      .from("profiles")
      .update({ full_name: data.owner_name })
      .eq("store_id", data.storeId)
      .eq("role", "owner");
  }

  await logAdminAuditEvent({
    actorEmail: session.sub,
    action: "store_info_updated",
    targetType: "store",
    targetId: data.storeId,
    metadata: {
      previous_name: existing.name,
      name: data.name,
      plan: data.plan,
      city: data.city,
      state: data.state,
      gstin: data.gstin,
      drug_license_no: data.drug_license_no,
    },
  });

  revalidatePath("/admin", "layout");
  revalidatePath("/dashboard", "layout");
  return {
    ok: true,
    message: `Store "${data.name}" details updated.`,
  };
}

// ── Reset Store User Password (Generate / Custom / Recovery Link) ──
export async function resetStoreUserPasswordAction(
  rawInput: AdminResetPasswordInput
): Promise<AdminActionResult> {
  const session = await requireAdminSession();
  if (!session) {
    return { ok: false, error: "Unauthorized: admin session required." };
  }

  const parsed = adminResetPasswordSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid password reset request.",
    };
  }

  const { storeId, userId, mode, customPassword } = parsed.data;
  const supabase = createAdminClient();

  const { data: profile, error: profErr } = await supabase
    .from("profiles")
    .select("id, role, full_name")
    .eq("id", userId)
    .eq("store_id", storeId)
    .maybeSingle();

  if (profErr || !profile) {
    return { ok: false, error: "Selected user does not belong to this store." };
  }

  const { data: userLookup, error: userErr } =
    await supabase.auth.admin.getUserById(userId);
  if (userErr || !userLookup.user) {
    return { ok: false, error: "Auth user record not found." };
  }

  const targetEmail = userLookup.user.email ?? "";

  if (mode === "recovery_link") {
    if (!targetEmail) {
      return {
        ok: false,
        error: "User has no email address to generate a recovery link.",
      };
    }

    const h = await headers();
    const proto = h.get("x-forwarded-proto") ?? "http";
    const host = h.get("x-forwarded-host") ?? h.get("host");
    const origin = host
      ? `${proto}://${host}`
      : (process.env.NEXT_PUBLIC_APP_URL ??
          process.env.NEXT_PUBLIC_SITE_URL ??
          "http://localhost:3000");

    const { data: linkData, error: linkErr } =
      await supabase.auth.admin.generateLink({
        type: "recovery",
        email: targetEmail,
        options: {
          redirectTo: `${origin}/auth/callback?next=/reset-password`,
        },
      });

    if (linkErr || !linkData?.properties?.action_link) {
      return {
        ok: false,
        error: `Failed to generate reset link: ${linkErr?.message ?? "unknown"}`,
      };
    }

    await logAdminAuditEvent({
      actorEmail: session.sub,
      action: "store_user_password_reset_link",
      targetType: "store",
      targetId: storeId,
      metadata: {
        user_id: userId,
        user_role: profile.role,
        user_email: targetEmail,
      },
    });

    revalidatePath("/admin", "layout");
    return {
      ok: true,
      message: `One-time password reset link generated for ${targetEmail} (${profile.role}).`,
      resetLink: linkData.properties.action_link,
    };
  }

  const finalPassword =
    mode === "custom"
      ? String(customPassword)
      : crypto.randomBytes(5).toString("hex").toUpperCase() + "!1a";

  const { error: resetErr } = await supabase.auth.admin.updateUserById(userId, {
    password: finalPassword,
  });

  if (resetErr) {
    return {
      ok: false,
      error: `Password reset failed: ${resetErr.message}`,
    };
  }

  await logAdminAuditEvent({
    actorEmail: session.sub,
    action: "store_user_password_reset",
    targetType: "store",
    targetId: storeId,
    metadata: {
      user_id: userId,
      user_role: profile.role,
      user_email: targetEmail,
      mode,
    },
  });

  revalidatePath("/admin", "layout");
  return {
    ok: true,
    message:
      mode === "custom"
        ? `Password updated for ${targetEmail || profile.full_name || "store user"} (${profile.role}).`
        : `Temporary password generated for ${targetEmail || profile.full_name || "store user"} (${profile.role}).`,
    tempPassword: mode === "generate" ? finalPassword : undefined,
  };
}
