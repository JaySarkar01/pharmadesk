import "server-only";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { todayIstIso } from "@/lib/utils";
import type { DayClosing, Expense, ExpenseCategory, ExpensePaymentMode } from "@/types";

export { todayIstIso };

export interface DailyCashbookSummary {
  date: string;
  opening_cash: number;
  bills_count: number;
  gross_sales: number;
  cash_sales: number;
  upi_sales: number;
  card_sales: number;
  bank_sales: number;
  credit_bills: number;
  customer_receipts_cash: number;
  customer_receipts_upi: number;
  customer_receipts_card: number;
  customer_receipts_bank: number;
  customer_receipts_digital: number;
  purchase_return_cash: number;
  purchase_return_upi: number;
  purchase_return_card: number;
  purchase_return_bank: number;
  purchase_return_digital: number;
  sales_refunds_cash: number;
  sales_refunds_upi: number;
  sales_refunds_card: number;
  sales_refunds_bank: number;
  sales_refunds_digital: number;
  supplier_payments_cash: number;
  supplier_payments_upi: number;
  supplier_payments_card: number;
  supplier_payments_bank: number;
  supplier_payments_digital: number;
  cash_expenses: number;
  expenses_upi: number;
  expenses_card: number;
  expenses_bank: number;
  digital_expenses: number;
  cash_inflows: number;
  cash_outflows: number;
  expected_closing_cash: number;
  net_upi: number;
  net_card: number;
  net_bank: number;
  is_closed: boolean;
  closing: {
    id: string;
    opening_cash: number;
    expected_closing_cash: number;
    physical_cash_counted: number;
    cash_variance: number;
    notes: string;
    closed_at: string;
  } | null;
}

export interface CashbookEntryRow {
  id: string;
  time_label: string;
  reference_no: string;
  particulars: string;
  category:
    | "Sale"
    | "Refund"
    | "Customer Receipt"
    | "Supplier Payment"
    | "Purchase Return Refund"
    | "Expense";
  payment_mode: string;
  inflow: number;
  outflow: number;
  sort_ts: string;
}

