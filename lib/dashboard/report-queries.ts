import "server-only";
import { connection } from "next/server";
import { todayIstIso } from "@/lib/dashboard/cashbook-queries";
import {
  getInventoryOverview,
  type ProductStockRow,
} from "@/lib/dashboard/inventory-queries";
import { describeSignedBalance } from "@/lib/dashboard/ledger-utils";
import { getPartiesWithBalance } from "@/lib/dashboard/party-queries";
import { createClient } from "@/lib/supabase/server";

export interface DailySalesDayRow {
  date: string;
  billsCount: number;
  cashCollected: number;
  upiCollected: number;
  cardCollected: number;
  bankCollected: number;
  creditIssued: number;
  taxableAmount: number;
  gstAmount: number;
  grossSales: number;
  salesReturnsTotal: number;
  netSales: number;
}

export interface DailySaleBillRow {
  id: string;
  bill_no: string;
  bill_date: string;
  ist_date: string;
  customer_name: string;
  doctor_name: string;
  payment_mode: string;
  taxable_amount: number;
  gst_amount: number;
  total_amount: number;
  paid_amount: number;
  credit_balance: number;
  status: string;
}

export interface PurchaseRegisterRow {
  id: string;
  invoice_date: string;
  invoice_no: string;
  supplier_id: string;
  supplier_name: string;
  supplier_gstin: string;
  items_count: number;
  subtotal: number;
  discount_amount: number;
  taxable_amount: number;
  gst_amount: number;
  total_amount: number;
  paid_amount: number;
  balance_amount: number;
  payment_status: string;
}

export interface StockReportRow extends ProductStockRow {
  hsn_code: string;
  gst_percent: number;
}

export interface PartyOutstandingRow {
  id: string;
  name: string;
  mobile: string;
  gstin: string;
  openingSigned: number;
  totalDebit: number;
  totalCredit: number;
  closingSigned: number;
  closingAmount: number;
  closingType: "credit" | "debit" | "settled";
  statusLabel: string;
}

function toIstDate(isoTs: string): string {
  const ms = Date.parse(isoTs);
  if (Number.isNaN(ms)) return isoTs.slice(0, 10);
  return new Date(ms + 330 * 60 * 1000).toISOString().slice(0, 10);
}

function r2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function defaultReportDateRange(): { fromDate: string; toDate: string } {
  const today = todayIstIso();
  return {
    fromDate: `${today.slice(0, 7)}-01`,
    toDate: today,
  };
}

export async function getDailySalesReport(
  fromDate: string,
  toDate: string
): Promise<{
  dayRows: DailySalesDayRow[];
  billRows: DailySaleBillRow[];
}> {
  await connection();
  const supabase = await createClient();

  const istStart = `${fromDate}T00:00:00+05:30`;
  const istEnd = `${toDate}T23:59:59.999+05:30`;

  const [salesRes, returnsRes] = await Promise.all([
    supabase
      .from("sales")
      .select(
        "id, bill_no, bill_date, payment_mode, taxable_amount, gst_amount, total_amount, paid_amount, status, customer:customers(name), doctor:doctors(name)"
      )
      .gte("bill_date", istStart)
      .lte("bill_date", istEnd)
      .eq("status", "completed")
      .order("bill_date", { ascending: false })
      .limit(1000),
    supabase
      .from("sales_returns")
      .select("id, return_date, total_amount")
      .gte("return_date", istStart)
      .lte("return_date", istEnd)
      .limit(1000),
  ]);

  if (salesRes.error) {
    console.error("getDailySalesReport:", salesRes.error.message);
  }

  const dayMap = new Map<string, DailySalesDayRow>();
  const billRows: DailySaleBillRow[] = [];

  function ensureDay(d: string): DailySalesDayRow {
    let row = dayMap.get(d);
    if (!row) {
      row = {
        date: d,
        billsCount: 0,
        cashCollected: 0,
        upiCollected: 0,
        cardCollected: 0,
        bankCollected: 0,
        creditIssued: 0,
        taxableAmount: 0,
        gstAmount: 0,
        grossSales: 0,
        salesReturnsTotal: 0,
        netSales: 0,
      };
      dayMap.set(d, row);
    }
    return row;
  }

  for (const s of salesRes.data ?? []) {
    const istDate = toIstDate(String(s.bill_date));
    const custJoin = s.customer as { name?: string } | { name?: string }[] | null;
    const docJoin = s.doctor as { name?: string } | { name?: string }[] | null;
    const custName =
      (Array.isArray(custJoin) ? custJoin[0]?.name : custJoin?.name) || "Walk-in";
    const docName =
      (Array.isArray(docJoin) ? docJoin[0]?.name : docJoin?.name) || "-";

    const taxable = Number(s.taxable_amount ?? 0);
    const gst = Number(s.gst_amount ?? 0);
    const total = Number(s.total_amount ?? 0);
    const paid = Number(s.paid_amount ?? 0);
    const creditBal = Math.max(0, r2(total - paid));

    billRows.push({
      id: String(s.id),
      bill_no: String(s.bill_no),
      bill_date: String(s.bill_date),
      ist_date: istDate,
      customer_name: custName,
      doctor_name: docName,
      payment_mode: String(s.payment_mode),
      taxable_amount: taxable,
      gst_amount: gst,
      total_amount: total,
      paid_amount: paid,
      credit_balance: creditBal,
      status: String(s.status),
    });

    const dRow = ensureDay(istDate);
    dRow.billsCount += 1;
    dRow.taxableAmount = r2(dRow.taxableAmount + taxable);
    dRow.gstAmount = r2(dRow.gstAmount + gst);
    dRow.grossSales = r2(dRow.grossSales + total);
    dRow.creditIssued = r2(dRow.creditIssued + creditBal);

    if (s.payment_mode === "Cash") dRow.cashCollected = r2(dRow.cashCollected + paid);
    else if (s.payment_mode === "UPI") dRow.upiCollected = r2(dRow.upiCollected + paid);
    else if (s.payment_mode === "Card") dRow.cardCollected = r2(dRow.cardCollected + paid);
    else if (s.payment_mode === "Bank Transfer") dRow.bankCollected = r2(dRow.bankCollected + paid);
    else dRow.cashCollected = r2(dRow.cashCollected + paid);
  }

  for (const r of returnsRes.data ?? []) {
    const istDate = toIstDate(String(r.return_date));
    const dRow = ensureDay(istDate);
    dRow.salesReturnsTotal = r2(dRow.salesReturnsTotal + Number(r.total_amount ?? 0));
  }

  const dayRows = Array.from(dayMap.values())
    .map((d) => ({
      ...d,
      netSales: r2(d.grossSales - d.salesReturnsTotal),
    }))
    .sort((a, b) => b.date.localeCompare(a.date));

  return { dayRows, billRows };
}

