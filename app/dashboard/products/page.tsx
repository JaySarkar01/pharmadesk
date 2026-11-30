import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Download, Plus, Search, Upload } from "lucide-react";
import { ProductsTable } from "@/components/dashboard/products/products-table";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getProducts } from "@/lib/dashboard/product-queries";
import { getCurrentProfile } from "@/lib/supabase/profile";
import { cn } from "@/lib/utils";
import { PRODUCT_SCHEDULES } from "@/lib/validations/product";

export const metadata: Metadata = {
  title: "Products",
  description: "Medicine and product master catalog.",
};

async function ProductsContent({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; schedule?: string }>;
}) {
  const [resolved, profile] = await Promise.all([
    searchParams,
    getCurrentProfile(),
  ]);

  const search = resolved.search ?? "";
  const schedule = resolved.schedule ?? "";
  const products = await getProducts(search, schedule, 150);
  const role = profile?.role ?? "cashier";
  const canEdit = role === "owner" || role === "pharmacist";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <form className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative min-w-60 flex-1 max-w-md">
            <Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
            <Input
              name="search"
              placeholder="Search name, company, or salt composition…"
              defaultValue={search}
              className="pl-9"
            />
          </div>
          <select
            name="schedule"
            defaultValue={schedule}
            className="h-8 rounded-lg border border-input bg-background px-2.5 text-sm outline-none focus-visible:border-ring"
            aria-label="Filter by schedule"
          >
            <option value="">All Schedules</option>
            {PRODUCT_SCHEDULES.map((s) => (
              <option key={s} value={s}>
                Schedule {s}
              </option>
            ))}
          </select>
          <Button type="submit" size="sm" variant="secondary">
            Search
          </Button>
          {(search || schedule) && (
            <Link
              href="/dashboard/products"
              className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}
            >
              Reset
            </Link>
          )}
        </form>

        <div className="flex items-center gap-2">
          <Link
            href="/dashboard/products/export"
            className={cn(
              buttonVariants({ variant: "outline", size: "sm" }),
              "gap-1.5"
            )}
          >
            <Download className="size-3.5" />
            Export CSV
          </Link>
          {canEdit && (
            <>
              <Link
                href="/dashboard/products/import"
                className={cn(
                  buttonVariants({ variant: "outline", size: "sm" }),
                  "gap-1.5"
                )}
              >
                <Upload className="size-3.5" />
                Import CSV
              </Link>
              <Link
                href="/dashboard/products/new"
                className={cn(
                  buttonVariants({ variant: "default", size: "sm" }),
                  "gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700"
                )}
              >
                <Plus className="size-3.5" />
                Add Medicine
              </Link>
            </>
          )}
        </div>
      </div>

      <ProductsTable products={products} role={role} searchQuery={search} />
    </div>
  );
}

export default function ProductsPage(props: {
  searchParams: Promise<{ search?: string; schedule?: string }>;
}) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Product Master</h1>
        <p className="text-sm text-muted-foreground">
          Manage medicines, salt compositions, HSN/GST rates, pack sizes, racks,
          and drug schedules.
        </p>
      </div>

      <Suspense
        fallback={
          <div className="h-64 animate-pulse rounded-lg border bg-muted/40" />
        }
      >
        <ProductsContent searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}
