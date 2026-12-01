import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import {
  type ExpiryCenterTab,
  ExpiryCenterView,
} from "@/components/dashboard/expiry/expiry-center-view";
import { buttonVariants } from "@/components/ui/button";
import { getExpiryCenterData } from "@/lib/dashboard/expiry-queries";
import { getCurrentProfile } from "@/lib/supabase/profile";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Expiry Alerts & Supplier Returns",
  description:
    "Automated daily expiry alerts and near-expiry supplier return notes.",
};

async function ExpiryCenterContent({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const [resolved, profile] = await Promise.all([
    searchParams,
    getCurrentProfile(),
  ]);
  if (!profile) redirect("/login");

  const data = await getExpiryCenterData();
  const initialTab: ExpiryCenterTab =
    resolved.tab === "returns" ? "returns" : "alerts";

  return (
    <ExpiryCenterView
      initialTab={initialTab}
      alerts={data.alerts}
      supplierGroups={data.supplierGroups}
      expiryReturns={data.expiryReturns}
      storeName={data.storeName}
      role={profile.role}
    />
  );
}

export default function ExpiryCenterPage(props: {
  searchParams: Promise<{ tab?: string }>;
}) {
  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/dashboard"
          className={cn(
            buttonVariants({ variant: "ghost", size: "sm" }),
            "mb-1 gap-1.5 pl-0 text-muted-foreground"
          )}
        >
          <ArrowLeft className="size-3.5" />
          Back to Overview
        </Link>
        <h1 className="text-2xl font-bold tracking-tight">
          Expiry Alerts &amp; Supplier Returns
        </h1>
        <p className="text-sm text-muted-foreground">
          Track expired &amp; ≤90-day batches, run manual alert checks, write
          off dead stock, and generate supplier return notes for credit.
        </p>
      </div>

      <Suspense
        fallback={
          <div className="h-64 animate-pulse rounded-lg border bg-muted/40" />
        }
      >
        <ExpiryCenterContent searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}
