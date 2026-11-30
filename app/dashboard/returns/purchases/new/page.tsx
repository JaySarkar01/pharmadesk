import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { PurchaseReturnForm } from "@/components/dashboard/returns/purchase-return-form";
import { buttonVariants } from "@/components/ui/button";
import {
  getReturnablePurchaseDetails,
  getReturnablePurchases,
} from "@/lib/dashboard/return-queries";
import { getCurrentProfile } from "@/lib/supabase/profile";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "New Purchase Return",
};

async function NewPurchaseReturnContent({
  searchParams,
}: {
  searchParams: Promise<{ purchaseId?: string }>;
}) {
  const [resolved, profile] = await Promise.all([
    searchParams,
    getCurrentProfile(),
  ]);
  if (!profile) redirect("/login");
  if (profile.role !== "owner" && profile.role !== "pharmacist") {
    redirect("/dashboard/returns");
  }

  const [purchases, detail] = await Promise.all([
    getReturnablePurchases(100),
    resolved.purchaseId
      ? getReturnablePurchaseDetails(resolved.purchaseId)
      : Promise.resolve(null),
  ]);

  const todayIso = new Date().toISOString().slice(0, 10);

  return (
    <PurchaseReturnForm
      key={detail?.purchase.id ?? "none"}
      purchases={purchases}
      selectedPurchase={detail?.purchase ?? null}
      lines={detail?.lines ?? []}
      todayIso={todayIso}
    />
  );
}

export default function NewPurchaseReturnPage(props: {
  searchParams: Promise<{ purchaseId?: string }>;
}) {
  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/dashboard/returns?tab=purchases"
          className={cn(
            buttonVariants({ variant: "ghost", size: "sm" }),
            "mb-2 gap-1.5 pl-0 text-muted-foreground"
          )}
        >
          <ArrowLeft className="size-3.5" />
          Back to Returns
        </Link>
        <h1 className="text-2xl font-bold tracking-tight">
          New Purchase Return
        </h1>
        <p className="text-sm text-muted-foreground">
          Deducts returned units from batch stock and posts a supplier debit
          note in one transaction.
        </p>
      </div>

      <Suspense
        fallback={
          <div className="h-64 animate-pulse rounded-lg border bg-muted/40" />
        }
      >
        <NewPurchaseReturnContent searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}
