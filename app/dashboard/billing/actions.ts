"use server";

import { revalidatePath } from "next/cache";
import { getCurrentProfile } from "@/lib/supabase/profile";
import { createClient } from "@/lib/supabase/server";
import { todayIstIso } from "@/lib/utils";
import {
  type BillingProductOption,
  type CreateBillInput,
  createBillSchema,
} from "@/lib/validations/billing";
import type { ProductAlternative, ProductSchedule, ProductUnit } from "@/types";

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

export interface BillingAlternativesResult {
  ok: boolean;
  error?: string;
  alternatives: ProductAlternative[];
  billingOptions: BillingProductOption[];
}

export async function getAlternativesForBillingAction(
  productId: string
): Promise<BillingAlternativesResult> {
  const profile = await getCurrentProfile();
  if (!profile) {
    return {
      ok: false,
      error: "Session expired. Please sign in again.",
      alternatives: [],
      billingOptions: [],
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_alternatives", {
    p_product_id: productId,
  });

  if (error) {
    return {
      ok: false,
      error: error.message,
      alternatives: [],
      billingOptions: [],
    };
  }

  const alternatives: ProductAlternative[] = (data ?? []).map(
    (row: Record<string, unknown>) => ({
      id: String(row.id),
      name: String(row.name ?? ""),
      company: String(row.company ?? ""),
      composition: String(row.composition ?? ""),
      pack_size: Number(row.pack_size ?? 1),
      unit: String(row.unit ?? "TAB") as ProductUnit,
      hsn_code: String(row.hsn_code ?? ""),
      gst_percent: Number(row.gst_percent ?? 12),
      rack: String(row.rack ?? ""),
      schedule: String(row.schedule ?? "OTC") as ProductSchedule,
      mrp: row.mrp !== null && row.mrp !== undefined ? Number(row.mrp) : null,
      purchase_rate:
        row.purchase_rate !== null && row.purchase_rate !== undefined
          ? Number(row.purchase_rate)
          : null,
      price_per_tablet:
        row.price_per_tablet !== null && row.price_per_tablet !== undefined
          ? Number(row.price_per_tablet)
          : null,
      total_available_stock: Number(row.total_available_stock ?? 0),
      nearest_expiry: row.nearest_expiry ? String(row.nearest_expiry) : null,
      margin_percent:
        row.margin_percent !== null && row.margin_percent !== undefined
          ? Number(row.margin_percent)
          : null,
      is_in_stock: Boolean(row.is_in_stock),
    })
  );

  if (alternatives.length === 0) {
    return { ok: true, alternatives: [], billingOptions: [] };
  }

  const today = todayIstIso();
  const altIds = alternatives.map((a) => a.id);
  const { data: batchRows } = await supabase
    .from("batches")
    .select("id, product_id, batch_no, expiry_date, mrp, qty_available")
    .in("product_id", altIds)
    .eq("is_active", true)
    .gt("qty_available", 0)
    .order("expiry_date", { ascending: true });

  const validByProduct = new Map<
    string,
    BillingProductOption["batches"]
  >();
  const expiredQtyByProduct = new Map<string, number>();

  for (const b of batchRows ?? []) {
    const pid = String(b.product_id);
    if (String(b.expiry_date) >= today) {
      const list = validByProduct.get(pid) ?? [];
      list.push({
        id: String(b.id),
        batch_no: String(b.batch_no),
        expiry_date: String(b.expiry_date),
        mrp: Number(b.mrp),
        qty_available: Number(b.qty_available),
      });
      validByProduct.set(pid, list);
    } else {
      expiredQtyByProduct.set(
        pid,
        (expiredQtyByProduct.get(pid) ?? 0) + Number(b.qty_available)
      );
    }
  }

  const billingOptions: BillingProductOption[] = alternatives.map((alt) => {
    const batches = validByProduct.get(alt.id) ?? [];
    const availableUnits = batches.reduce((acc, b) => acc + b.qty_available, 0);
    return {
      id: alt.id,
      name: alt.name,
      company: alt.company,
      composition: alt.composition,
      hsn_code: alt.hsn_code,
      gst_percent: alt.gst_percent,
      pack_size: alt.pack_size,
      unit: alt.unit,
      rack: alt.rack,
      schedule: alt.schedule,
      available_units: availableUnits,
      expired_units: expiredQtyByProduct.get(alt.id) ?? 0,
      batches,
    };
  });

  return {
    ok: true,
    alternatives,
    billingOptions,
  };
}