export async function getPurchaseRegisterReport(
  fromDate: string,
  toDate: string
): Promise<PurchaseRegisterRow[]> {
  await connection();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("purchases")
    .select(
      "id, invoice_date, invoice_no, supplier_id, subtotal, discount_amount, taxable_amount, gst_amount, total_amount, paid_amount, payment_status, supplier:suppliers(name, gstin), purchase_items(id)"
    )
    .gte("invoice_date", fromDate)
    .lte("invoice_date", toDate)
    .order("invoice_date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(1000);

  if (error) {
    console.error("getPurchaseRegisterReport:", error.message);
    return [];
  }

  return (data ?? []).map((p) => {
    const supJoin = p.supplier as
      | { name?: string; gstin?: string }
      | { name?: string; gstin?: string }[]
      | null;
    const sup = Array.isArray(supJoin) ? supJoin[0] : supJoin;
    const itemsArr = Array.isArray(p.purchase_items) ? p.purchase_items : [];
    const total = Number(p.total_amount ?? 0);
    const paid = Number(p.paid_amount ?? 0);

    return {
      id: String(p.id),
      invoice_date: String(p.invoice_date),
      invoice_no: String(p.invoice_no),
      supplier_id: String(p.supplier_id),
      supplier_name: sup?.name ?? "Unknown Supplier",
      supplier_gstin: sup?.gstin ?? "",
      items_count: itemsArr.length,
      subtotal: Number(p.subtotal ?? 0),
      discount_amount: Number(p.discount_amount ?? 0),
      taxable_amount: Number(p.taxable_amount ?? 0),
      gst_amount: Number(p.gst_amount ?? 0),
      total_amount: total,
      paid_amount: paid,
      balance_amount: Math.max(0, r2(total - paid)),
      payment_status: String(p.payment_status),
    };
  });
}

export async function getStockReportData(search?: string): Promise<{
  rows: StockReportRow[];
  summary: Awaited<ReturnType<typeof getInventoryOverview>>["summary"];
}> {
  await connection();
  const supabase = await createClient();

  const [inv, prodsRes] = await Promise.all([
    getInventoryOverview(search),
    supabase.from("products").select("id, hsn_code, gst_percent").limit(5000),
  ]);

  const prodMeta = new Map<string, { hsn_code: string; gst_percent: number }>();
  for (const p of prodsRes.data ?? []) {
    prodMeta.set(String(p.id), {
      hsn_code: String(p.hsn_code ?? ""),
      gst_percent: Number(p.gst_percent ?? 12),
    });
  }

  const rows: StockReportRow[] = inv.productRows.map((row) => {
    const meta = prodMeta.get(row.product_id);
    return {
      ...row,
      hsn_code: meta?.hsn_code ?? "",
      gst_percent: meta?.gst_percent ?? 12,
    };
  });

  return { rows, summary: inv.summary };
}

export async function getPartyOutstandingReport(
  partyType: "customer" | "supplier"
): Promise<PartyOutstandingRow[]> {
  const parties = await getPartiesWithBalance(partyType, undefined, 2000);

  return parties.map((p) => {
    const desc = describeSignedBalance(p.balance.closingSigned, partyType);
    return {
      id: p.id,
      name: p.name,
      mobile: p.mobile,
      gstin: p.gstin,
      openingSigned: p.balance.openingSigned,
      totalDebit: p.balance.totalDebit,
      totalCredit: p.balance.totalCredit,
      closingSigned: p.balance.closingSigned,
      closingAmount: p.balance.closingAmount,
      closingType: p.balance.closingType,
      statusLabel: desc.label,
    };
  });
}
