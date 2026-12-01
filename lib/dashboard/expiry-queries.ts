import "server-only";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { todayIstIso } from "@/lib/utils";
import type {
  ExpiryAlertTier,
  ExpiryReturn,
  ExpiryReturnStatus,
  ProductUnit,
} from "@/types";

export interface ExpiryAlertRow {
  id: string;
  batch_id: string;
  product_id: string;
  product_name: string;
  product_company: string;
  pack_size: number;
  unit: ProductUnit;
  batch_no: string;
  alert_tier: ExpiryAlertTier;
  expiry_date: string;
  qty_available: number;
  value_cost: number;
  is_read: boolean;
  read_at: string | null;
  resolved_at: string | null;
  alert_date: string;
  created_at: string;
}

export interface HeaderAlertSummary {
  unreadCount: number;
  openCount: number;
  alerts: ExpiryAlertRow[];
}

export interface SupplierExpiryBatchOption {
  batch_id: string;
  product_id: string;
  product_name: string;
  product_company: string;
  pack_size: number;
  unit: ProductUnit;
  batch_no: string;
  expiry_date: string;
  days_to_expiry: number;
  qty_available: number;
  purchase_id: string;
  purchase_item_id: string;
  invoice_no: string;
  invoice_date: string;
  returnable_units: number;
  max_return_units: number;
  purchase_rate: number;
  mrp: number;
  value_at_risk: number;
  pending_return_note_no: string | null;
}

export interface SupplierExpiryGroup {
  supplier_id: string;
  supplier_name: string;
  supplier_mobile: string;
  supplier_gstin: string;
  supplier_address: string;
  batch_count: number;
  total_units: number;
  total_value_at_risk: number;
  batches: SupplierExpiryBatchOption[];
}

export interface ExpiryReturnItemRow {
  id: string;
  purchase_id: string;
  purchase_item_id: string;
  product_id: string;
  product_name: string;
  unit: ProductUnit;
  batch_id: string;
  batch_no: string;
  expiry_date: string;
  pack_size: number;
  qty_base_units: number;
  purchase_rate: number;
  value_at_risk: number;
  invoice_no: string;
}

export interface ExpiryReturnWithDetails extends ExpiryReturn {
  supplier_name: string;
  supplier_mobile: string;
  supplier_gstin: string;
  supplier_address: string;
  items: ExpiryReturnItemRow[];
}

function daysBetweenIso(fromIso: string, toIso: string): number {
  const from = Date.parse(`${fromIso}T00:00:00Z`);
  const to = Date.parse(`${toIso}T00:00:00Z`);
  return Math.round((to - from) / 86_400_000);
}

function r2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function mapAlertRow(row: Record<string, unknown>): ExpiryAlertRow {
  const prodRel = row.products as
    | {
        name?: string;
        company?: string;
        pack_size?: number;
        unit?: string;
      }
    | Array<{
        name?: string;
        company?: string;
        pack_size?: number;
        unit?: string;
      }>
    | null;
  const prod = Array.isArray(prodRel) ? prodRel[0] : prodRel;

  const batchRel = row.batches as
    | { batch_no?: string }
    | Array<{ batch_no?: string }>
    | null;
  const batch = Array.isArray(batchRel) ? batchRel[0] : batchRel;

  return {
    id: String(row.id),
    batch_id: String(row.batch_id),
    product_id: String(row.product_id),
    product_name: prod?.name ?? "Medicine",
    product_company: prod?.company ?? "",
    pack_size: Number(prod?.pack_size ?? 1),
    unit: (prod?.unit ?? "TAB") as ProductUnit,
    batch_no: batch?.batch_no ?? "",
    alert_tier: String(row.alert_tier) as ExpiryAlertTier,
    expiry_date: String(row.expiry_date),
    qty_available: Number(row.qty_available ?? 0),
    value_cost: Number(row.value_cost ?? 0),
    is_read: Boolean(row.is_read),
    read_at: row.read_at ? String(row.read_at) : null,
    resolved_at: row.resolved_at ? String(row.resolved_at) : null,
    alert_date: String(row.alert_date),
    created_at: String(row.created_at),
  };
}

