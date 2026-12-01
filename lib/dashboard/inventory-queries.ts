import "server-only";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { todayIstIso } from "@/lib/utils";
import type {
  ProductSchedule,
  ProductUnit,
  StockAdjustment,
  StockAdjustmentReasonType,
} from "@/types";

export type ExpiryBucket = "expired" | "30" | "60" | "90" | "ok";

export interface ProductStockRow {
  product_id: string;
  name: string;
  company: string;
  composition: string;
  rack: string;
  schedule: ProductSchedule;
  pack_size: number;
  unit: ProductUnit;
  reorder_level: number;
  unexpired_units: number;
  expired_units: number;
  active_batch_count: number;
  nearest_expiry: string | null;
  stock_value_cost: number;
  stock_value_mrp: number;
  is_low_stock: boolean;
}

export interface BatchStockRow {
  batch_id: string;
  product_id: string;
  product_name: string;
  product_company: string;
  rack: string;
  pack_size: number;
  unit: ProductUnit;
  batch_no: string;
  expiry_date: string;
  days_to_expiry: number;
  expiry_bucket: ExpiryBucket;
  mrp: number;
  purchase_rate: number;
  qty_available: number;
  value_cost: number;
  value_mrp: number;
  is_active: boolean;
}

export interface StockAdjustmentWithProduct extends StockAdjustment {
  product_name: string;
  product_unit: ProductUnit;
}

export interface InventorySummary {
  totalActiveProducts: number;
  inStockProducts: number;
  totalUnexpiredUnits: number;
  totalStockCost: number;
  totalStockMrp: number;
  lowStockCount: number;
  expiredBatchCount: number;
  expiredUnits: number;
  expiredStockCost: number;
  expiredStockMrp: number;
  expiring30Count: number;
  expiring60Count: number;
  expiring90Count: number;
  expiringTotal90Count: number;
}

function daysBetweenIso(fromIso: string, toIso: string): number {
  const from = Date.parse(`${fromIso}T00:00:00Z`);
  const to = Date.parse(`${toIso}T00:00:00Z`);
  return Math.round((to - from) / 86_400_000);
}

function classifyExpiryBucket(daysToExpiry: number): ExpiryBucket {
  if (daysToExpiry < 0) return "expired";
  if (daysToExpiry <= 30) return "30";
  if (daysToExpiry <= 60) return "60";
  if (daysToExpiry <= 90) return "90";
  return "ok";
}

