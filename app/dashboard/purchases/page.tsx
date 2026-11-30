import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Plus, Search } from "lucide-react";
import { PurchasesTable } from "@/components/dashboard/purchases/purchases-table";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  getOpenPurchases,
  getPurchaseFormOptions,
  getPurchases,
} from "@/lib/dashboard/purchase-queries";
import { getCurrentProfile } from "@/lib/supabase/profile";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Purchases",
  description: "Supplier purchase invoices, stock inward, and payments.",
};

async function PurchasesContent({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; status?: string }>;
}) {
  const [resolved, profile] = await Promise.all([
    searchParams,
    getCurrentProfile(),
  ]);
  if (!profile) redirect("/login");
  if (profile.role !== "owner" && profile.role !== "pharmacist") {
    redirect("/dashboard");
  }

  const search = resolved.search ?? "";
  const status = resolved.status ?? "";

  const [purchases, options, openPurchases] = await Promise.all([
    getPurchases(search, status, 150),
    getPurchaseFormOptions(),
    getOpenPurchases(),
  ]);

  const todayIso = new Date().toISOString().slice(0, 10);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <form className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative min-w-56 flex-1 max-w-md">
            <Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
            <Input
              name="search"
              placeholder="Search by supplier invoice number…"
              defaultValue={search}
              className="pl-9"
            />
          </div>
          <select
            name="status"
            defaultValue={status}
            className="h-8 rounded-lg border border-input bg-background px-2.5 text-sm outline-none focus-visible:border-ring"
            aria-label="Filter by payment status"
          >
            <option value="">All Statuses</option>
            <option value="unpaid">Unpaid</option>
            <option value="partial">Partial</option>
            <option value="paid">Paid</option>
          </select>
          <Button type="submit" size="sm" variant="secondary">
            Search
          </Button>
          {(search || status) && (
            <Link
              href="/dashboard/purchases"
              className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}
            >
              Reset
            </Link>
          )}
        </form>

        <Link
          href="/dashboard/purchases/new"
          className={cn(
            buttonVariants({ variant: "default", size: "sm" }),
            "gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700"
          )}
        >
          <Plus className="size-3.5" />
          New Purchase
        </Link>
      </div>

      <PurchasesTable
        purchases={purchases}
        suppliers={options.suppliers}
        openPurchases={openPurchases}
        todayIso={todayIso}
        searchQuery={search}
      />
    </div>
  );
}

export default function PurchasesPage(props: {
  searchParams: Promise<{ search?: string; status?: string }>;
}) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Purchases</h1>
        <p className="text-sm text-muted-foreground">
          Record supplier purchase bills, update batch inventory, and settle
          supplier payments.
        </p>
      </div>

      <Suspense
        fallback={
          <div className="h-64 animate-pulse rounded-lg border bg-muted/40" />
        }
      >
        <PurchasesContent searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}
