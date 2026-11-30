"use server";

import { revalidatePath } from "next/cache";
import { getCurrentProfile } from "@/lib/supabase/profile";
import { createClient } from "@/lib/supabase/server";
import {
  type StockAdjustmentInput,
  stockAdjustmentSchema,
} from "@/lib/validations/inventory";

export interface StockActionResult {
  ok: boolean;
  error?: string;
  message?: string;
}

export async function adjustBatchStockAction(
  rawInput: StockAdjustmentInput
): Promise<StockActionResult> {
  const profile = await getCurrentProfile();
  if (!profile) {
    return { ok: false, error: "Session expired. Please sign in again." };
  }
  if (profile.role !== "owner" && profile.role !== "pharmacist") {
    return {
      ok: false,
      error: "Only owners and pharmacists can adjust stock.",
    };
  }

  const parsed = stockAdjustmentSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid adjustment details.",
    };
  }

  const data = parsed.data;
  const supabase = await createClient();

  const { error } = await supabase.rpc("adjust_batch_stock", {
    p_batch_id: data.batch_id,
    p_qty_delta: data.qty_delta,
    p_reason_type: data.reason_type,
    p_reason: data.reason,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/dashboard/stock");
  revalidatePath("/dashboard/billing");
  revalidatePath("/dashboard");

  return {
    ok: true,
    message: "Batch stock adjusted.",
  };
}
