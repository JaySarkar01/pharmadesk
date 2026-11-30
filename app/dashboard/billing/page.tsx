import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { BillingPos } from "@/components/dashboard/billing/billing-pos";
import {
  getBillForAmend,
  getBillingBootstrapData,
} from "@/lib/dashboard/billing-queries";
import { getCurrentProfile } from "@/lib/supabase/profile";

export const metadata: Metadata = {
  title: "Counter Billing",
  description: "Keyboard-first pharmacy counter billing with FEFO batch selection.",
};

async function BillingContent({
  searchParams,
}: {
  searchParams: Promise<{ amend?: string }>;
}) {
  const [resolved, profile] = await Promise.all([
    searchParams,
    getCurrentProfile(),
  ]);
  if (!profile) redirect("/login");

  const [bootstrap, amendSeed] = await Promise.all([
    getBillingBootstrapData(),
    resolved.amend ? getBillForAmend(resolved.amend) : Promise.resolve(null),
  ]);

  return (
    <BillingPos
      key={amendSeed?.saleId ?? "new-bill"}
      products={bootstrap.products}
      customers={bootstrap.customers}
      doctors={bootstrap.doctors}
      recentBills={bootstrap.recentBills}
      amendSeed={amendSeed}
    />
  );
}

export default function BillingPage(props: {
  searchParams: Promise<{ amend?: string }>;
}) {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Counter Billing</h1>
        <p className="text-sm text-muted-foreground">
          Keyboard-first billing with automatic FEFO batch selection and
          strip/tablet conversion.
        </p>
      </div>

      <Suspense
        fallback={
          <div className="h-96 animate-pulse rounded-lg border bg-muted/40" />
        }
      >
        <BillingContent searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}
