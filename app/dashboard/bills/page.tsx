import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Plus, Search } from "lucide-react";
import { BillsTable } from "@/components/dashboard/billing/bills-table";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getBills } from "@/lib/dashboard/billing-queries";
import { getCurrentProfile } from "@/lib/supabase/profile";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Bills History",
  description: "View, print, amend, and cancel counter bills.",
};

async function BillsContent({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; status?: string }>;
}) {
  const [resolved, profile] = await Promise.all([
    searchParams,
    getCurrentProfile(),
  ]);
  if (!profile) redirect("/login");

  const search = resolved.search ?? "";
  const status = resolved.status ?? "";
  const bills = await getBills(search, status, 150);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <form className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative min-w-56 flex-1 max-w-md">
            <Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
            <Input
              name="search"
              placeholder="Search bill number (e.g., A000001)…"
              defaultValue={search}
              className="pl-9"
            />
          </div>
          <select
            name="status"
            defaultValue={status}
            className="h-8 rounded-lg border border-input bg-background px-2.5 text-sm outline-none focus-visible:border-ring"
            aria-label="Filter by bill status"
          >
            <option value="">All Statuses</option>
            <option value="completed">Completed</option>
            <option value="amended">Amended</option>
            <option value="cancelled">Cancelled</option>
          </select>
          <Button type="submit" size="sm" variant="secondary">
            Search
          </Button>
          {(search || status) && (
            <Link
              href="/dashboard/bills"
              className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}
            >
              Reset
            </Link>
          )}
        </form>

        <Link
          href="/dashboard/billing"
          className={cn(
            buttonVariants({ variant: "default", size: "sm" }),
            "gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700"
          )}
        >
          <Plus className="size-3.5" />
          New Bill
        </Link>
      </div>

      <BillsTable bills={bills} searchQuery={search} />
    </div>
  );
}

export default function BillsPage(props: {
  searchParams: Promise<{ search?: string; status?: string }>;
}) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Bills History</h1>
        <p className="text-sm text-muted-foreground">
          Inspect invoices, print 80mm thermal or A4 copies, amend bills, or
          cancel with full stock reversal.
        </p>
      </div>

      <Suspense
        fallback={
          <div className="h-64 animate-pulse rounded-lg border bg-muted/40" />
        }
      >
        <BillsContent searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}
