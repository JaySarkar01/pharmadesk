"use server";

import { revalidatePath } from "next/cache";
import { getCurrentProfile } from "@/lib/supabase/profile";
import { createClient } from "@/lib/supabase/server";
import {
  type CreatePurchaseReturnInput,
  createPurchaseReturnSchema,
  type CreateSalesReturnInput,
  createSalesReturnSchema,
} from "@/lib/validations/returns";

export interface ReturnActionResult {
  ok: boolean;
  error?: string;
  message?: string;
  returnNo?: string;
}

export async function createSalesReturnAction(
  rawInput: CreateSalesReturnInput
): Promise<ReturnActionResult> {
  const profile = await getCurrentProfile();
  if (!profile) {
    return { ok: false, error: "Session expired. Please sign in again." };
  }

  const parsed = createSalesReturnSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid sales return details.",
    };
  }

  const data = parsed.data;
  const supabase = await createClient();

  const { data: rpcResult, error } = await supabase.rpc(
    "create_sales_return",
    {
      p_sale_id: data.sale_id,
      p_refund_mode: data.refund_mode,
      p_reason: data.reason,
      p_items: data.items,
    }
  );

  if (error) {
    return { ok: false, error: error.message };
  }

  const resObj = (rpcResult ?? {}) as Record<string, unknown>;
  const returnNo = resObj.return_no ? String(resObj.return_no) : "";

  revalidatePath("/dashboard/returns");
  revalidatePath(`/dashboard/bills/${data.sale_id}`);
  revalidatePath("/dashboard/bills");
  revalidatePath("/dashboard/stock");
  revalidatePath("/dashboard/customers");
  revalidatePath("/dashboard");

  return {
    ok: true,
    returnNo,
    message: `Sales return ${returnNo} saved and stock restored.`,
  };
}

export async function createPurchaseReturnAction(
  rawInput: CreatePurchaseReturnInput
): Promise<ReturnActionResult> {
  const profile = await getCurrentProfile();
  if (!profile) {
    return { ok: false, error: "Session expired. Please sign in again." };
  }
  if (profile.role !== "owner" && profile.role !== "pharmacist") {
    return {
      ok: false,
      error: "Only owners and pharmacists can record purchase returns.",
    };
  }

  const parsed = createPurchaseReturnSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error:
        parsed.error.issues[0]?.message ?? "Invalid purchase return details.",
    };
  }

  const data = parsed.data;
  const supabase = await createClient();

  const { data: rpcResult, error } = await supabase.rpc(
    "create_purchase_return",
    {
      p_purchase_id: data.purchase_id,
      p_return_date: data.return_date,
      p_settlement_mode: data.settlement_mode,
      p_reason: data.reason,
      p_items: data.items,
    }
  );

  if (error) {
    return { ok: false, error: error.message };
  }

  const resObj = (rpcResult ?? {}) as Record<string, unknown>;
  const returnNo = resObj.return_no ? String(resObj.return_no) : "";

  revalidatePath("/dashboard/returns");
  revalidatePath(`/dashboard/purchases/${data.purchase_id}`);
  revalidatePath("/dashboard/purchases");
  revalidatePath("/dashboard/stock");
  revalidatePath("/dashboard/suppliers");
  revalidatePath("/dashboard");

  return {
    ok: true,
    returnNo,
    message: `Purchase return ${returnNo} saved and batch stock deducted.`,
  };
}
