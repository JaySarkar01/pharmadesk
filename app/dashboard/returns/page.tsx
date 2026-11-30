import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ReturnsListView } from "@/components/dashboard/returns/returns-list-view";
import {
  getPurchaseReturns,
  getSalesReturns,
} from "@/lib/dashboard/return-queries";
import { getCurrentProfile } from "@/lib/supabase/profile";

export const metadata: Metadata = {
  title: "Returns",
  description: "Sales returns and purchase returns with stock and ledger updates.",
};

async function ReturnsContent({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const [resolved, profile] = await Promise.all([
    searchParams,
    getCurrentProfile(),
  ]);
  if (!profile) redirect("/login");

  const tab = resolved.tab === "purchases" ? "purchases" : "sales";
  const canPurchase =
    profile.role === "owner" || profile.role === "pharmacist";

  const [salesReturns, purchaseReturns] = await Promise.all([
    getSalesReturns(100),
    canPurchase ? getPurchaseReturns(100) : Promise.resolve([]),
  ]);

  return (
    <ReturnsListView
      tab={tab}
      role={profile.role}
      salesReturns={salesReturns}
      purchaseReturns={purchaseReturns}
    />
  );
}

export default function ReturnsPage(props: {
  searchParams: Promise<{ tab?: string }>;
}) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Returns</h1>
        <p className="text-sm text-muted-foreground">
          Process customer sales returns (credit notes) and supplier purchase
          returns (debit notes) atomically.
        </p>
      </div>

      <Suspense
        fallback={
          <div className="h-64 animate-pulse rounded-lg border bg-muted/40" />
        }
      >
        <ReturnsContent searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}
