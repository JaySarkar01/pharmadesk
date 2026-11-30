import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import {
  ReportsView,
  type ReportTabKey,
} from "@/components/dashboard/reports/reports-view";
import {
  defaultReportDateRange,
  getDailySalesReport,
  getPartyOutstandingReport,
  getPurchaseRegisterReport,
  getStockReportData,
} from "@/lib/dashboard/report-queries";
import { getCurrentProfile } from "@/lib/supabase/profile";

export const metadata: Metadata = {
  title: "Reports & Exports",
  description:
    "Daily sales, purchase register, stock report, customer and supplier outstanding reports with Excel and PDF export.",
};

const VALID_TABS = new Set<ReportTabKey>([
  "sales",
  "purchases",
  "stock",
  "customers",
  "suppliers",
]);

async function ReportsContent({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; from?: string; to?: string }>;
}) {
  const profile = await getCurrentProfile();
  if (!profile) {
    redirect("/login");
  }
  if (profile.role !== "owner" && profile.role !== "pharmacist") {
    redirect("/dashboard");
  }

  const sp = await searchParams;
  const activeTab: ReportTabKey = VALID_TABS.has(sp.tab as ReportTabKey)
    ? (sp.tab as ReportTabKey)
    : "sales";

  const defaults = defaultReportDateRange();
  const fromDate =
    sp.from && /^\d{4}-\d{2}-\d{2}$/.test(sp.from)
      ? sp.from
      : defaults.fromDate;
  const toDate =
    sp.to && /^\d{4}-\d{2}-\d{2}$/.test(sp.to) ? sp.to : defaults.toDate;

  const [salesData, purchases, stockData, customersOutstanding, suppliersOutstanding] =
    await Promise.all([
      getDailySalesReport(fromDate, toDate),
      getPurchaseRegisterReport(fromDate, toDate),
      getStockReportData(),
      getPartyOutstandingReport("customer"),
      getPartyOutstandingReport("supplier"),
    ]);

  return (
    <ReportsView
      storeName={profile.store_name}
      activeTab={activeTab}
      fromDate={fromDate}
      toDate={toDate}
      salesDays={salesData.dayRows}
      salesBills={salesData.billRows}
      purchases={purchases}
      stockRows={stockData.rows}
      stockSummary={stockData.summary}
      customersOutstanding={customersOutstanding}
      suppliersOutstanding={suppliersOutstanding}
    />
  );
}

export default function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; from?: string; to?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-8 w-60 animate-pulse rounded bg-muted" />
          <div className="grid gap-4 sm:grid-cols-4">
            <div className="h-24 animate-pulse rounded-xl bg-muted" />
            <div className="h-24 animate-pulse rounded-xl bg-muted" />
            <div className="h-24 animate-pulse rounded-xl bg-muted" />
            <div className="h-24 animate-pulse rounded-xl bg-muted" />
          </div>
          <div className="h-72 animate-pulse rounded-xl bg-muted" />
        </div>
      }
    >
      <ReportsContent searchParams={searchParams} />
    </Suspense>
  );
}
