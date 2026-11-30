import "server-only";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { ProductUnit, PurchaseReturn, SalesReturn } from "@/types";

export interface SalesReturnRow extends SalesReturn {
  bill_no: string;
  customer_name: string | null;
}

export interface PurchaseReturnRow extends PurchaseReturn {
  invoice_no: string;
  supplier_name: string;
}

export interface ReturnableSaleOption {
  id: string;
  bill_no: string;
  bill_date: string;
  customer_id: string | null;
  customer_name: string | null;
  total_amount: number;
}

export interface ReturnableSaleLine {
  sale_item_id: string;
  product_id: string;
  product_name: string;
  product_unit: ProductUnit;
  pack_size: number;
  batch_no: string;
  expiry_date: string;
  sold_units: number;
  already_returned: number;
  returnable_units: number;
  gst_percent: number;
  line_total: number;
}

export interface ReturnablePurchaseOption {
  id: string;
  invoice_no: string;
  invoice_date: string;
  supplier_id: string;
  supplier_name: string;
  total_amount: number;
}

export interface ReturnablePurchaseLine {
  purchase_item_id: string;
  product_id: string;
  product_name: string;
  product_unit: ProductUnit;
  pack_size: number;
  batch_id: string;
  batch_no: string;
  expiry_date: string;
  purchased_units: number;
  already_returned: number;
  batch_available: number;
  max_returnable_units: number;
  gst_percent: number;
  line_total: number;
}

export async function getSalesReturns(limit = 100): Promise<SalesReturnRow[]> {
  await connection();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("sales_returns")
    .select("*, sales(bill_no), customers(name)")
    .order("return_date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    console.error("getSalesReturns error:", error.message);
    return [];
  }

  return (data ?? []).map((r) => {
    const saleRel = r.sales as { bill_no?: string } | { bill_no?: string }[] | null;
    const sale = Array.isArray(saleRel) ? saleRel[0] : saleRel;
    const custRel = r.customers as { name?: string } | { name?: string }[] | null;
    const cust = Array.isArray(custRel) ? custRel[0] : custRel;

    return {
      ...(r as SalesReturn),
      taxable_amount: Number(r.taxable_amount),
      gst_amount: Number(r.gst_amount),
      total_amount: Number(r.total_amount),
      refunded_amount: Number(r.refunded_amount),
      bill_no: sale?.bill_no ?? "—",
      customer_name: cust?.name ?? null,
    };
  });
}

export async function getPurchaseReturns(
  limit = 100
): Promise<PurchaseReturnRow[]> {
  await connection();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("purchase_returns")
    .select("*, purchases(invoice_no), suppliers(name)")
    .order("return_date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    console.error("getPurchaseReturns error:", error.message);
    return [];
  }

  return (data ?? []).map((r) => {
    const purRel = r.purchases as
      | { invoice_no?: string }
      | { invoice_no?: string }[]
      | null;
    const pur = Array.isArray(purRel) ? purRel[0] : purRel;
    const supRel = r.suppliers as { name?: string } | { name?: string }[] | null;
    const sup = Array.isArray(supRel) ? supRel[0] : supRel;

    return {
      ...(r as PurchaseReturn),
      taxable_amount: Number(r.taxable_amount),
      gst_amount: Number(r.gst_amount),
      total_amount: Number(r.total_amount),
      invoice_no: pur?.invoice_no ?? "—",
      supplier_name: sup?.name ?? "Unknown Supplier",
    };
  });
}

export async function getReturnableSales(
  limit = 100
): Promise<ReturnableSaleOption[]> {
  await connection();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("sales")
    .select("id, bill_no, bill_date, customer_id, total_amount, customers(name)")
    .eq("status", "completed")
    .order("bill_date", { ascending: false })
    .limit(limit);

  if (error) {
    console.error("getReturnableSales error:", error.message);
    return [];
  }

  return (data ?? []).map((s) => {
    const custRel = s.customers as { name?: string } | { name?: string }[] | null;
    const cust = Array.isArray(custRel) ? custRel[0] : custRel;
    return {
      id: s.id,
      bill_no: s.bill_no,
      bill_date: s.bill_date,
      customer_id: s.customer_id,
      customer_name: cust?.name ?? null,
      total_amount: Number(s.total_amount),
    };
  });
}