export async function getHeaderExpiryAlerts(): Promise<HeaderAlertSummary> {
  await connection();
  const supabase = await createClient();

  const [unreadRes, openCountRes, listRes] = await Promise.all([
    supabase
      .from("expiry_alerts")
      .select("id", { count: "exact", head: true })
      .is("resolved_at", null)
      .eq("is_read", false),
    supabase
      .from("expiry_alerts")
      .select("id", { count: "exact", head: true })
      .is("resolved_at", null),
    supabase
      .from("expiry_alerts")
      .select(
        "*, products(name, company, pack_size, unit), batches(batch_no)"
      )
      .is("resolved_at", null)
      .order("is_read", { ascending: true })
      .order("expiry_date", { ascending: true })
      .limit(15),
  ]);

  return {
    unreadCount: unreadRes.error ? 0 : (unreadRes.count ?? 0),
    openCount: openCountRes.error ? 0 : (openCountRes.count ?? 0),
    alerts: (listRes.data ?? []).map((r) =>
      mapAlertRow(r as Record<string, unknown>)
    ),
  };
}

export async function getExpiryCenterData(): Promise<{
  alerts: ExpiryAlertRow[];
  supplierGroups: SupplierExpiryGroup[];
  expiryReturns: ExpiryReturnWithDetails[];
  storeName: string;
}> {
  await connection();
  const supabase = await createClient();
  const today = todayIstIso();

  const [
    alertsRes,
    batchesRes,
    purchaseItemsRes,
    prItemsRes,
    erRes,
    erItemsRes,
  ] = await Promise.all([
    supabase
      .from("expiry_alerts")
      .select(
        "*, products(name, company, pack_size, unit), batches(batch_no)"
      )
      .is("resolved_at", null)
      .order("expiry_date", { ascending: true })
      .limit(500),
    supabase
      .from("batches")
      .select(
        "id, product_id, batch_no, expiry_date, mrp, purchase_rate, qty_available, products(name, company, pack_size, unit)"
      )
      .eq("is_active", true)
      .gt("qty_available", 0)
      .order("expiry_date", { ascending: true })
      .limit(2000),
    supabase
      .from("purchase_items")
      .select(
        "id, purchase_id, batch_id, total_base_units, purchase_rate, created_at, purchases!inner(id, supplier_id, invoice_no, invoice_date, suppliers!inner(id, name, mobile, gstin, address))"
      )
      .order("created_at", { ascending: false })
      .limit(5000),
    supabase
      .from("purchase_return_items")
      .select("purchase_item_id, qty_base_units")
      .limit(5000),
    supabase
      .from("expiry_returns")
      .select("*, suppliers(name, mobile, gstin, address)")
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("expiry_return_items")
      .select(
        "*, products(name, unit), purchases(invoice_no)"
      )
      .order("created_at", { ascending: true })
      .limit(2000),
  ]);

  // Sum already-returned quantities per purchase_item_id
  const returnedByPurchaseItem = new Map<string, number>();
  for (const pri of prItemsRes.data ?? []) {
    const piId = String(pri.purchase_item_id);
    returnedByPurchaseItem.set(
      piId,
      (returnedByPurchaseItem.get(piId) ?? 0) + Number(pri.qty_base_units ?? 0)
    );
  }

  // Track open (draft/sent) expiry return notes per batch_id
  const erById = new Map<string, Record<string, unknown>>();
  for (const er of erRes.data ?? []) {
    erById.set(String(er.id), er as Record<string, unknown>);
  }

  const pendingNoteByBatch = new Map<string, string>();
  const itemsByErId = new Map<string, ExpiryReturnItemRow[]>();

  for (const item of erItemsRes.data ?? []) {
    const erId = String(item.expiry_return_id);
    const parent = erById.get(erId);
    const status = String(parent?.status ?? "");
    if (status === "draft" || status === "sent") {
      pendingNoteByBatch.set(
        String(item.batch_id),
        String(parent?.return_note_no ?? "")
      );
    }

    const prodRel = item.products as
      | { name?: string; unit?: string }
      | Array<{ name?: string; unit?: string }>
      | null;
    const prod = Array.isArray(prodRel) ? prodRel[0] : prodRel;

    const purRel = item.purchases as
      | { invoice_no?: string }
      | Array<{ invoice_no?: string }>
      | null;
    const pur = Array.isArray(purRel) ? purRel[0] : purRel;

    const list = itemsByErId.get(erId) ?? [];
    list.push({
      id: String(item.id),
      purchase_id: String(item.purchase_id),
      purchase_item_id: String(item.purchase_item_id),
      product_id: String(item.product_id),
      product_name: prod?.name ?? "Medicine",
      unit: (prod?.unit ?? "TAB") as ProductUnit,
      batch_id: String(item.batch_id),
      batch_no: String(item.batch_no),
      expiry_date: String(item.expiry_date),
      pack_size: Number(item.pack_size ?? 1),
      qty_base_units: Number(item.qty_base_units ?? 0),
      purchase_rate: Number(item.purchase_rate ?? 0),
      value_at_risk: Number(item.value_at_risk ?? 0),
      invoice_no: pur?.invoice_no ?? "",
    });
    itemsByErId.set(erId, list);
  }

  // Pick latest purchase_item with returnable units for each batch_id
  const latestPurchaseByBatch = new Map<
    string,
    {
      purchase_item_id: string;
      purchase_id: string;
      invoice_no: string;
      invoice_date: string;
      returnable_units: number;
      supplier: {
        id: string;
        name: string;
        mobile: string;
        gstin: string;
        address: string;
      };
    }
  >();

  for (const pi of purchaseItemsRes.data ?? []) {
    const batchId = String(pi.batch_id);
    if (latestPurchaseByBatch.has(batchId)) continue;

    const returned = returnedByPurchaseItem.get(String(pi.id)) ?? 0;
    const returnable = Math.max(0, Number(pi.total_base_units ?? 0) - returned);
    if (returnable <= 0) continue;

    const purRel = pi.purchases as unknown as {
      id: string;
      supplier_id: string;
      invoice_no: string;
      invoice_date: string;
      suppliers: {
        id: string;
        name: string;
        mobile: string;
        gstin: string;
        address: string;
      };
    };

    if (!purRel?.suppliers) continue;

    latestPurchaseByBatch.set(batchId, {
      purchase_item_id: String(pi.id),
      purchase_id: String(purRel.id),
      invoice_no: String(purRel.invoice_no),
      invoice_date: String(purRel.invoice_date),
      returnable_units: returnable,
      supplier: {
        id: String(purRel.suppliers.id),
        name: String(purRel.suppliers.name ?? ""),
        mobile: String(purRel.suppliers.mobile ?? ""),
        gstin: String(purRel.suppliers.gstin ?? ""),
        address: String(purRel.suppliers.address ?? ""),
      },
    });
  }

  // Group near-expiry (<= 90d) & expired batches by supplier
  const groupMap = new Map<string, SupplierExpiryGroup>();

  for (const b of batchesRes.data ?? []) {
    const days = daysBetweenIso(today, String(b.expiry_date));
    if (days > 90) continue;

    const link = latestPurchaseByBatch.get(String(b.id));
    if (!link) continue;

    const prodRel = b.products as
      | {
          name?: string;
          company?: string;
          pack_size?: number;
          unit?: string;
        }
      | Array<{
          name?: string;
          company?: string;
          pack_size?: number;
          unit?: string;
        }>
      | null;
    const prod = Array.isArray(prodRel) ? prodRel[0] : prodRel;

    const packSize = Math.max(1, Number(prod?.pack_size ?? 1));
    const qtyAvail = Number(b.qty_available ?? 0);
    const maxReturn = Math.min(qtyAvail, link.returnable_units);
    if (maxReturn <= 0) continue;

    const rate = Number(b.purchase_rate ?? 0);
    const valueAtRisk = r2((maxReturn * rate) / packSize);

    const opt: SupplierExpiryBatchOption = {
      batch_id: String(b.id),
      product_id: String(b.product_id),
      product_name: prod?.name ?? "Medicine",
      product_company: prod?.company ?? "",
      pack_size: packSize,
      unit: (prod?.unit ?? "TAB") as ProductUnit,
      batch_no: String(b.batch_no),
      expiry_date: String(b.expiry_date),
      days_to_expiry: days,
      qty_available: qtyAvail,
      purchase_id: link.purchase_id,
      purchase_item_id: link.purchase_item_id,
      invoice_no: link.invoice_no,
      invoice_date: link.invoice_date,
      returnable_units: link.returnable_units,
      max_return_units: maxReturn,
      purchase_rate: rate,
      mrp: Number(b.mrp ?? 0),
      value_at_risk: valueAtRisk,
      pending_return_note_no: pendingNoteByBatch.get(String(b.id)) ?? null,
    };

    const existing = groupMap.get(link.supplier.id);
    if (existing) {
      existing.batches.push(opt);
      existing.batch_count += 1;
      existing.total_units += maxReturn;
      existing.total_value_at_risk = r2(
        existing.total_value_at_risk + valueAtRisk
      );
    } else {
      groupMap.set(link.supplier.id, {
        supplier_id: link.supplier.id,
        supplier_name: link.supplier.name,
        supplier_mobile: link.supplier.mobile,
        supplier_gstin: link.supplier.gstin,
        supplier_address: link.supplier.address,
        batch_count: 1,
        total_units: maxReturn,
        total_value_at_risk: valueAtRisk,
        batches: [opt],
      });
    }
  }

  const supplierGroups = Array.from(groupMap.values()).sort(
    (a, b) => b.total_value_at_risk - a.total_value_at_risk
  );

  const expiryReturns: ExpiryReturnWithDetails[] = (erRes.data ?? []).map(
    (er) => {
      const supRel = er.suppliers as
        | { name?: string; mobile?: string; gstin?: string; address?: string }
        | Array<{
            name?: string;
            mobile?: string;
            gstin?: string;
            address?: string;
          }>
        | null;
      const sup = Array.isArray(supRel) ? supRel[0] : supRel;

      return {
        id: String(er.id),
        store_id: String(er.store_id),
        return_note_no: String(er.return_note_no),
        supplier_id: String(er.supplier_id),
        status: String(er.status) as ExpiryReturnStatus,
        sent_date: String(er.sent_date),
        credited_date: er.credited_date ? String(er.credited_date) : null,
        settlement_mode: String(er.settlement_mode ?? "Ledger Debit"),
        purchase_return_ids: (er.purchase_return_ids as string[]) ?? [],
        purchase_return_nos: (er.purchase_return_nos as string[]) ?? [],
        total_value_at_risk: Number(er.total_value_at_risk ?? 0),
        notes: String(er.notes ?? ""),
        created_by: er.created_by ? String(er.created_by) : null,
        created_at: String(er.created_at),
        updated_at: String(er.updated_at),
        supplier_name: sup?.name ?? "Supplier",
        supplier_mobile: sup?.mobile ?? "",
        supplier_gstin: sup?.gstin ?? "",
        supplier_address: sup?.address ?? "",
        items: itemsByErId.get(String(er.id)) ?? [],
      };
    }
  );

  const storeRes = await supabase
    .from("stores")
    .select("name")
    .limit(1)
    .maybeSingle();

  return {
    alerts: (alertsRes.data ?? []).map((r) =>
      mapAlertRow(r as Record<string, unknown>)
    ),
    supplierGroups,
    expiryReturns,
    storeName: storeRes.data?.name ?? "PharmaDesk",
  };
}
