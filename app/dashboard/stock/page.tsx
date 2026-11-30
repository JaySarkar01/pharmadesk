import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import {
  type ExpiryWindowKey,
  InventoryView,
  type StockTabKey,
} from "@/components/dashboard/stock/inventory-view";
import { getInventoryOverview } from "@/lib/dashboard/inventory-queries";
import { getCurrentProfile } from "@/lib/supabase/profile";

export const metadata: Metadata = {
  title: "Stock & Inventory",
  description:
    "Live stock by product and batch, stock adjustments, low-stock alerts, and expiry tracking.",
};

const VALID_TABS = new Set<StockTabKey>([
  "products",
  "batches",
  "low-stock",
  "expiry",
  "adjustments",
]);
const VALID_WINDOWS = new Set<ExpiryWindowKey>([
  "all",
  "expired",
  "30",
  "60",
  "90",
]);

async function StockContent({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; window?: string; search?: string }>;
}) {
  const [resolved, profile] = await Promise.all([
    searchParams,
    getCurrentProfile(),
  ]);
  if (!profile) redirect("/login");
  if (profile.role !== "owner" && profile.role !== "pharmacist") {
    redirect("/dashboard");
  }

  const tab: StockTabKey = VALID_TABS.has(resolved.tab as StockTabKey)
    ? (resolved.tab as StockTabKey)
    : "products";
  const expiryWindow: ExpiryWindowKey = VALID_WINDOWS.has(
    resolved.window as ExpiryWindowKey
  )
    ? (resolved.window as ExpiryWindowKey)
    : "all";
  const search = resolved.search ?? "";

  const data = await getInventoryOverview(search);

  return (
    <InventoryView
      tab={tab}
      expiryWindow={expiryWindow}
      searchQuery={search}
      productRows={data.productRows}
      batchRows={data.batchRows}
      lowStockRows={data.lowStockRows}
      expiryRows={data.expiryRows}
      adjustments={data.adjustments}
      summary={data.summary}
    />
  );
}

export default function StockPage(props: {
  searchParams: Promise<{ tab?: string; window?: string; search?: string }>;
}) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          Inventory & Stock Alerts
        </h1>
        <p className="text-sm text-muted-foreground">
          Live stock by product & batch, audited stock adjustments, reorder
          alerts, and 30/60/90-day expiry tracking.
        </p>
      </div>

      <Suspense
        fallback={
          <div className="h-96 animate-pulse rounded-lg border bg-muted/40" />
        }
      >
        <StockContent searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}