export async function getReturnableSaleDetails(saleId: string): Promise<{
  sale: ReturnableSaleOption;
  lines: ReturnableSaleLine[];
} | null> {
  await connection();
  const supabase = await createClient();

  const { data: sale, error } = await supabase
    .from("sales")
    .select("id, bill_no, bill_date, customer_id, total_amount, status, customers(name)")
    .eq("id", saleId)
    .eq("status", "completed")
    .maybeSingle();

  if (error || !sale) return null;

  const { data: itemRows } = await supabase
    .from("sale_items")
    .select("*, products(name, unit)")
    .eq("sale_id", saleId)
    .order("created_at", { ascending: true });

  const itemIds = (itemRows ?? []).map((r) => r.id);
  const returnedMap = new Map<string, number>();

  if (itemIds.length > 0) {
    const { data: prevReturns } = await supabase
      .from("sales_return_items")
      .select("sale_item_id, qty_base_units")
      .in("sale_item_id", itemIds);

    for (const pr of prevReturns ?? []) {
      returnedMap.set(
        pr.sale_item_id,
        (returnedMap.get(pr.sale_item_id) ?? 0) + Number(pr.qty_base_units)
      );
    }
  }

  const custRel = sale.customers as { name?: string } | { name?: string }[] | null;
  const cust = Array.isArray(custRel) ? custRel[0] : custRel;

  const lines: ReturnableSaleLine[] = (itemRows ?? []).map((it) => {
    const prodRel = it.products as
      | { name?: string; unit?: ProductUnit }
      | { name?: string; unit?: ProductUnit }[]
      | null;
    const prod = Array.isArray(prodRel) ? prodRel[0] : prodRel;
    const sold = Number(it.qty_base_units);
    const returned = returnedMap.get(it.id) ?? 0;

    return {
      sale_item_id: it.id,
      product_id: it.product_id,
      product_name: prod?.name ?? "Medicine",
      product_unit: prod?.unit ?? "TAB",
      pack_size: Number(it.pack_size),
      batch_no: it.batch_no,
      expiry_date: it.expiry_date,
      sold_units: sold,
      already_returned: returned,
      returnable_units: Math.max(0, sold - returned),
      gst_percent: Number(it.gst_percent),
      line_total: Number(it.line_total),
    };
  });

  return {
    sale: {
      id: sale.id,
      bill_no: sale.bill_no,
      bill_date: sale.bill_date,
      customer_id: sale.customer_id,
      customer_name: cust?.name ?? null,
      total_amount: Number(sale.total_amount),
    },
    lines,
  };
}

export async function getReturnablePurchases(
  limit = 100
): Promise<ReturnablePurchaseOption[]> {
  await connection();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("purchases")
    .select(
      "id, invoice_no, invoice_date, supplier_id, total_amount, suppliers(name)"
    )
    .order("invoice_date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    console.error("getReturnablePurchases error:", error.message);
    return [];
  }

  return (data ?? []).map((p) => {
    const supRel = p.suppliers as { name?: string } | { name?: string }[] | null;
    const sup = Array.isArray(supRel) ? supRel[0] : supRel;
    return {
      id: p.id,
      invoice_no: p.invoice_no,
      invoice_date: p.invoice_date,
      supplier_id: p.supplier_id,
      supplier_name: sup?.name ?? "Unknown Supplier",
      total_amount: Number(p.total_amount),
    };
  });
}

export async function getReturnablePurchaseDetails(
  purchaseId: string
): Promise<{
  purchase: ReturnablePurchaseOption;
  lines: ReturnablePurchaseLine[];
} | null> {
  await connection();
  const supabase = await createClient();

  const { data: pur, error } = await supabase
    .from("purchases")
    .select(
      "id, invoice_no, invoice_date, supplier_id, total_amount, suppliers(name)"
    )
    .eq("id", purchaseId)
    .maybeSingle();

  if (error || !pur) return null;

  const { data: itemRows } = await supabase
    .from("purchase_items")
    .select("*, products(name, unit), batches(qty_available)")
    .eq("purchase_id", purchaseId)
    .order("created_at", { ascending: true });

  const itemIds = (itemRows ?? []).map((r) => r.id);
  const returnedMap = new Map<string, number>();

  if (itemIds.length > 0) {
    const { data: prevReturns } = await supabase
      .from("purchase_return_items")
      .select("purchase_item_id, qty_base_units")
      .in("purchase_item_id", itemIds);

    for (const pr of prevReturns ?? []) {
      returnedMap.set(
        pr.purchase_item_id,
        (returnedMap.get(pr.purchase_item_id) ?? 0) + Number(pr.qty_base_units)
      );
    }
  }

  const supRel = pur.suppliers as { name?: string } | { name?: string }[] | null;
  const sup = Array.isArray(supRel) ? supRel[0] : supRel;

  const lines: ReturnablePurchaseLine[] = (itemRows ?? []).map((it) => {
    const prodRel = it.products as
      | { name?: string; unit?: ProductUnit }
      | { name?: string; unit?: ProductUnit }[]
      | null;
    const prod = Array.isArray(prodRel) ? prodRel[0] : prodRel;

    const batchRel = it.batches as
      | { qty_available?: number }
      | { qty_available?: number }[]
      | null;
    const batch = Array.isArray(batchRel) ? batchRel[0] : batchRel;

    const purchased = Number(it.total_base_units);
    const returned = returnedMap.get(it.id) ?? 0;
    const avail = Number(batch?.qty_available ?? 0);

    return {
      purchase_item_id: it.id,
      product_id: it.product_id,
      product_name: prod?.name ?? "Medicine",
      product_unit: prod?.unit ?? "TAB",
      pack_size: Number(it.pack_size),
      batch_id: it.batch_id,
      batch_no: it.batch_no,
      expiry_date: it.expiry_date,
      purchased_units: purchased,
      already_returned: returned,
      batch_available: avail,
      max_returnable_units: Math.max(0, Math.min(purchased - returned, avail)),
      gst_percent: Number(it.gst_percent),
      line_total: Number(it.line_total),
    };
  });

  return {
    purchase: {
      id: pur.id,
      invoice_no: pur.invoice_no,
      invoice_date: pur.invoice_date,
      supplier_id: pur.supplier_id,
      supplier_name: sup?.name ?? "Unknown Supplier",
      total_amount: Number(pur.total_amount),
    },
    lines,
  };
}
