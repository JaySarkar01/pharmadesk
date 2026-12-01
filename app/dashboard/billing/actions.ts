"use server";

import { revalidatePath } from "next/cache";
import { getCurrentProfile } from "@/lib/supabase/profile";
import { createClient } from "@/lib/supabase/server";
import {
  type CreateBillInput,
  createBillSchema,
} from "@/lib/validations/billing";

export interface BillingActionResult {
  ok: boolean;
  error?: string;
  message?: string;
  saleId?: string;
  billNo?: string;
  totalAmount?: number;
}

export async function createBillAction(
  rawInput: CreateBillInput
): Promise<BillingActionResult> {
  const profile = await getCurrentProfile();
  if (!profile) {
    return { ok: false, error: "Session expired. Please sign in again." };
  }

  const parsed = createBillSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid bill details.",
    };
  }

  const data = parsed.data;
  const supabase = await createClient();

  const { data: rpcResult, error } = await supabase.rpc("create_bill", {
    p_customer_id: data.customer_id,
    p_doctor_id: data.doctor_id,
    p_payment_mode: data.payment_mode,
    p_discount_percent: data.discount_percent,
    p_paid_amount: data.paid_amount,
    p_notes: data.notes,
    p_items: data.items,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  const resObj = (rpcResult ?? {}) as Record<string, unknown>;

  revalidatePath("/dashboard/billing");
  revalidatePath("/dashboard/bills");
  revalidatePath("/dashboard/stock");
  revalidatePath("/dashboard/cashbook");
  revalidatePath("/dashboard/reports");
  if (data.customer_id) {
    revalidatePath(`/dashboard/customers/${data.customer_id}`);
    revalidatePath("/dashboard/customers");
  }
  revalidatePath("/dashboard");

  return {
    ok: true,
    saleId: resObj.sale_id ? String(resObj.sale_id) : undefined,
    billNo: resObj.bill_no ? String(resObj.bill_no) : undefined,
    totalAmount:
      resObj.total_amount !== undefined
        ? Number(resObj.total_amount)
        : undefined,
    message: `Bill ${resObj.bill_no ?? ""} saved.`,
  };
}

export async function amendBillAction(
  originalSaleId: string,
  reason: string,
  rawInput: CreateBillInput
): Promise<BillingActionResult> {
  const profile = await getCurrentProfile();
  if (!profile) {
    return { ok: false, error: "Session expired. Please sign in again." };
  }

  const parsed = createBillSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid bill details.",
    };
  }

  const data = parsed.data;
  const supabase = await createClient();

  const { data: rpcResult, error } = await supabase.rpc("amend_bill", {
    p_sale_id: originalSaleId,
    p_customer_id: data.customer_id,
    p_doctor_id: data.doctor_id,
    p_payment_mode: data.payment_mode,
    p_discount_percent: data.discount_percent,
    p_paid_amount: data.paid_amount,
    p_notes: data.notes,
    p_items: data.items,
    p_reason: reason.trim() || "Amended at counter",
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  const resObj = (rpcResult ?? {}) as Record<string, unknown>;

  revalidatePath("/dashboard/billing");
  revalidatePath("/dashboard/bills");
  revalidatePath(`/dashboard/bills/${originalSaleId}`);
  revalidatePath("/dashboard/stock");
  revalidatePath("/dashboard/cashbook");
  revalidatePath("/dashboard/reports");
  revalidatePath("/dashboard/customers");
  revalidatePath("/dashboard");

  return {
    ok: true,
    saleId: resObj.sale_id ? String(resObj.sale_id) : undefined,
    billNo: resObj.bill_no ? String(resObj.bill_no) : undefined,
    totalAmount:
      resObj.total_amount !== undefined
        ? Number(resObj.total_amount)
        : undefined,
    message: `Amended into new bill ${resObj.bill_no ?? ""}.`,
  };
}

export async function cancelBillAction(
  saleId: string,
  reason: string
): Promise<BillingActionResult> {
  const profile = await getCurrentProfile();
  if (!profile) {
    return { ok: false, error: "Session expired. Please sign in again." };
  }

  if (!reason || reason.trim().length < 2) {
    return { ok: false, error: "Please enter a cancellation reason." };
  }

  const supabase = await createClient();
  const { data: rpcResult, error } = await supabase.rpc("cancel_bill", {
    p_sale_id: saleId,
    p_reason: reason.trim(),
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  const resObj = (rpcResult ?? {}) as Record<string, unknown>;

  revalidatePath("/dashboard/billing");
  revalidatePath("/dashboard/bills");
  revalidatePath(`/dashboard/bills/${saleId}`);
  revalidatePath("/dashboard/stock");
  revalidatePath("/dashboard/cashbook");
  revalidatePath("/dashboard/reports");
  revalidatePath("/dashboard/customers");
  revalidatePath("/dashboard");

  return {
    ok: true,
    saleId,
    billNo: resObj.bill_no ? String(resObj.bill_no) : undefined,
    message: `Bill ${resObj.bill_no ?? ""} cancelled and stock restored.`,
  };
}
