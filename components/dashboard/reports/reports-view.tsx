"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Boxes,
  CalendarRange,
  FileSpreadsheet,
  Search,
  ShoppingBag,
  TrendingUp,
  Truck,
  Users,
} from "lucide-react";
import { ExportButtons } from "@/components/dashboard/reports/export-buttons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { InventorySummary } from "@/lib/dashboard/inventory-queries";
import { formatInr } from "@/lib/dashboard/ledger-utils";
import type {
  DailySaleBillRow,
  DailySalesDayRow,
  PartyOutstandingRow,
  PurchaseRegisterRow,
  StockReportRow,
} from "@/lib/dashboard/report-queries";
import type { ExportOptions } from "@/lib/export/export-utils";
import { cn } from "@/lib/utils";

export type ReportTabKey =
  | "sales"
  | "purchases"
  | "stock"
  | "customers"
  | "suppliers";

function r2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function ReportsView({
  storeName,
  activeTab,
  fromDate,
  toDate,
  salesDays,
  salesBills,
  purchases,
  stockRows,
  stockSummary,
  customersOutstanding,
  suppliersOutstanding,
}: {
  storeName: string;
  activeTab: ReportTabKey;
  fromDate: string;
  toDate: string;
  salesDays: DailySalesDayRow[];
  salesBills: DailySaleBillRow[];
  purchases: PurchaseRegisterRow[];
  stockRows: StockReportRow[];
  stockSummary: InventorySummary;
  customersOutstanding: PartyOutstandingRow[];
  suppliersOutstanding: PartyOutstandingRow[];
}) {
  const router = useRouter();
  const [rangeFrom, setRangeFrom] = useState(fromDate);
  const [rangeTo, setRangeTo] = useState(toDate);
  const [salesMode, setSalesMode] = useState<"daily" | "bills">("daily");
  const [searchTerm, setSearchTerm] = useState("");
  const [stockFilter, setStockFilter] = useState<
    "all" | "in_stock" | "low_stock" | "expired" | "zero"
  >("all");
  const [partyFilter, setPartyFilter] = useState<
    "outstanding" | "all" | "advance" | "settled"
  >("outstanding");

  function switchTab(tab: ReportTabKey) {
    setSearchTerm("");
    router.push(`/dashboard/reports?tab=${tab}&from=${rangeFrom}&to=${rangeTo}`);
  }

  function applyDateRange(e: React.FormEvent) {
    e.preventDefault();
    router.push(
      `/dashboard/reports?tab=${activeTab}&from=${rangeFrom}&to=${rangeTo}`
    );
  }

  const q = searchTerm.trim().toLowerCase();

  // Filtered datasets
  const filteredPurchases = purchases.filter(
    (p) =>
      !q ||
      p.supplier_name.toLowerCase().includes(q) ||
      p.invoice_no.toLowerCase().includes(q) ||
      p.supplier_gstin.toLowerCase().includes(q)
  );

  const filteredStock = stockRows.filter((s) => {
    if (
      q &&
      !s.name.toLowerCase().includes(q) &&
      !s.company.toLowerCase().includes(q) &&
      !s.composition.toLowerCase().includes(q) &&
      !s.hsn_code.toLowerCase().includes(q)
    ) {
      return false;
    }
    if (stockFilter === "in_stock") return s.unexpired_units > 0;
    if (stockFilter === "low_stock") return s.is_low_stock;
    if (stockFilter === "expired") return s.expired_units > 0;
    if (stockFilter === "zero") return s.unexpired_units === 0;
    return true;
  });

  const filteredCustomers = customersOutstanding.filter((c) => {
    if (
      q &&
      !c.name.toLowerCase().includes(q) &&
      !c.mobile.toLowerCase().includes(q)
    ) {
      return false;
    }
    if (partyFilter === "outstanding") return c.closingType === "debit";
    if (partyFilter === "advance") return c.closingType === "credit";
    if (partyFilter === "settled") return c.closingType === "settled";
    return true;
  });

  const filteredSuppliers = suppliersOutstanding.filter((s) => {
    if (
      q &&
      !s.name.toLowerCase().includes(q) &&
      !s.mobile.toLowerCase().includes(q)
    ) {
      return false;
    }
    if (partyFilter === "outstanding") return s.closingType === "credit";
    if (partyFilter === "advance") return s.closingType === "debit";
    if (partyFilter === "settled") return s.closingType === "settled";
    return true;
  });

  // Totals
  const salesTotals = salesDays.reduce(
    (acc, d) => ({
      bills: acc.bills + d.billsCount,
      cash: r2(acc.cash + d.cashCollected),
      upi: r2(acc.upi + d.upiCollected),
      card: r2(acc.card + d.cardCollected),
      bank: r2(acc.bank + d.bankCollected),
      credit: r2(acc.credit + d.creditIssued),
      taxable: r2(acc.taxable + d.taxableAmount),
      gst: r2(acc.gst + d.gstAmount),
      gross: r2(acc.gross + d.grossSales),
      returns: r2(acc.returns + d.salesReturnsTotal),
      net: r2(acc.net + d.netSales),
    }),
    {
      bills: 0,
      cash: 0,
      upi: 0,
      card: 0,
      bank: 0,
      credit: 0,
      taxable: 0,
      gst: 0,
      gross: 0,
      returns: 0,
      net: 0,
    }
  );

  const purchaseTotals = filteredPurchases.reduce(
    (acc, p) => ({
      items: acc.items + p.items_count,
      taxable: r2(acc.taxable + p.taxable_amount),
      gst: r2(acc.gst + p.gst_amount),
      total: r2(acc.total + p.total_amount),
      paid: r2(acc.paid + p.paid_amount),
      balance: r2(acc.balance + p.balance_amount),
    }),
    { items: 0, taxable: 0, gst: 0, total: 0, paid: 0, balance: 0 }
  );

  const stockTotals = filteredStock.reduce(
    (acc, s) => ({
      unexpired: acc.unexpired + s.unexpired_units,
      expired: acc.expired + s.expired_units,
      cost: r2(acc.cost + s.stock_value_cost),
      mrp: r2(acc.mrp + s.stock_value_mrp),
    }),
    { unexpired: 0, expired: 0, cost: 0, mrp: 0 }
  );

  const custTotals = customersOutstanding.reduce(
    (acc, c) => ({
      receivable: r2(
        acc.receivable + (c.closingType === "debit" ? c.closingAmount : 0)
      ),
      advance: r2(
        acc.advance + (c.closingType === "credit" ? c.closingAmount : 0)
      ),
      receivableCount:
        acc.receivableCount + (c.closingType === "debit" ? 1 : 0),
    }),
    { receivable: 0, advance: 0, receivableCount: 0 }
  );

  const supTotals = suppliersOutstanding.reduce(
    (acc, s) => ({
      payable: r2(
        acc.payable + (s.closingType === "credit" ? s.closingAmount : 0)
      ),
      advance: r2(
        acc.advance + (s.closingType === "debit" ? s.closingAmount : 0)
      ),
      payableCount: acc.payableCount + (s.closingType === "credit" ? 1 : 0),
    }),
    { payable: 0, advance: 0, payableCount: 0 }
  );

  function getExportOptions(): ExportOptions {
    if (activeTab === "sales") {
      if (salesMode === "bills") {
        const bTaxable = salesBills.reduce((s, b) => s + b.taxable_amount, 0);
        const bGst = salesBills.reduce((s, b) => s + b.gst_amount, 0);
        const bTotal = salesBills.reduce((s, b) => s + b.total_amount, 0);
        const bPaid = salesBills.reduce((s, b) => s + b.paid_amount, 0);
        const bCredit = salesBills.reduce((s, b) => s + b.credit_balance, 0);
        return {
          filename: `sales-bills-${fromDate}-to-${toDate}`,
          sheetName: "Bill Register",
          storeName,
          title: "Sales Bill Register",
          subtitle: `Period: ${fromDate} to ${toDate}`,
          orientation: "landscape",
          columns: [
            { key: "date", header: "Date", width: 12 },
            { key: "bill_no", header: "Bill No", width: 12 },
            { key: "customer", header: "Customer", width: 24 },
            { key: "mode", header: "Mode", width: 13 },
            { key: "taxable", header: "Taxable", align: "right", width: 13 },
            { key: "gst", header: "GST", align: "right", width: 11 },
            { key: "total", header: "Total", align: "right", width: 13 },
            { key: "paid", header: "Paid", align: "right", width: 13 },
            { key: "credit", header: "Credit", align: "right", width: 13 },
          ],
          rows: salesBills.map((b) => ({
            date: b.ist_date,
            bill_no: b.bill_no,
            customer: b.customer_name,
            mode: b.payment_mode,
            taxable: b.taxable_amount,
            gst: b.gst_amount,
            total: b.total_amount,
            paid: b.paid_amount,
            credit: b.credit_balance,
          })),
          summaryRows: [
            {
              date: "TOTAL",
              bill_no: `${salesBills.length} bills`,
              customer: "",
              mode: "",
              taxable: r2(bTaxable),
              gst: r2(bGst),
              total: r2(bTotal),
              paid: r2(bPaid),
              credit: r2(bCredit),
            },
          ],
        };
      }

      return {
        filename: `daily-sales-${fromDate}-to-${toDate}`,
        sheetName: "Daily Sales",
        storeName,
        title: "Daily Sales Summary Report",
        subtitle: `Period: ${fromDate} to ${toDate}`,
        orientation: "landscape",
        columns: [
          { key: "date", header: "Date", width: 12 },
          { key: "bills", header: "Bills", align: "right", width: 8 },
          { key: "cash", header: "Cash", align: "right", width: 12 },
          { key: "upi", header: "UPI", align: "right", width: 12 },
          { key: "card", header: "Card", align: "right", width: 12 },
          { key: "credit", header: "Credit", align: "right", width: 12 },
          { key: "taxable", header: "Taxable", align: "right", width: 13 },
          { key: "gst", header: "GST", align: "right", width: 11 },
          { key: "gross", header: "Gross Sales", align: "right", width: 13 },
          { key: "returns", header: "Returns", align: "right", width: 12 },
          { key: "net", header: "Net Sales", align: "right", width: 13 },
        ],
        rows: salesDays.map((d) => ({
          date: d.date,
          bills: d.billsCount,
          cash: d.cashCollected,
          upi: d.upiCollected,
          card: d.cardCollected + d.bankCollected,
          credit: d.creditIssued,
          taxable: d.taxableAmount,
          gst: d.gstAmount,
          gross: d.grossSales,
          returns: d.salesReturnsTotal,
          net: d.netSales,
        })),
        summaryRows: [
          {
            date: "TOTAL",
            bills: salesTotals.bills,
            cash: salesTotals.cash,
            upi: salesTotals.upi,
            card: r2(salesTotals.card + salesTotals.bank),
            credit: salesTotals.credit,
            taxable: salesTotals.taxable,
            gst: salesTotals.gst,
            gross: salesTotals.gross,
            returns: salesTotals.returns,
            net: salesTotals.net,
          },
        ],
      };
    }

    if (activeTab === "purchases") {
      return {
        filename: `purchase-register-${fromDate}-to-${toDate}`,
        sheetName: "Purchase Register",
        storeName,
        title: "Purchase Register Report",
        subtitle: `Period: ${fromDate} to ${toDate}`,
        orientation: "landscape",
        columns: [
          { key: "date", header: "Inv Date", width: 12 },
          { key: "invoice_no", header: "Invoice No", width: 16 },
          { key: "supplier", header: "Supplier", width: 26 },
          { key: "gstin", header: "GSTIN", width: 17 },
          { key: "items", header: "Lines", align: "right", width: 8 },
          { key: "taxable", header: "Taxable", align: "right", width: 13 },
          { key: "gst", header: "GST", align: "right", width: 11 },
          { key: "total", header: "Total", align: "right", width: 13 },
          { key: "paid", header: "Paid", align: "right", width: 13 },
          { key: "balance", header: "Balance", align: "right", width: 13 },
          { key: "status", header: "Status", width: 10 },
        ],
        rows: filteredPurchases.map((p) => ({
          date: p.invoice_date,
          invoice_no: p.invoice_no,
          supplier: p.supplier_name,
          gstin: p.supplier_gstin,
          items: p.items_count,
          taxable: p.taxable_amount,
          gst: p.gst_amount,
          total: p.total_amount,
          paid: p.paid_amount,
          balance: p.balance_amount,
          status: p.payment_status.toUpperCase(),
        })),
        summaryRows: [
          {
            date: "TOTAL",
            invoice_no: `${filteredPurchases.length} inv`,
            supplier: "",
            gstin: "",
            items: purchaseTotals.items,
            taxable: purchaseTotals.taxable,
            gst: purchaseTotals.gst,
            total: purchaseTotals.total,
            paid: purchaseTotals.paid,
            balance: purchaseTotals.balance,
            status: "",
          },
        ],
      };
    }

    if (activeTab === "stock") {
      return {
        filename: `stock-report-${toDate}`,
        sheetName: "Stock Report",
        storeName,
        title: "Live Stock Valuation & Expiry Report",
        subtitle: `Filter: ${stockFilter.replace("_", " ").toUpperCase()} | SKUs: ${filteredStock.length}`,
        orientation: "landscape",
        columns: [
          { key: "name", header: "Medicine", width: 28 },
          { key: "company", header: "Company", width: 18 },
          { key: "hsn", header: "HSN", width: 10 },
          { key: "gst", header: "GST%", align: "right", width: 7 },
          { key: "rack", header: "Rack", width: 9 },
          { key: "pack", header: "Pack", align: "right", width: 8 },
          { key: "unexpired", header: "Good Qty", align: "right", width: 11 },
          { key: "expired", header: "Expired", align: "right", width: 10 },
          { key: "cost", header: "Cost Value", align: "right", width: 13 },
          { key: "mrp", header: "MRP Value", align: "right", width: 13 },
          { key: "status", header: "Status", width: 12 },
        ],
        rows: filteredStock.map((s) => ({
          name: s.name,
          company: s.company,
          hsn: s.hsn_code,
          gst: s.gst_percent,
          rack: s.rack,
          pack: `${s.pack_size} ${s.unit}`,
          unexpired: s.unexpired_units,
          expired: s.expired_units,
          cost: s.stock_value_cost,
          mrp: s.stock_value_mrp,
          status: s.is_low_stock
            ? "LOW STOCK"
            : s.unexpired_units === 0
              ? "OUT"
              : "OK",
        })),
        summaryRows: [
          {
            name: "TOTAL",
            company: `${filteredStock.length} SKUs`,
            hsn: "",
            gst: "",
            rack: "",
            pack: "",
            unexpired: stockTotals.unexpired,
            expired: stockTotals.expired,
            cost: stockTotals.cost,
            mrp: stockTotals.mrp,
            status: "",
          },
        ],
      };
    }

    const isCust = activeTab === "customers";
    const list = isCust ? filteredCustomers : filteredSuppliers;
    const totalBal = list.reduce(
      (sum, p) =>
        sum +
        (isCust
          ? p.closingType === "debit"
            ? p.closingAmount
            : -p.closingAmount
          : p.closingType === "credit"
            ? p.closingAmount
            : -p.closingAmount),
      0
    );

    return {
      filename: `${isCust ? "customer" : "supplier"}-outstanding-${toDate}`,
      sheetName: isCust ? "Customer Outstanding" : "Supplier Outstanding",
      storeName,
      title: isCust
        ? "Customer Outstanding & Receivable Report"
        : "Supplier Outstanding & Payable Report",
      subtitle: `As of ${toDate} | Filter: ${partyFilter.toUpperCase()}`,
      orientation: "landscape",
      columns: [
        { key: "name", header: isCust ? "Customer" : "Supplier", width: 26 },
        { key: "mobile", header: "Mobile", width: 14 },
        { key: "gstin", header: "GSTIN", width: 17 },
        { key: "opening", header: "Opening (Signed)", align: "right", width: 15 },
        { key: "debit", header: "Total Debit", align: "right", width: 14 },
        { key: "credit", header: "Total Credit", align: "right", width: 14 },
        { key: "closing", header: "Net Outstanding", align: "right", width: 15 },
        { key: "status", header: "Status", width: 16 },
      ],
      rows: list.map((p) => ({
        name: p.name,
        mobile: p.mobile,
        gstin: p.gstin,
        opening: p.openingSigned,
        debit: p.totalDebit,
        credit: p.totalCredit,
        closing: p.closingAmount,
        status: p.statusLabel,
      })),
      summaryRows: [
        {
          name: "NET TOTAL",
          mobile: `${list.length} accounts`,
          gstin: "",
          opening: "",
          debit: r2(list.reduce((s, p) => s + p.totalDebit, 0)),
          credit: r2(list.reduce((s, p) => s + p.totalCredit, 0)),
          closing: r2(totalBal),
          status: isCust ? "Net Receivable" : "Net Payable",
        },
      ],
    };
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Reports &amp; Exports
          </h1>
          <p className="text-sm text-muted-foreground">
            GST-ready daily sales, purchase register, stock valuation, and party outstanding reports with Excel &amp; PDF exports.
          </p>
        </div>
        <ExportButtons getOptions={getExportOptions} />
      </div>

      {/* Report Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b pb-2">
        {(
          [
            { key: "sales", label: "Daily Sales", icon: TrendingUp },
            { key: "purchases", label: "Purchase Register", icon: ShoppingBag },
            { key: "stock", label: "Stock Report", icon: Boxes },
            { key: "customers", label: "Customer Outstanding", icon: Users },
            { key: "suppliers", label: "Supplier Outstanding", icon: Truck },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          return (
            <Button
              key={tab.key}
              type="button"
              size="sm"
              variant={activeTab === tab.key ? "default" : "ghost"}
              onClick={() => switchTab(tab.key)}
            >
              <Icon className="mr-1.5 size-4" />
              {tab.label}
            </Button>
          );
        })}
      </div>

      {/* Date Range Filter Bar (Sales & Purchases) */}
      {(activeTab === "sales" || activeTab === "purchases") && (
        <form
          onSubmit={applyDateRange}
          className="flex flex-wrap items-end gap-3 rounded-lg border bg-card p-3"
        >
          <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
            <CalendarRange className="size-4" />
            Period:
          </div>
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground" htmlFor="rep-from">
              From
            </label>
            <Input
              id="rep-from"
              type="date"
              value={rangeFrom}
              onChange={(e) => setRangeFrom(e.target.value)}
              className="h-8 w-36"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground" htmlFor="rep-to">
              To
            </label>
            <Input
              id="rep-to"
              type="date"
              value={rangeTo}
              onChange={(e) => setRangeTo(e.target.value)}
              className="h-8 w-36"
            />
          </div>
          <Button type="submit" size="sm">
            Apply Period
          </Button>

          {activeTab === "sales" && (
            <div className="ml-auto flex gap-1.5">
              <Button
                type="button"
                size="sm"
                variant={salesMode === "daily" ? "secondary" : "outline"}
                onClick={() => setSalesMode("daily")}
              >
                Day-Wise Summary ({salesDays.length})
              </Button>
              <Button
                type="button"
                size="sm"
                variant={salesMode === "bills" ? "secondary" : "outline"}
                onClick={() => setSalesMode("bills")}
              >
                Bill Register ({salesBills.length})
              </Button>
            </div>
          )}

          {activeTab === "purchases" && (
            <div className="relative ml-auto w-full sm:w-64">
              <Search className="pointer-events-none absolute top-2 left-2.5 size-4 text-muted-foreground" />
              <Input
                placeholder="Search supplier / invoice / GSTIN"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="h-8 pl-8"
              />
            </div>
          )}
        </form>
      )}

      {/* Search & Filter Bar (Stock / Customers / Suppliers) */}
      {(activeTab === "stock" ||
        activeTab === "customers" ||
        activeTab === "suppliers") && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-3">
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
            <Input
              placeholder={
                activeTab === "stock"
                  ? "Search medicine, company, composition, HSN..."
                  : "Search party name or mobile..."
              }
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="h-9 pl-8"
            />
          </div>

          {activeTab === "stock" ? (
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { k: "all", l: "All SKUs" },
                  { k: "in_stock", l: "In Stock" },
                  { k: "low_stock", l: "Low Stock" },
                  { k: "expired", l: "Has Expired" },
                  { k: "zero", l: "Out of Stock" },
                ] as const
              ).map((f) => (
                <Button
                  key={f.k}
                  type="button"
                  size="xs"
                  variant={stockFilter === f.k ? "default" : "outline"}
                  onClick={() => setStockFilter(f.k)}
                >
                  {f.l}
                </Button>
              ))}
            </div>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  {
                    k: "outstanding",
                    l:
                      activeTab === "customers"
                        ? "Receivable (Dr)"
                        : "Payable (Cr)",
                  },
                  { k: "all", l: "All Accounts" },
                  { k: "advance", l: "Advance Balance" },
                  { k: "settled", l: "Settled" },
                ] as const
              ).map((f) => (
                <Button
                  key={f.k}
                  type="button"
                  size="xs"
                  variant={partyFilter === f.k ? "default" : "outline"}
                  onClick={() => setPartyFilter(f.k)}
                >
                  {f.l}
                </Button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ================= REPORT 1: DAILY SALES ================= */}
      {activeTab === "sales" && (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm text-muted-foreground">
                  Gross Sales ({salesTotals.bills} bills)
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold tabular-nums">
                  {formatInr(salesTotals.gross)}
                </p>
                <p className="text-xs text-muted-foreground tabular-nums">
                  Taxable {formatInr(salesTotals.taxable)} + GST {formatInr(salesTotals.gst)}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm text-muted-foreground">
                  Cash &amp; Digital Collected
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold tabular-nums text-emerald-700">
                  {formatInr(
                    salesTotals.cash +
                      salesTotals.upi +
                      salesTotals.card +
                      salesTotals.bank
                  )}
                </p>
                <p className="text-xs text-muted-foreground tabular-nums">
                  Cash {formatInr(salesTotals.cash)} · UPI {formatInr(salesTotals.upi)} · Card{" "}
                  {formatInr(salesTotals.card)}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm text-muted-foreground">
                  Credit Sales Issued
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold tabular-nums text-amber-700">
                  {formatInr(salesTotals.credit)}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm text-muted-foreground">
                  Net Sales (After Returns)
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold tabular-nums">
                  {formatInr(salesTotals.net)}
                </p>
                <p className="text-xs text-muted-foreground tabular-nums">
                  Returns: {formatInr(salesTotals.returns)}
                </p>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                {salesMode === "daily" ? "Daily Sales Breakdown" : "Bill-Wise Sales Register"}
              </CardTitle>
              <CardDescription>
                {fromDate} to {toDate}
              </CardDescription>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              {salesMode === "daily" ? (
                salesDays.length === 0 ? (
                  <p className="py-8 text-center text-sm text-muted-foreground">
                    No completed bills in this date range.
                  </p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Date</TableHead>
                        <TableHead className="text-right">Bills</TableHead>
                        <TableHead className="text-right">Cash</TableHead>
                        <TableHead className="text-right">UPI</TableHead>
                        <TableHead className="text-right">Card/Bank</TableHead>
                        <TableHead className="text-right">Credit</TableHead>
                        <TableHead className="text-right">Taxable</TableHead>
                        <TableHead className="text-right">GST</TableHead>
                        <TableHead className="text-right">Returns</TableHead>
                        <TableHead className="text-right">Net Sales</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {salesDays.map((d) => (
                        <TableRow key={d.date}>
                          <TableCell className="font-medium whitespace-nowrap">
                            {d.date}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {d.billsCount}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {formatInr(d.cashCollected)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {formatInr(d.upiCollected)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {formatInr(d.cardCollected + d.bankCollected)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums text-amber-700">
                            {formatInr(d.creditIssued)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {formatInr(d.taxableAmount)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {formatInr(d.gstAmount)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums text-rose-700">
                            {d.salesReturnsTotal > 0
                              ? `-${formatInr(d.salesReturnsTotal)}`
                              : "-"}
                          </TableCell>
                          <TableCell className="text-right font-semibold tabular-nums">
                            {formatInr(d.netSales)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )
              ) : salesBills.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  No completed bills in this date range.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead>Bill No</TableHead>
                      <TableHead>Customer</TableHead>
                      <TableHead>Mode</TableHead>
                      <TableHead className="text-right">Taxable</TableHead>
                      <TableHead className="text-right">GST</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                      <TableHead className="text-right">Paid</TableHead>
                      <TableHead className="text-right">Credit</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {salesBills.map((b) => (
                      <TableRow key={b.id}>
                        <TableCell className="whitespace-nowrap text-xs">
                          {b.ist_date}
                        </TableCell>
                        <TableCell>
                          <Link
                            href={`/dashboard/bills/${b.id}`}
                            className="font-mono text-xs font-semibold text-emerald-700 hover:underline"
                          >
                            {b.bill_no}
                          </Link>
                        </TableCell>
                        <TableCell>{b.customer_name}</TableCell>
                        <TableCell>{b.payment_mode}</TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatInr(b.taxable_amount)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatInr(b.gst_amount)}
                        </TableCell>
                        <TableCell className="text-right font-medium tabular-nums">
                          {formatInr(b.total_amount)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatInr(b.paid_amount)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums text-amber-700">
                          {b.credit_balance > 0 ? formatInr(b.credit_balance) : "-"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* ================= REPORT 2: PURCHASE REGISTER ================= */}
      {activeTab === "purchases" && (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm text-muted-foreground">
                  Total Purchases ({filteredPurchases.length} invoices)
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold tabular-nums">
                  {formatInr(purchaseTotals.total)}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm text-muted-foreground">
                  Taxable Value &amp; Input GST
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold tabular-nums">
                  {formatInr(purchaseTotals.gst)}
                </p>
                <p className="text-xs text-muted-foreground tabular-nums">
                  Taxable: {formatInr(purchaseTotals.taxable)}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm text-muted-foreground">
                  Paid Against Invoices
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold tabular-nums text-emerald-700">
                  {formatInr(purchaseTotals.paid)}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm text-muted-foreground">
                  Invoice Balance Due
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold tabular-nums text-rose-700">
                  {formatInr(purchaseTotals.balance)}
                </p>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Purchase Invoice Register</CardTitle>
              <CardDescription>
                {fromDate} to {toDate}
              </CardDescription>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              {filteredPurchases.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  No purchase invoices matching this filter.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead>Invoice No</TableHead>
                      <TableHead>Supplier</TableHead>
                      <TableHead>GSTIN</TableHead>
                      <TableHead className="text-right">Lines</TableHead>
                      <TableHead className="text-right">Taxable</TableHead>
                      <TableHead className="text-right">GST</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                      <TableHead className="text-right">Paid</TableHead>
                      <TableHead className="text-right">Balance</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredPurchases.map((p) => (
                      <TableRow key={p.id}>
                        <TableCell className="whitespace-nowrap text-xs">
                          {p.invoice_date}
                        </TableCell>
                        <TableCell>
                          <Link
                            href={`/dashboard/purchases/${p.id}`}
                            className="font-mono text-xs font-semibold text-emerald-700 hover:underline"
                          >
                            {p.invoice_no}
                          </Link>
                        </TableCell>
                        <TableCell>{p.supplier_name}</TableCell>
                        <TableCell className="font-mono text-xs text-muted-foreground">
                          {p.supplier_gstin || "-"}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {p.items_count}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatInr(p.taxable_amount)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatInr(p.gst_amount)}
                        </TableCell>
                        <TableCell className="text-right font-medium tabular-nums">
                          {formatInr(p.total_amount)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatInr(p.paid_amount)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums text-rose-700">
                          {formatInr(p.balance_amount)}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              p.payment_status === "paid" ? "default" : "outline"
                            }
                            className="uppercase text-[10px]"
                          >
                            {p.payment_status}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* ================= REPORT 3: STOCK REPORT ================= */}
      {activeTab === "stock" && (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm text-muted-foreground">
                  Unexpired Stock Units
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold tabular-nums">
                  {stockTotals.unexpired} u
                </p>
                <p className="text-xs text-muted-foreground">
                  {filteredStock.length} matching SKUs (Store SKUs: {stockSummary.totalActiveProducts})
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm text-muted-foreground">
                  Valuation at Purchase Cost
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold tabular-nums text-emerald-700">
                  {formatInr(stockTotals.cost)}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm text-muted-foreground">
                  Valuation at MRP
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold tabular-nums">
                  {formatInr(stockTotals.mrp)}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm text-muted-foreground">
                  Expired Units &amp; Alerts
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold tabular-nums text-rose-700">
                  {stockTotals.expired} u
                </p>
                <p className="text-xs text-muted-foreground">
                  Low stock SKUs: {stockSummary.lowStockCount}
                </p>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Product Stock Valuation Report
              </CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              {filteredStock.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  No products matching this stock filter.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Medicine</TableHead>
                      <TableHead>HSN</TableHead>
                      <TableHead className="text-right">GST%</TableHead>
                      <TableHead>Rack</TableHead>
                      <TableHead className="text-right">Pack</TableHead>
                      <TableHead className="text-right">Good Qty</TableHead>
                      <TableHead className="text-right">Expired</TableHead>
                      <TableHead className="text-right">Cost Value</TableHead>
                      <TableHead className="text-right">MRP Value</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredStock.map((s) => (
                      <TableRow key={s.product_id}>
                        <TableCell>
                          <div className="font-medium">{s.name}</div>
                          <div className="text-xs text-muted-foreground">
                            {s.company}
                          </div>
                        </TableCell>
                        <TableCell className="font-mono text-xs">
                          {s.hsn_code || "-"}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {s.gst_percent}%
                        </TableCell>
                        <TableCell>{s.rack || "-"}</TableCell>
                        <TableCell className="text-right text-xs whitespace-nowrap">
                          {s.pack_size} {s.unit}
                        </TableCell>
                        <TableCell className="text-right font-medium tabular-nums">
                          {s.unexpired_units}
                        </TableCell>
                        <TableCell
                          className={cn(
                            "text-right tabular-nums",
                            s.expired_units > 0 && "text-rose-700 font-medium"
                          )}
                        >
                          {s.expired_units}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatInr(s.stock_value_cost)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatInr(s.stock_value_mrp)}
                        </TableCell>
                        <TableCell>
                          {s.is_low_stock ? (
                            <Badge className="bg-amber-100 text-amber-800 hover:bg-amber-100">
                              Low Stock
                            </Badge>
                          ) : s.unexpired_units === 0 ? (
                            <Badge variant="outline">Out</Badge>
                          ) : (
                            <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100">
                              OK
                            </Badge>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* ================= REPORT 4 & 5: CUSTOMER / SUPPLIER OUTSTANDING ================= */}
      {(activeTab === "customers" || activeTab === "suppliers") && (
        <div className="space-y-4">
          {activeTab === "customers" ? (
            <div className="grid gap-4 sm:grid-cols-3">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm text-muted-foreground">
                    Total Receivable ({custTotals.receivableCount} customers)
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-2xl font-bold tabular-nums text-rose-700">
                    {formatInr(custTotals.receivable)}
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm text-muted-foreground">
                    Customer Advances (Cr)
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-2xl font-bold tabular-nums text-emerald-700">
                    {formatInr(custTotals.advance)}
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm text-muted-foreground">
                    Net Customer Balance
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-2xl font-bold tabular-nums">
                    {formatInr(custTotals.receivable - custTotals.advance)}
                  </p>
                </CardContent>
              </Card>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-3">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm text-muted-foreground">
                    Total Payable ({supTotals.payableCount} suppliers)
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-2xl font-bold tabular-nums text-rose-700">
                    {formatInr(supTotals.payable)}
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm text-muted-foreground">
                    Advance with Suppliers (Dr)
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-2xl font-bold tabular-nums text-emerald-700">
                    {formatInr(supTotals.advance)}
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm text-muted-foreground">
                    Net Supplier Balance
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-2xl font-bold tabular-nums">
                    {formatInr(supTotals.payable - supTotals.advance)}
                  </p>
                </CardContent>
              </Card>
            </div>
          )}

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <FileSpreadsheet className="size-4 text-emerald-600" />
                {activeTab === "customers"
                  ? "Customer Outstanding Statement"
                  : "Supplier Outstanding Statement"}
              </CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              {(activeTab === "customers" ? filteredCustomers : filteredSuppliers)
                .length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  No party accounts match this filter.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>
                        {activeTab === "customers" ? "Customer" : "Supplier"}
                      </TableHead>
                      <TableHead>Mobile</TableHead>
                      <TableHead>GSTIN</TableHead>
                      <TableHead className="text-right">Total Debit</TableHead>
                      <TableHead className="text-right">Total Credit</TableHead>
                      <TableHead className="text-right">Net Balance</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(activeTab === "customers"
                      ? filteredCustomers
                      : filteredSuppliers
                    ).map((p) => (
                      <TableRow key={p.id}>
                        <TableCell>
                          <Link
                            href={`/dashboard/${activeTab}/${p.id}`}
                            className="font-medium text-emerald-700 hover:underline"
                          >
                            {p.name}
                          </Link>
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {p.mobile || "-"}
                        </TableCell>
                        <TableCell className="font-mono text-xs text-muted-foreground">
                          {p.gstin || "-"}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatInr(p.totalDebit)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatInr(p.totalCredit)}
                        </TableCell>
                        <TableCell className="text-right font-semibold tabular-nums">
                          {formatInr(p.closingAmount)}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={cn(
                              (activeTab === "customers" &&
                                p.closingType === "debit") ||
                                (activeTab === "suppliers" &&
                                  p.closingType === "credit")
                                ? "border-rose-200 bg-rose-50 text-rose-700"
                                : p.closingType === "settled"
                                  ? "text-muted-foreground"
                                  : "border-emerald-200 bg-emerald-50 text-emerald-700"
                            )}
                          >
                            {p.statusLabel}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
