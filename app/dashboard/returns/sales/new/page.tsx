import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { SalesReturnForm } from "@/components/dashboard/returns/sales-return-form";
import { buttonVariants } from "@/components/ui/button";
import {
  getReturnableSaleDetails,
  getReturnableSales,
} from "@/lib/dashboard/return-queries";
import { getCurrentProfile } from "@/lib/supabase/profile";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "New Sales Return",
};

async function NewSalesReturnContent({
  searchParams,
}: {
  searchParams: Promise<{ saleId?: string }>;
}) {
  const [resolved, profile] = await Promise.all([
    searchParams,
    getCurrentProfile(),
  ]);
  if (!profile) redirect("/login");

  const [sales, detail] = await Promise.all([
    getReturnableSales(100),
    resolved.saleId
      ? getReturnableSaleDetails(resolved.saleId)
      : Promise.resolve(null),
  ]);

  return (
    <SalesReturnForm
      key={detail?.sale.id ?? "none"}
      sales={sales}
      selectedSale={detail?.sale ?? null}
      lines={detail?.lines ?? []}
    />
  );
}

export default function NewSalesReturnPage(props: {
  searchParams: Promise<{ saleId?: string }>;
}) {
  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/dashboard/returns?tab=sales"
          className={cn(
            buttonVariants({ variant: "ghost", size: "sm" }),
            "mb-2 gap-1.5 pl-0 text-muted-foreground"
          )}
        >
          <ArrowLeft className="size-3.5" />
          Back to Returns
        </Link>
        <h1 className="text-2xl font-bold tracking-tight">New Sales Return</h1>
        <p className="text-sm text-muted-foreground">
          Restores returned units to original batch stock and posts customer
          refund / ledger credit in one transaction.
        </p>
      </div>

      <Suspense
        fallback={
          <div className="h-64 animate-pulse rounded-lg border bg-muted/40" />
        }
      >
        <NewSalesReturnContent searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}
