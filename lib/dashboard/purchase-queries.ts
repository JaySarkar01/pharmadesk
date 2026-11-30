import "server-only";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type {
  ProductUnit,
  Purchase,
  PurchaseItem,
  PurchasePaymentStatus,
} from "@/types";

export interface PurchaseWithSupplier extends Purchase {
  supplier_name: string;
  supplier_mobile: string;
}

export interface PurchaseItemWithProduct extends PurchaseItem {
  product_name: string;
  product_company: string;
  product_unit: ProductUnit;
}

export interface PurchaseDetail {
  purchase: PurchaseWithSupplier;
  items: PurchaseItemWithProduct[];
}

export interface PurchaseSupplierOption {
  id: string;
  name: string;
  mobile: string;
  gstin: string;
}

export interface PurchaseProductOption {
  id: string;
  name: string;
  company: string;
  gst_percent: number;
  pack_size: number;
  unit: ProductUnit;
}

export interface OpenPurchaseOption {
  id: string;
  supplier_id: string;
  invoice_no: string;
  invoice_date: string;
  total_amount: number;
  paid_amount: number;
  balance_due: number;
  payment_status: PurchasePaymentStatus;
}

export async function getPurchases(
  search?: string,
  paymentStatus?: string,
  limit = 100
): Promise<PurchaseWithSupplier[]> {
  await connection();
  const supabase = await createClient();

  let query = supabase
    .from("purchases")
    .select("*, suppliers(name, mobile)")
    .order("invoice_date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(limit);

  if (
    paymentStatus &&
    ["unpaid", "partial", "paid"].includes(paymentStatus)
  ) {
    query = query.eq("payment_status", paymentStatus);
  }

  const trimmed = search?.trim();
  if (trimmed) {
    const safe = trimmed.replace(/[%_\\]/g, "\\$&");
    query = query.ilike("invoice_no", `%${safe}%`);
  }

  const { data, error } = await query;
  if (error) {
    console.error("getPurchases error:", error.message);
    return [];
  }

  return (data ?? []).map((row) => {
    const sup = row.suppliers as
      | { name?: string; mobile?: string }
      | { name?: string; mobile?: string }[]
      | null;
    const supplierObj = Array.isArray(sup) ? sup[0] : sup;
    return {
      ...(row as Purchase),
      subtotal: Number(row.subtotal),
      discount_amount: Number(row.discount_amount),
      taxable_amount: Number(row.taxable_amount),
      gst_amount: Number(row.gst_amount),
      round_off: Number(row.round_off),
      total_amount: Number(row.total_amount),
      paid_amount: Number(row.paid_amount),
      supplier_name: supplierObj?.name ?? "Unknown Supplier",
      supplier_mobile: supplierObj?.mobile ?? "",
    };
  });
}

export async function getPurchaseById(
  id: string
): Promise<PurchaseDetail | null> {
  await connection();
  const supabase = await createClient();

  const { data: row, error } = await supabase
    .from("purchases")
    .select("*, suppliers(name, mobile)")
    .eq("id", id)
    .maybeSingle();

  if (error || !row) {
    if (error) console.error("getPurchaseById error:", error.message);
    return null;
  }

  const sup = row.suppliers as
    | { name?: string; mobile?: string }
    | { name?: string; mobile?: string }[]
    | null;
  const supplierObj = Array.isArray(sup) ? sup[0] : sup;

  const { data: itemRows, error: itemErr } = await supabase
    .from("purchase_items")
    .select("*, products(name, company, unit)")
    .eq("purchase_id", id)
    .order("created_at", { ascending: true });

  if (itemErr) {
    console.error("getPurchaseById items error:", itemErr.message);
  }

  const items: PurchaseItemWithProduct[] = (itemRows ?? []).map((item) => {
    const prod = item.products as
      | { name?: string; company?: string; unit?: ProductUnit }
      | { name?: string; company?: string; unit?: ProductUnit }[]
      | null;
    const prodObj = Array.isArray(prod) ? prod[0] : prod;
    return {
      ...(item as PurchaseItem),
      mrp: Number(item.mrp),
      purchase_rate: Number(item.purchase_rate),
      discount_percent: Number(item.discount_percent),
      discount_amount: Number(item.discount_amount),
      gst_percent: Number(item.gst_percent),
      taxable_amount: Number(item.taxable_amount),
      gst_amount: Number(item.gst_amount),
      line_total: Number(item.line_total),
      product_name: prodObj?.name ?? "Unknown Medicine",
      product_company: prodObj?.company ?? "",
      product_unit: prodObj?.unit ?? "TAB",
    };
  });

  return {
    purchase: {
      ...(row as Purchase),
      subtotal: Number(row.subtotal),
      discount_amount: Number(row.discount_amount),
      taxable_amount: Number(row.taxable_amount),
      gst_amount: Number(row.gst_amount),
      round_off: Number(row.round_off),
      total_amount: Number(row.total_amount),
      paid_amount: Number(row.paid_amount),
      supplier_name: supplierObj?.name ?? "Unknown Supplier",
      supplier_mobile: supplierObj?.mobile ?? "",
    },
    items,
  };
}

export async function getPurchaseFormOptions(): Promise<{
  suppliers: PurchaseSupplierOption[];
  products: PurchaseProductOption[];
}> {
  await connection();
  const supabase = await createClient();

  const [supRes, prodRes] = await Promise.all([
    supabase
      .from("suppliers")
      .select("id, name, mobile, gstin")
      .eq("is_active", true)
      .order("name", { ascending: true })
      .limit(500),
    supabase
      .from("products")
      .select("id, name, company, gst_percent, pack_size, unit")
      .eq("is_active", true)
      .order("name", { ascending: true })
      .limit(1000),
  ]);

  if (supRes.error) {
    console.error("getPurchaseFormOptions suppliers:", supRes.error.message);
  }
  if (prodRes.error) {
    console.error("getPurchaseFormOptions products:", prodRes.error.message);
  }

  return {
    suppliers: (supRes.data ?? []) as PurchaseSupplierOption[],
    products: (prodRes.data ?? []).map((p) => ({
      ...p,
      gst_percent: Number(p.gst_percent),
      pack_size: Number(p.pack_size),
    })) as PurchaseProductOption[],
  };
}

export async function getOpenPurchases(): Promise<OpenPurchaseOption[]> {
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("purchases")
    .select(
      "id, supplier_id, invoice_no, invoice_date, total_amount, paid_amount, payment_status"
    )
    .in("payment_status", ["unpaid", "partial"])
    .order("invoice_date", { ascending: true })
    .limit(500);

  if (error) {
    console.error("getOpenPurchases error:", error.message);
    return [];
  }

  return (data ?? []).map((r) => {
    const total = Number(r.total_amount);
    const paid = Number(r.paid_amount);
    return {
      id: r.id,
      supplier_id: r.supplier_id,
      invoice_no: r.invoice_no,
      invoice_date: r.invoice_date,
      total_amount: total,
      paid_amount: paid,
      balance_due: Math.max(0, Math.round((total - paid) * 100) / 100),
      payment_status: r.payment_status as PurchasePaymentStatus,
    };
  });
}
