import "server-only";
import { connection } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { BillingProductOption } from "@/lib/validations/billing";
import type {
  ProductUnit,
  Sale,
  SaleItem,
  SalePayment,
  SalePaymentMode,
  SaleStatus,
} from "@/types";

export interface BillingCustomerOption {
  id: string;
  name: string;
  mobile: string;
  gstin: string;
}

export interface BillingDoctorOption {
  id: string;
  name: string;
  registration_no: string;
  specialization: string;
}

export interface BillListRow extends Sale {
  customer_name: string | null;
  customer_mobile: string | null;
  doctor_name: string | null;
}

export interface BillItemDetail extends SaleItem {
  product_name: string;
  product_company: string;
  product_hsn: string;
  product_unit: ProductUnit;
}

export interface StorePrintHeader {
  name: string;
  address: string;
  mobile: string;
  gstin: string;
  drug_license_no: string;
}

export interface BillDetail {
  sale: BillListRow & {
    customer_address: string | null;
    customer_gstin: string | null;
    doctor_registration_no: string | null;
  };
  items: BillItemDetail[];
  payments: SalePayment[];
  storeHeader: StorePrintHeader;
}

export interface AmendSeedData {
  saleId: string;
  billNo: string;
  customerId: string | null;
  doctorId: string | null;
  paymentMode: SalePaymentMode;
  discountPercent: number;
  paidAmount: number;
  notes: string;
  items: Array<{
    product_id: string;
    strips: number;
    tabs: number;
  }>;
}

function todayIstIso(): string {
  const now = new Date();
  const istMs = now.getTime() + 330 * 60 * 1000;
  return new Date(istMs).toISOString().slice(0, 10);
}