function r2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export async function getInventoryOverview(search?: string): Promise<{
  productRows: ProductStockRow[];
  batchRows: BatchStockRow[];
  lowStockRows: ProductStockRow[];
  expiryRows: BatchStockRow[];
  expiredBatches: BatchStockRow[];
  adjustments: StockAdjustmentWithProduct[];
  summary: InventorySummary;
}> {
  await connection();
  const supabase = await createClient();
  const today = todayIstIso();

  const [prodRes, batchRes, adjRes] = await Promise.all([
    supabase
      .from("products")
      .select(
        "id, name, company, composition, rack, schedule, pack_size, unit, reorder_level"
      )
      .eq("is_active", true)
      .order("name", { ascending: true })
      .limit(2000),
    supabase
      .from("batches")
      .select(
        "id, product_id, batch_no, expiry_date, mrp, purchase_rate, qty_available, is_active"
      )
      .gt("qty_available", 0)
      .order("expiry_date", { ascending: true })
      .limit(5000),
    supabase
      .from("stock_adjustments")
      .select("*, products(name, unit)")
      .order("created_at", { ascending: false })
      .limit(100),
  ]);

  const prodList = prodRes.data ?? [];
  const prodMap = new Map(prodList.map((p) => [p.id, p]));

  const batchesByProduct = new Map<
    string,
    Array<{
      id: string;
      batch_no: string;
      expiry_date: string;
      mrp: number;
      purchase_rate: number;
      qty_available: number;
    }>
  >();

  const allBatchRows: BatchStockRow[] = [];

  for (const b of batchRes.data ?? []) {
    const prod = prodMap.get(b.product_id);
    if (!prod) continue;

    const qty = Number(b.qty_available);
    const mrp = Number(b.mrp);
    const rate = Number(b.purchase_rate);
    const pack = Math.max(1, Number(prod.pack_size));
    const days = daysBetweenIso(today, b.expiry_date);
    const bucket = classifyExpiryBucket(days);

    const list = batchesByProduct.get(b.product_id) ?? [];
    list.push({
      id: b.id,
      batch_no: b.batch_no,
      expiry_date: b.expiry_date,
      mrp,
      purchase_rate: rate,
      qty_available: qty,
    });
    batchesByProduct.set(b.product_id, list);

    allBatchRows.push({
      batch_id: b.id,
      product_id: b.product_id,
      product_name: prod.name,
      product_company: prod.company,
      rack: prod.rack,
      pack_size: pack,
      unit: prod.unit as ProductUnit,
      batch_no: b.batch_no,
      expiry_date: b.expiry_date,
      days_to_expiry: days,
      expiry_bucket: bucket,
      mrp,
      purchase_rate: rate,
      qty_available: qty,
      value_cost: r2((qty * rate) / pack),
      value_mrp: r2((qty * mrp) / pack),
      is_active: b.is_active,
    });
  }

  let totalUnexpiredUnits = 0;
  let totalStockCost = 0;
  let totalStockMrp = 0;
  let inStockProducts = 0;

  const allProductRows: ProductStockRow[] = prodList.map((p) => {
    const batches = batchesByProduct.get(p.id) ?? [];
    const pack = Math.max(1, Number(p.pack_size));
    let unexpired = 0;
    let expired = 0;
    let costVal = 0;
    let mrpVal = 0;
    let nearestExpiry: string | null = null;
    let activeBatches = 0;

    for (const b of batches) {
      if (b.expiry_date >= today) {
        unexpired += b.qty_available;
        activeBatches += 1;
        if (!nearestExpiry || b.expiry_date < nearestExpiry) {
          nearestExpiry = b.expiry_date;
        }
        costVal += (b.qty_available * b.purchase_rate) / pack;
        mrpVal += (b.qty_available * b.mrp) / pack;
      } else {
        expired += b.qty_available;
      }
    }

    if (unexpired > 0) inStockProducts += 1;
    totalUnexpiredUnits += unexpired;
    totalStockCost = r2(totalStockCost + costVal);
    totalStockMrp = r2(totalStockMrp + mrpVal);

    const reorder = Number(p.reorder_level);
    const isLow = reorder > 0 && unexpired <= reorder;

    return {
      product_id: p.id,
      name: p.name,
      company: p.company,
      composition: p.composition,
      rack: p.rack,
      schedule: p.schedule as ProductSchedule,
      pack_size: pack,
      unit: p.unit as ProductUnit,
      reorder_level: reorder,
      unexpired_units: unexpired,
      expired_units: expired,
      active_batch_count: activeBatches,
      nearest_expiry: nearestExpiry,
      stock_value_cost: r2(costVal),
      stock_value_mrp: r2(mrpVal),
      is_low_stock: isLow,
    };
  });

  // Summary counts across entire store (unfiltered by search)
  const lowStockAll = allProductRows
    .filter((r) => r.is_low_stock)
    .sort(
      (a, b) =>
        a.unexpired_units -
        a.reorder_level -
        (b.unexpired_units - b.reorder_level)
    );

  const expiryAll = allBatchRows.filter((b) => b.expiry_bucket !== "ok");
  const expiredBatches = allBatchRows.filter(
    (b) => b.expiry_bucket === "expired"
  );
  const exp30 = allBatchRows.filter((b) => b.expiry_bucket === "30");
  const exp60 = allBatchRows.filter((b) => b.expiry_bucket === "60");
  const exp90 = allBatchRows.filter((b) => b.expiry_bucket === "90");

  const summary: InventorySummary = {
    totalActiveProducts: prodList.length,
    inStockProducts,
    totalUnexpiredUnits,
    totalStockCost,
    totalStockMrp,
    lowStockCount: lowStockAll.length,
    expiredBatchCount: expiredBatches.length,
    expiredUnits: expiredBatches.reduce((s, b) => s + b.qty_available, 0),
    expiredStockCost: r2(
      expiredBatches.reduce((s, b) => s + b.value_cost, 0)
    ),
    expiredStockMrp: r2(expiredBatches.reduce((s, b) => s + b.value_mrp, 0)),
    expiring30Count: exp30.length,
    expiring60Count: exp60.length,
    expiring90Count: exp90.length,
    expiringTotal90Count: exp30.length + exp60.length + exp90.length,
  };

  // Apply optional search filter for table views
  const q = search?.trim().toLowerCase() ?? "";
  const terms = q ? q.split(/\s+/).filter(Boolean) : [];

  const matchesProduct = (p: {
    name: string;
    company?: string;
    composition?: string;
    rack?: string;
    batch_no?: string;
  }) => {
    if (terms.length === 0) return true;
    const hay = `${p.name} ${p.company ?? ""} ${p.composition ?? ""} ${p.rack ?? ""} ${p.batch_no ?? ""}`.toLowerCase();
    return terms.every((t) => hay.includes(t));
  };

  const productRows = allProductRows.filter((r) => matchesProduct(r));
  const batchRows = allBatchRows.filter((b) =>
    matchesProduct({
      name: b.product_name,
      company: b.product_company,
      rack: b.rack,
      batch_no: b.batch_no,
    })
  );
  const lowStockRows = lowStockAll.filter((r) => matchesProduct(r));
  const expiryRows = expiryAll.filter((b) =>
    matchesProduct({
      name: b.product_name,
      company: b.product_company,
      rack: b.rack,
      batch_no: b.batch_no,
    })
  );

  const adjustments: StockAdjustmentWithProduct[] = (adjRes.data ?? []).map(
    (a) => {
      const pRel = a.products as
        | { name?: string; unit?: ProductUnit }
        | { name?: string; unit?: ProductUnit }[]
        | null;
      const pObj = Array.isArray(pRel) ? pRel[0] : pRel;
      return {
        ...(a as StockAdjustment),
        reason_type: a.reason_type as StockAdjustmentReasonType,
        product_name: pObj?.name ?? "Medicine",
        product_unit: pObj?.unit ?? "TAB",
      };
    }
  );

  return {
    productRows,
    batchRows,
    lowStockRows,
    expiryRows,
    expiredBatches,
    adjustments,
    summary,
  };
}