function formatIstTime(isoTs: string): string {
  try {
    return new Date(isoTs).toLocaleTimeString("en-IN", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

export async function getDailyCashbookPageData(dateParam?: string): Promise<{
  date: string;
  summary: DailyCashbookSummary;
  entries: CashbookEntryRow[];
  expenses: Expense[];
  recentClosings: DayClosing[];
}> {
  await connection();
  const targetDate =
    dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam)
      ? dateParam
      : todayIstIso();

  const supabase = await createClient();

  const istStart = `${targetDate}T00:00:00+05:30`;
  const istEnd = `${targetDate}T23:59:59.999+05:30`;

  const [rpcRes, paymentsRes, ledgerRes, expensesRes, closingsRes] =
    await Promise.all([
      supabase.rpc("get_daily_cashbook", { p_date: targetDate }),
      supabase
        .from("sale_payments")
        .select(
          "id, payment_date, payment_mode, amount, reference_no, notes, sale:sales(bill_no, payment_mode, customer:customers(name))"
        )
        .gte("payment_date", istStart)
        .lte("payment_date", istEnd)
        .order("payment_date", { ascending: false }),
      supabase
        .from("party_ledger_entries")
        .select(
          "id, party_type, entry_type, amount, reference_type, reference_no, payment_mode, notes, created_at, supplier:suppliers(name), customer:customers(name)"
        )
        .eq("entry_date", targetDate)
        .in("reference_type", ["receipt", "payment"])
        .order("created_at", { ascending: false }),
      supabase
        .from("expenses")
        .select("*")
        .eq("expense_date", targetDate)
        .order("created_at", { ascending: false }),
      supabase
        .from("day_closings")
        .select("*")
        .order("closing_date", { ascending: false })
        .limit(30),
    ]);

  const rawSummary = (rpcRes.data ?? {}) as Record<string, unknown>;
  if (rpcRes.error) {
    console.error("get_daily_cashbook:", rpcRes.error.message);
  }

  const closingObj = rawSummary.closing as Record<string, unknown> | null;

  const summary: DailyCashbookSummary = {
    date: String(rawSummary.date ?? targetDate),
    opening_cash: Number(rawSummary.opening_cash ?? 0),
    bills_count: Number(rawSummary.bills_count ?? 0),
    gross_sales: Number(rawSummary.gross_sales ?? 0),
    cash_sales: Number(rawSummary.cash_sales ?? 0),
    upi_sales: Number(rawSummary.upi_sales ?? 0),
    card_sales: Number(rawSummary.card_sales ?? 0),
    bank_sales: Number(rawSummary.bank_sales ?? 0),
    credit_bills: Number(rawSummary.credit_bills ?? 0),
    customer_receipts_cash: Number(rawSummary.customer_receipts_cash ?? 0),
    customer_receipts_upi: Number(rawSummary.customer_receipts_upi ?? 0),
    customer_receipts_card: Number(rawSummary.customer_receipts_card ?? 0),
    customer_receipts_bank: Number(rawSummary.customer_receipts_bank ?? 0),
    customer_receipts_digital: Number(rawSummary.customer_receipts_digital ?? 0),
    purchase_return_cash: Number(rawSummary.purchase_return_cash ?? 0),
    purchase_return_upi: Number(rawSummary.purchase_return_upi ?? 0),
    purchase_return_card: Number(rawSummary.purchase_return_card ?? 0),
    purchase_return_bank: Number(rawSummary.purchase_return_bank ?? 0),
    purchase_return_digital: Number(rawSummary.purchase_return_digital ?? 0),
    sales_refunds_cash: Number(rawSummary.sales_refunds_cash ?? 0),
    sales_refunds_upi: Number(rawSummary.sales_refunds_upi ?? 0),
    sales_refunds_card: Number(rawSummary.sales_refunds_card ?? 0),
    sales_refunds_bank: Number(rawSummary.sales_refunds_bank ?? 0),
    sales_refunds_digital: Number(rawSummary.sales_refunds_digital ?? 0),
    supplier_payments_cash: Number(rawSummary.supplier_payments_cash ?? 0),
    supplier_payments_upi: Number(rawSummary.supplier_payments_upi ?? 0),
    supplier_payments_card: Number(rawSummary.supplier_payments_card ?? 0),
    supplier_payments_bank: Number(rawSummary.supplier_payments_bank ?? 0),
    supplier_payments_digital: Number(rawSummary.supplier_payments_digital ?? 0),
    cash_expenses: Number(rawSummary.cash_expenses ?? 0),
    expenses_upi: Number(rawSummary.expenses_upi ?? 0),
    expenses_card: Number(rawSummary.expenses_card ?? 0),
    expenses_bank: Number(rawSummary.expenses_bank ?? 0),
    digital_expenses: Number(rawSummary.digital_expenses ?? 0),
    cash_inflows: Number(rawSummary.cash_inflows ?? 0),
    cash_outflows: Number(rawSummary.cash_outflows ?? 0),
    expected_closing_cash: Number(rawSummary.expected_closing_cash ?? 0),
    net_upi: Number(rawSummary.net_upi ?? 0),
    net_card: Number(rawSummary.net_card ?? 0),
    net_bank: Number(rawSummary.net_bank ?? 0),
    is_closed: Boolean(rawSummary.is_closed),
    closing: closingObj
      ? {
          id: String(closingObj.id),
          opening_cash: Number(closingObj.opening_cash ?? 0),
          expected_closing_cash: Number(closingObj.expected_closing_cash ?? 0),
          physical_cash_counted: Number(closingObj.physical_cash_counted ?? 0),
          cash_variance: Number(closingObj.cash_variance ?? 0),
          notes: String(closingObj.notes ?? ""),
          closed_at: String(closingObj.closed_at ?? ""),
        }
      : null,
  };

  const entries: CashbookEntryRow[] = [];

  for (const row of paymentsRes.data ?? []) {
    const amt = Number(row.amount ?? 0);
    const saleJoin = row.sale as
      | {
          bill_no?: string;
          payment_mode?: string;
          customer?: { name?: string } | { name?: string }[] | null;
        }
      | {
          bill_no?: string;
          payment_mode?: string;
          customer?: { name?: string } | { name?: string }[] | null;
        }[]
      | null;
    const saleObj = Array.isArray(saleJoin) ? saleJoin[0] : saleJoin;
    const custJoin = saleObj?.customer;
    const custName = Array.isArray(custJoin)
      ? custJoin[0]?.name
      : custJoin?.name;

    const effectiveMode =
      row.payment_mode === "Adjustment"
        ? saleObj?.payment_mode && saleObj.payment_mode !== "Credit"
          ? saleObj.payment_mode
          : "Cash"
        : row.payment_mode === "Credit"
          ? "Cash"
          : row.payment_mode;

    entries.push({
      id: `sp-${row.id}`,
      time_label: formatIstTime(row.payment_date),
      reference_no: row.reference_no || saleObj?.bill_no || "-",
      particulars:
        amt >= 0
          ? `Bill ${saleObj?.bill_no ?? row.reference_no}${custName ? ` (${custName})` : " (Walk-in)"}`
          : row.notes || `Refund / Reversal (${saleObj?.bill_no ?? row.reference_no})`,
      category: amt >= 0 ? "Sale" : "Refund",
      payment_mode: String(effectiveMode),
      inflow: amt >= 0 ? amt : 0,
      outflow: amt < 0 ? Math.abs(amt) : 0,
      sort_ts: String(row.payment_date),
    });
  }

  for (const row of ledgerRes.data ?? []) {
    const notes = String(row.notes ?? "");
    if (
      row.party_type === "customer" &&
      row.reference_type === "receipt" &&
      notes.startsWith("Receipt on Bill ")
    ) {
      continue;
    }

    const supJoin = row.supplier as { name?: string } | { name?: string }[] | null;
    const custJoin = row.customer as { name?: string } | { name?: string }[] | null;
    const partyName =
      row.party_type === "supplier"
        ? (Array.isArray(supJoin) ? supJoin[0]?.name : supJoin?.name) ?? "Supplier"
        : (Array.isArray(custJoin) ? custJoin[0]?.name : custJoin?.name) ?? "Customer";

    const amt = Number(row.amount ?? 0);
    if (row.party_type === "customer" && row.reference_type === "receipt" && row.entry_type === "credit") {
      entries.push({
        id: `ple-${row.id}`,
        time_label: formatIstTime(row.created_at),
        reference_no: row.reference_no || "Receipt",
        particulars: `Customer Receipt: ${partyName}${notes ? ` - ${notes}` : ""}`,
        category: "Customer Receipt",
        payment_mode: String(row.payment_mode || "Cash"),
        inflow: amt,
        outflow: 0,
        sort_ts: String(row.created_at),
      });
    } else if (row.party_type === "supplier" && row.reference_type === "receipt" && row.entry_type === "credit") {
      entries.push({
        id: `ple-${row.id}`,
        time_label: formatIstTime(row.created_at),
        reference_no: row.reference_no || "PR Refund",
        particulars: `Supplier Refund: ${partyName}${notes ? ` - ${notes}` : ""}`,
        category: "Purchase Return Refund",
        payment_mode: String(row.payment_mode || "Cash"),
        inflow: amt,
        outflow: 0,
        sort_ts: String(row.created_at),
      });
    } else if (row.party_type === "supplier" && row.reference_type === "payment" && row.entry_type === "debit") {
      entries.push({
        id: `ple-${row.id}`,
        time_label: formatIstTime(row.created_at),
        reference_no: row.reference_no || "Payment",
        particulars: `Supplier Payment: ${partyName}${notes ? ` - ${notes}` : ""}`,
        category: "Supplier Payment",
        payment_mode: String(row.payment_mode || "Cash"),
        inflow: 0,
        outflow: amt,
        sort_ts: String(row.created_at),
      });
    }
  }

  const expenses: Expense[] = (expensesRes.data ?? []).map((e) => ({
    id: String(e.id),
    store_id: String(e.store_id),
    expense_date: String(e.expense_date),
    category: e.category as ExpenseCategory,
    payment_mode: e.payment_mode as ExpensePaymentMode,
    amount: Number(e.amount ?? 0),
    paid_to: String(e.paid_to ?? ""),
    reference_no: String(e.reference_no ?? ""),
    notes: String(e.notes ?? ""),
    created_by: e.created_by ? String(e.created_by) : null,
    created_at: String(e.created_at),
  }));

  for (const exp of expenses) {
    entries.push({
      id: `exp-${exp.id}`,
      time_label: formatIstTime(exp.created_at),
      reference_no: exp.reference_no || exp.category,
      particulars: `Expense (${exp.category})${exp.paid_to ? ` - ${exp.paid_to}` : ""}${exp.notes ? `: ${exp.notes}` : ""}`,
      category: "Expense",
      payment_mode: exp.payment_mode,
      inflow: 0,
      outflow: exp.amount,
      sort_ts: exp.created_at,
    });
  }

  entries.sort((a, b) => b.sort_ts.localeCompare(a.sort_ts));

  const recentClosings: DayClosing[] = (closingsRes.data ?? []).map((c) => ({
    id: String(c.id),
    store_id: String(c.store_id),
    closing_date: String(c.closing_date),
    opening_cash: Number(c.opening_cash ?? 0),
    cash_sales: Number(c.cash_sales ?? 0),
    upi_sales: Number(c.upi_sales ?? 0),
    card_sales: Number(c.card_sales ?? 0),
    bank_sales: Number(c.bank_sales ?? 0),
    credit_bills: Number(c.credit_bills ?? 0),
    customer_receipts_cash: Number(c.customer_receipts_cash ?? 0),
    customer_receipts_digital: Number(c.customer_receipts_digital ?? 0),
    purchase_return_cash: Number(c.purchase_return_cash ?? 0),
    sales_refunds_cash: Number(c.sales_refunds_cash ?? 0),
    sales_refunds_digital: Number(c.sales_refunds_digital ?? 0),
    supplier_payments_cash: Number(c.supplier_payments_cash ?? 0),
    supplier_payments_digital: Number(c.supplier_payments_digital ?? 0),
    cash_expenses: Number(c.cash_expenses ?? 0),
    digital_expenses: Number(c.digital_expenses ?? 0),
    expected_closing_cash: Number(c.expected_closing_cash ?? 0),
    physical_cash_counted: Number(c.physical_cash_counted ?? 0),
    cash_variance: Number(c.cash_variance ?? 0),
    notes: String(c.notes ?? ""),
    closed_by: c.closed_by ? String(c.closed_by) : null,
    closed_at: String(c.closed_at),
    updated_at: String(c.updated_at),
  }));

  return {
    date: targetDate,
    summary,
    entries,
    expenses,
    recentClosings,
  };
}
