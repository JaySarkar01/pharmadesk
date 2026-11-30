"use server";

import { revalidatePath } from "next/cache";
import { getCurrentProfile } from "@/lib/supabase/profile";
import { createClient } from "@/lib/supabase/server";
import {
  type CloseDayInput,
  closeDaySchema,
  type CreateExpenseInput,
  createExpenseSchema,
} from "@/lib/validations/cashbook";

export interface CashbookActionResult {
  ok: boolean;
  error?: string;
  message?: string;
}

export async function createExpenseAction(
  rawInput: CreateExpenseInput
): Promise<CashbookActionResult> {
  const profile = await getCurrentProfile();
  if (!profile) {
    return { ok: false, error: "Session expired. Please sign in again." };
  }

  const parsed = createExpenseSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid expense details.",
    };
  }

  const data = parsed.data;
  const supabase = await createClient();

  const { error } = await supabase.from("expenses").insert({
    store_id: profile.store_id,
    expense_date: data.expense_date,
    category: data.category,
    payment_mode: data.payment_mode,
    amount: Math.round(data.amount * 100) / 100,
    paid_to: data.paid_to,
    reference_no: data.reference_no,
    notes: data.notes,
    created_by: profile.id,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/dashboard/cashbook");
  revalidatePath("/dashboard");

  return {
    ok: true,
    message: `Expense of ₹${data.amount.toFixed(2)} (${data.category}) recorded.`,
  };
}

export async function deleteExpenseAction(
  expenseId: string
): Promise<CashbookActionResult> {
  const profile = await getCurrentProfile();
  if (!profile) {
    return { ok: false, error: "Session expired. Please sign in again." };
  }
  if (profile.role !== "owner") {
    return { ok: false, error: "Only the store owner can delete expenses." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("expenses")
    .delete()
    .eq("id", expenseId)
    .eq("store_id", profile.store_id);

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/dashboard/cashbook");
  revalidatePath("/dashboard");

  return { ok: true, message: "Expense removed." };
}

export async function closeDayAction(
  rawInput: CloseDayInput
): Promise<CashbookActionResult> {
  const profile = await getCurrentProfile();
  if (!profile) {
    return { ok: false, error: "Session expired. Please sign in again." };
  }
  if (profile.role !== "owner" && profile.role !== "pharmacist") {
    return {
      ok: false,
      error: "Only owners and pharmacists can perform day-end closing.",
    };
  }

  const parsed = closeDaySchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid closing details.",
    };
  }

  const data = parsed.data;
  const supabase = await createClient();

  const { error } = await supabase.rpc("close_day", {
    p_closing_date: data.closing_date,
    p_opening_cash: data.opening_cash,
    p_physical_cash_counted: data.physical_cash_counted,
    p_notes: data.notes,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/dashboard/cashbook");
  revalidatePath("/dashboard/reports");
  revalidatePath("/dashboard");

  return {
    ok: true,
    message: `Day-end closing saved for ${data.closing_date}.`,
  };
}
