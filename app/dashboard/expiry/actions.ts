"use server";

import { revalidatePath } from "next/cache";
import { getCurrentProfile } from "@/lib/supabase/profile";
import { createClient } from "@/lib/supabase/server";

export interface ExpiryActionResult {
  ok: boolean;
  error?: string;
  message?: string;
  data?: Record<string, unknown>;
}

function revalidateExpirySurface() {
  revalidatePath("/dashboard", "layout");
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/expiry");
  revalidatePath("/dashboard/stock");
  revalidatePath("/dashboard/billing");
  revalidatePath("/dashboard/returns");
  revalidatePath("/dashboard/suppliers");
  revalidatePath("/dashboard/purchases");
  revalidatePath("/dashboard/cashbook");
  revalidatePath("/dashboard/reports");
}

export async function runExpiryAlertsNowAction(): Promise<ExpiryActionResult> {
  const profile = await getCurrentProfile();
  if (!profile) {
    return { ok: false, error: "Session expired. Please sign in again." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("run_expiry_alerts");

  if (error) {
    return { ok: false, error: error.message };
  }

  const resObj = (data ?? {}) as Record<string, unknown>;
  const created = Number(resObj.created_count ?? 0);
  const updated = Number(resObj.updated_count ?? 0);
  const unread = Number(resObj.unread_count ?? 0);

  revalidateExpirySurface();

  return {
    ok: true,
    data: resObj,
    message: `Alert check complete: ${created} new, ${updated} updated (${unread} unread).`,
  };
}

export async function markExpiryAlertReadAction(
  alertId: string
): Promise<ExpiryActionResult> {
  const profile = await getCurrentProfile();
  if (!profile) {
    return { ok: false, error: "Session expired. Please sign in again." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("expiry_alerts")
    .update({
      is_read: true,
      read_at: new Date().toISOString(),
    })
    .eq("id", alertId)
    .eq("store_id", profile.store_id);

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidateExpirySurface();
  return { ok: true };
}

export async function markAllExpiryAlertsReadAction(): Promise<ExpiryActionResult> {
  const profile = await getCurrentProfile();
  if (!profile) {
    return { ok: false, error: "Session expired. Please sign in again." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("expiry_alerts")
    .update({
      is_read: true,
      read_at: new Date().toISOString(),
    })
    .eq("store_id", profile.store_id)
    .eq("is_read", false);

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidateExpirySurface();
  return { ok: true, message: "All expiry alerts marked as read." };
}

export async function writeOffExpiredBatchAction(
  batchId: string,
  reason: string
): Promise<ExpiryActionResult> {
  const profile = await getCurrentProfile();
  if (!profile) {
    return { ok: false, error: "Session expired. Please sign in again." };
  }
  if (profile.role !== "owner" && profile.role !== "pharmacist") {
    return {
      ok: false,
      error: "Only owners and pharmacists can write off expired stock.",
    };
  }

  const trimmedReason = reason.trim() || "Expired batch write-off";
  if (trimmedReason.length < 2) {
    return { ok: false, error: "Please provide a write-off reason." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("write_off_expired_batch", {
    p_batch_id: batchId,
    p_reason: trimmedReason,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidateExpirySurface();
  return {
    ok: true,
    data: (data ?? {}) as Record<string, unknown>,
    message: "Expired stock written off and logged to adjustment audit trail.",
  };
}

export async function createExpiryReturnAction(input: {
  supplier_id: string;
  status?: "draft" | "sent";
  notes?: string;
  items: Array<{ purchase_item_id: string; qty_base_units: number }>;
}): Promise<ExpiryActionResult> {
  const profile = await getCurrentProfile();
  if (!profile) {
    return { ok: false, error: "Session expired. Please sign in again." };
  }
  if (profile.role !== "owner" && profile.role !== "pharmacist") {
    return {
      ok: false,
      error: "Only owners and pharmacists can create expiry return notes.",
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_expiry_return", {
    p_supplier_id: input.supplier_id,
    p_status: input.status ?? "sent",
    p_notes: (input.notes ?? "").trim(),
    p_items: input.items,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  const resObj = (data ?? {}) as Record<string, unknown>;
  revalidateExpirySurface();

  return {
    ok: true,
    data: resObj,
    message: `Expiry return note ${resObj.return_note_no ?? ""} created (${resObj.status ?? "sent"}).`,
  };
}

export async function updateExpiryReturnStatusAction(
  expiryReturnId: string,
  status: "sent" | "cancelled"
): Promise<ExpiryActionResult> {
  const profile = await getCurrentProfile();
  if (!profile) {
    return { ok: false, error: "Session expired. Please sign in again." };
  }
  if (profile.role !== "owner" && profile.role !== "pharmacist") {
    return {
      ok: false,
      error: "Only owners and pharmacists can update expiry return status.",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("expiry_returns")
    .update({ status })
    .eq("id", expiryReturnId)
    .eq("store_id", profile.store_id)
    .in("status", ["draft", "sent"]);

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidateExpirySurface();
  return {
    ok: true,
    message:
      status === "sent"
        ? "Return note marked Sent for Return."
        : "Expiry return note cancelled.",
  };
}

export async function confirmExpiryReturnAction(input: {
  expiry_return_id: string;
  return_date?: string;
  settlement_mode: "Ledger Debit" | "Cash" | "UPI" | "Bank Transfer";
  reason?: string;
}): Promise<ExpiryActionResult> {
  const profile = await getCurrentProfile();
  if (!profile) {
    return { ok: false, error: "Session expired. Please sign in again." };
  }
  if (profile.role !== "owner" && profile.role !== "pharmacist") {
    return {
      ok: false,
      error: "Only owners and pharmacists can confirm supplier credit.",
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("confirm_expiry_return", {
    p_expiry_return_id: input.expiry_return_id,
    p_return_date: input.return_date ?? null,
    p_settlement_mode: input.settlement_mode,
    p_reason: (input.reason ?? "").trim(),
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  const resObj = (data ?? {}) as Record<string, unknown>;
  const prNos = Array.isArray(resObj.purchase_return_nos)
    ? resObj.purchase_return_nos.join(", ")
    : "";

  revalidateExpirySurface();
  return {
    ok: true,
    data: resObj,
    message: `Supplier credit confirmed! Posted purchase return ${prNos}.`,
  };
}