export async function getBillingBootstrapData(): Promise<{
  products: BillingProductOption[];
  customers: BillingCustomerOption[];
  doctors: BillingDoctorOption[];
  recentBills: BillListRow[];
}> {
  await connection();
  const supabase = await createClient();
  const today = todayIstIso();

  const [prodRes, batchRes, custRes, docRes, recentRes] = await Promise.all([
    supabase
      .from("products")
      .select(
        "id, name, company, composition, hsn_code, gst_percent, pack_size, unit, rack, schedule"
      )
      .eq("is_active", true)
      .order("name", { ascending: true })
      .limit(1000),
    supabase
      .from("batches")
      .select("id, product_id, batch_no, expiry_date, mrp, qty_available")
      .eq("is_active", true)
      .gt("qty_available", 0)
      .order("expiry_date", { ascending: true })
      .limit(5000),
    supabase
      .from("customers")
      .select("id, name, mobile, gstin")
      .eq("is_active", true)
      .order("name", { ascending: true })
      .limit(500),
    supabase
      .from("doctors")
      .select("id, name, registration_no, specialization")
      .eq("is_active", true)
      .order("name", { ascending: true })
      .limit(500),
    supabase
      .from("sales")
      .select("*, customers(name, mobile), doctors(name)")
      .order("bill_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(5),
  ]);

  const validByProduct = new Map<
    string,
    Array<{
      id: string;
      batch_no: string;
      expiry_date: string;
      mrp: number;
      qty_available: number;
    }>
  >();
  const expiredQtyByProduct = new Map<string, number>();

  for (const b of batchRes.data ?? []) {
    if (b.expiry_date >= today) {
      const list = validByProduct.get(b.product_id) ?? [];
      list.push({
        id: b.id,
        batch_no: b.batch_no,
        expiry_date: b.expiry_date,
        mrp: Number(b.mrp),
        qty_available: Number(b.qty_available),
      });
      validByProduct.set(b.product_id, list);
    } else {
      expiredQtyByProduct.set(
        b.product_id,
        (expiredQtyByProduct.get(b.product_id) ?? 0) + Number(b.qty_available)
      );
    }
  }

  const products: BillingProductOption[] = (prodRes.data ?? []).map((p) => {
    const batches = validByProduct.get(p.id) ?? [];
    const available_units = batches.reduce((s, b) => s + b.qty_available, 0);
    return {
      id: p.id,
      name: p.name,
      company: p.company,
      composition: p.composition,
      hsn_code: p.hsn_code,
      gst_percent: Number(p.gst_percent),
      pack_size: Number(p.pack_size),
      unit: p.unit as ProductUnit,
      rack: p.rack,
      schedule: p.schedule,
      available_units,
      expired_units: expiredQtyByProduct.get(p.id) ?? 0,
      batches,
    };
  });

  return {
    products,
    customers: (custRes.data ?? []) as BillingCustomerOption[],
    doctors: (docRes.data ?? []) as BillingDoctorOption[],
    recentBills: mapSaleRows(recentRes.data ?? []),
  };
}

function mapSaleRows(rows: Record<string, unknown>[]): BillListRow[] {
  return rows.map((r) => {
    const custRel = r.customers as
      | { name?: string; mobile?: string }
      | { name?: string; mobile?: string }[]
      | null;
    const cust = Array.isArray(custRel) ? custRel[0] : custRel;

    const docRel = r.doctors as
      | { name?: string }
      | { name?: string }[]
      | null;
    const doc = Array.isArray(docRel) ? docRel[0] : docRel;

    return {
      ...(r as unknown as Sale),
      discount_percent: Number(r.discount_percent),
      subtotal: Number(r.subtotal),
      discount_amount: Number(r.discount_amount),
      taxable_amount: Number(r.taxable_amount),
      gst_amount: Number(r.gst_amount),
      round_off: Number(r.round_off),
      total_amount: Number(r.total_amount),
      paid_amount: Number(r.paid_amount),
      customer_name: cust?.name ?? null,
      customer_mobile: cust?.mobile ?? null,
      doctor_name: doc?.name ?? null,
    };
  });
}

export async function getBills(
  search?: string,
  status?: string,
  limit = 100
): Promise<BillListRow[]> {
  await connection();
  const supabase = await createClient();

  let query = supabase
    .from("sales")
    .select("*, customers(name, mobile), doctors(name)")
    .order("bill_date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(limit);

  if (status && ["completed", "cancelled", "amended"].includes(status)) {
    query = query.eq("status", status as SaleStatus);
  }

  const trimmed = search?.trim();
  if (trimmed) {
    const safe = trimmed.replace(/[%_\\]/g, "\\$&");
    query = query.ilike("bill_no", `%${safe}%`);
  }

  const { data, error } = await query;
  if (error) {
    console.error("getBills error:", error.message);
    return [];
  }

  return mapSaleRows((data ?? []) as Record<string, unknown>[]);
}

async function getStorePrintHeader(
  storeId: string,
  fallbackStoreName: string
): Promise<StorePrintHeader> {
  const base: StorePrintHeader = {
    name: fallbackStoreName,
    address: "",
    mobile: "",
    gstin: "",
    drug_license_no: "",
  };

  try {
    const supabase = await createClient();
    const { data: storeRow } = await supabase
      .from("stores")
      .select("name, address, city, state, mobile, gstin, drug_license_no")
      .eq("id", storeId)
      .maybeSingle();

    if (storeRow) {
      const formattedAddress = [storeRow.address, storeRow.city, storeRow.state]
        .filter(Boolean)
        .join(", ");
      const hasDetails =
        Boolean(formattedAddress) ||
        Boolean(storeRow.mobile) ||
        Boolean(storeRow.gstin) ||
        Boolean(storeRow.drug_license_no);

      if (hasDetails) {
        return {
          name: storeRow.name || fallbackStoreName,
          address: formattedAddress,
          mobile: storeRow.mobile || "",
          gstin: storeRow.gstin || "",
          drug_license_no: storeRow.drug_license_no || "",
        };
      }
    }
  } catch {
    // Fall back to shop_requests lookup below
  }

  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return base;
  }

  try {
    const admin = createAdminClient();
    const { data: auditRow } = await admin
      .from("admin_audit_log")
      .select("target_id")
      .eq("action", "shop_request_approved")
      .eq("metadata->>store_id", storeId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!auditRow?.target_id) return base;

    const { data: req } = await admin
      .from("shop_requests")
      .select("shop_name, city, state, mobile, gstin, drug_license_no")
      .eq("id", auditRow.target_id)
      .maybeSingle();

    if (!req) return base;

    return {
      name: req.shop_name || fallbackStoreName,
      address: [req.city, req.state].filter(Boolean).join(", "),
      mobile: req.mobile || "",
      gstin: req.gstin || "",
      drug_license_no: req.drug_license_no || "",
    };
  } catch {
    return base;
  }
}

export async function getBillById(
  id: string,
  storeName: string
): Promise<BillDetail | null> {
  await connection();
  const supabase = await createClient();

  const { data: row, error } = await supabase
    .from("sales")
    .select(
      "*, customers(name, mobile, address, gstin), doctors(name, registration_no)"
    )
    .eq("id", id)
    .maybeSingle();

  if (error || !row) {
    if (error) console.error("getBillById error:", error.message);
    return null;
  }

  const [itemsRes, payRes, storeHeader] = await Promise.all([
    supabase
      .from("sale_items")
      .select("*, products(name, company, hsn_code, unit)")
      .eq("sale_id", id)
      .order("created_at", { ascending: true }),
    supabase
      .from("sale_payments")
      .select("*")
      .eq("sale_id", id)
      .order("created_at", { ascending: true }),
    getStorePrintHeader(row.store_id, storeName),
  ]);

  const custRel = row.customers as
    | { name?: string; mobile?: string; address?: string; gstin?: string }
    | { name?: string; mobile?: string; address?: string; gstin?: string }[]
    | null;
  const cust = Array.isArray(custRel) ? custRel[0] : custRel;

  const docRel = row.doctors as
    | { name?: string; registration_no?: string }
    | { name?: string; registration_no?: string }[]
    | null;
  const doc = Array.isArray(docRel) ? docRel[0] : docRel;

  const items: BillItemDetail[] = (itemsRes.data ?? []).map((it) => {
    const prodRel = it.products as
      | { name?: string; company?: string; hsn_code?: string; unit?: ProductUnit }
      | { name?: string; company?: string; hsn_code?: string; unit?: ProductUnit }[]
      | null;
    const prod = Array.isArray(prodRel) ? prodRel[0] : prodRel;
    return {
      ...(it as SaleItem),
      mrp: Number(it.mrp),
      unit_price: Number(it.unit_price),
      gross_amount: Number(it.gross_amount),
      discount_percent: Number(it.discount_percent),
      discount_amount: Number(it.discount_amount),
      gst_percent: Number(it.gst_percent),
      taxable_amount: Number(it.taxable_amount),
      gst_amount: Number(it.gst_amount),
      line_total: Number(it.line_total),
      product_name: prod?.name ?? "Medicine",
      product_company: prod?.company ?? "",
      product_hsn: prod?.hsn_code ?? "",
      product_unit: prod?.unit ?? "TAB",
    };
  });

  const payments: SalePayment[] = (payRes.data ?? []).map((p) => ({
    ...(p as SalePayment),
    amount: Number(p.amount),
  }));

  return {
    sale: {
      ...(row as Sale),
      discount_percent: Number(row.discount_percent),
      subtotal: Number(row.subtotal),
      discount_amount: Number(row.discount_amount),
      taxable_amount: Number(row.taxable_amount),
      gst_amount: Number(row.gst_amount),
      round_off: Number(row.round_off),
      total_amount: Number(row.total_amount),
      paid_amount: Number(row.paid_amount),
      customer_name: cust?.name ?? null,
      customer_mobile: cust?.mobile ?? null,
      customer_address: cust?.address ?? null,
      customer_gstin: cust?.gstin ?? null,
      doctor_name: doc?.name ?? null,
      doctor_registration_no: doc?.registration_no ?? null,
    },
    items,
    payments,
    storeHeader,
  };
}

export async function getBillForAmend(
  id: string
): Promise<AmendSeedData | null> {
  await connection();
  const supabase = await createClient();

  const { data: sale, error } = await supabase
    .from("sales")
    .select("*")
    .eq("id", id)
    .eq("status", "completed")
    .maybeSingle();

  if (error || !sale) return null;

  const { data: itemRows } = await supabase
    .from("sale_items")
    .select("product_id, requested_strips, requested_tabs")
    .eq("sale_id", id)
    .order("created_at", { ascending: true });

  // Deduplicate split batch rows back into product-level (strips, tabs)
  const seenProducts = new Set<string>();
  const items: AmendSeedData["items"] = [];
  for (const row of itemRows ?? []) {
    if (seenProducts.has(row.product_id)) continue;
    seenProducts.add(row.product_id);
    items.push({
      product_id: row.product_id,
      strips: Number(row.requested_strips),
      tabs: Number(row.requested_tabs),
    });
  }

  return {
    saleId: sale.id,
    billNo: sale.bill_no,
    customerId: sale.customer_id,
    doctorId: sale.doctor_id,
    paymentMode: sale.payment_mode as SalePaymentMode,
    discountPercent: Number(sale.discount_percent),
    paidAmount: Number(sale.paid_amount),
    notes: sale.notes || "",
    items,
  };
}
