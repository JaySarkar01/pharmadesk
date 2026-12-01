"use server";

import { revalidatePath } from "next/cache";
import { getCurrentProfile } from "@/lib/supabase/profile";
import { createClient } from "@/lib/supabase/server";
import {
  type PurchaseInput,
  purchaseSchema,
  type SupplierPaymentInput,
  supplierPaymentSchema,
} from "@/lib/validations/purchase";

export interface PurchaseActionResult {
  ok: boolean;
  error?: string;
  message?: string;
  purchaseId?: string;
}

export async function createPurchaseAction(
  rawInput: PurchaseInput
): Promise<PurchaseActionResult> {
  const profile = await getCurrentProfile();
  if (!profile) {
    return { ok: false, error: "Session expired. Please sign in again." };
  }
  if (profile.role !== "owner" && profile.role !== "pharmacist") {
    return {
      ok: false,
      error: "Only owners and pharmacists can record purchases.",
    };
  }

  const parsed = purchaseSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid purchase details.",
    };
  }

  const data = parsed.data;
  const supabase = await createClient();

  const { data: rpcResult, error } = await supabase.rpc("create_purchase", {
    p_supplier_id: data.supplier_id,
    p_invoice_no: data.invoice_no,
    p_invoice_date: data.invoice_date,
    p_notes: data.notes,
    p_paid_amount: data.paid_amount,
    p_payment_mode: data.payment_mode || "Cash",
    p_items: data.items,
  });

  if (error) {
    if (error.message.includes("purchases_store_supplier_invoice_uniq")) {
      return {
        ok: false,
        error: `Invoice "${data.invoice_no}" already exists for this supplier.`,
      };
    }
    return { ok: false, error: error.message };
  }

  const purchaseId =
    rpcResult && typeof rpcResult === "object" && "purchase_id" in rpcResult
      ? String((rpcResult as { purchase_id: unknown }).purchase_id)
      : undefined;

  revalidatePath("/dashboard/purchases");
  revalidatePath("/dashboard/stock");
  revalidatePath("/dashboard/cashbook");
  revalidatePath("/dashboard/reports");
  revalidatePath(`/dashboard/suppliers/${data.supplier_id}`);
  revalidatePath("/dashboard/suppliers");
  revalidatePath("/dashboard");

  return {
    ok: true,
    purchaseId,
    message: `Purchase invoice "${data.invoice_no}" saved.`,
  };
}

export async function recordSupplierPaymentAction(
  rawInput: SupplierPaymentInput
): Promise<PurchaseActionResult> {
  const profile = await getCurrentProfile();
  if (!profile) {
    return { ok: false, error: "Session expired. Please sign in again." };
  }
  if (profile.role !== "owner" && profile.role !== "pharmacist") {
    return {
      ok: false,
      error: "Only owners and pharmacists can record supplier payments.",
    };
  }

  const parsed = supplierPaymentSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid payment details.",
    };
  }

  const data = parsed.data;
  const supabase = await createClient();

  const { error } = await supabase.rpc("record_supplier_payment", {
    p_supplier_id: data.supplier_id,
    p_payment_date: data.payment_date,
    p_amount: data.amount,
    p_payment_mode: data.payment_mode,
    p_reference_no: data.reference_no,
    p_notes: data.notes,
    p_purchase_id: data.purchase_id ? data.purchase_id : null,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/dashboard/purchases");
  if (data.purchase_id) {
    revalidatePath(`/dashboard/purchases/${data.purchase_id}`);
  }
  revalidatePath("/dashboard/cashbook");
  revalidatePath("/dashboard/reports");
  revalidatePath("/dashboard/suppliers");
  revalidatePath(`/dashboard/suppliers/${data.supplier_id}`);

  return {
    ok: true,
    message: "Supplier payment recorded.",
  };
}
