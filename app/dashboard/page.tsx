import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  Clock,
  Package,
  Plus,
  Skull,
  Stethoscope,
  Truck,
  Users,
} from "lucide-react";
import { DeadStockPanel } from "@/components/dashboard/stock/dead-stock-panel";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getInventoryOverview } from "@/lib/dashboard/inventory-queries";
import { formatInr } from "@/lib/dashboard/ledger-utils";
import { getCurrentProfile } from "@/lib/supabase/profile";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Dashboard",
  description: "Pharmacy store ERP dashboard overview.",
};

async function getOverviewCounts() {
  await connection();
  const supabase = await createClient();

  const [products, suppliers, customers, doctors] = await Promise.all([
    supabase
      .from("products")
      .select("id", { count: "exact", head: true })
      .eq("is_active", true),
    supabase
      .from("suppliers")
      .select("id", { count: "exact", head: true })
      .eq("is_active", true),
    supabase
      .from("customers")
      .select("id", { count: "exact", head: true })
      .eq("is_active", true),
    supabase
      .from("doctors")
      .select("id", { count: "exact", head: true })
      .eq("is_active", true),
  ]);

  return {
    products: products.error ? 0 : (products.count ?? 0),
    suppliers: suppliers.error ? 0 : (suppliers.count ?? 0),
    customers: customers.error ? 0 : (customers.count ?? 0),
    doctors: doctors.error ? 0 : (doctors.count ?? 0),
  };
}

async function OverviewStats() {
  const [counts, inventory, profile] = await Promise.all([
    getOverviewCounts(),
    getInventoryOverview(),
    getCurrentProfile(),
  ]);
  const inv = inventory.summary;

  const inventoryCards = [
    {
      label: "Live Stock (Unexpired)",
      value: `${inv.totalUnexpiredUnits} u`,
      subtitle: `${inv.inStockProducts} SKUs · Cost ${formatInr(inv.totalStockCost)}`,
      href: "/dashboard/stock?tab=batches",
      cta: "View stock",
      icon: Boxes,
      color: "text-emerald-600",
      bg: "bg-emerald-50",
    },
    {
      label: "Low Stock Alerts",
      value: `${inv.lowStockCount}`,
      subtitle: "At or below reorder level",
      href: "/dashboard/stock?tab=low-stock",
      cta: "View low stock",
      icon: AlertTriangle,
      color: inv.lowStockCount > 0 ? "text-amber-600" : "text-muted-foreground",
      bg: inv.lowStockCount > 0 ? "bg-amber-50" : "bg-muted",
    },
    {
      label: "Dead / Expired Stock",
      value: formatInr(inv.expiredStockCost),
      subtitle:
        inv.expiredUnits > 0
          ? `${inv.expiredUnits} units across ${inv.expiredBatchCount} batches · MRP ${formatInr(inv.expiredStockMrp)}`
          : "No dead/expired stock on shelf",
      href: "/dashboard/stock?tab=expiry&window=expired",
      cta: "Review & write off",
      icon: Skull,
      color: inv.expiredBatchCount > 0 ? "text-red-600" : "text-muted-foreground",
      bg: inv.expiredBatchCount > 0 ? "bg-red-50" : "bg-muted",
    },
    {
      label: "Expiring Soon (≤ 90d)",
      value: `${inv.expiringTotal90Count}`,
      subtitle: `≤30d: ${inv.expiring30Count} · ≤60d: ${inv.expiring60Count} · ≤90d: ${inv.expiring90Count}`,
      href: "/dashboard/expiry",
      cta: "Open expiry center",
      icon: Clock,
      color:
        inv.expiring30Count > 0
          ? "text-orange-600"
          : inv.expiringTotal90Count > 0
            ? "text-amber-600"
            : "text-muted-foreground",
      bg: inv.expiringTotal90Count > 0 ? "bg-orange-50" : "bg-muted",
    },
  ];

  const masterCards = [
    {
      label: "Active Medicines",
      value: counts.products,
      href: "/dashboard/products",
      icon: Package,
      color: "text-emerald-600",
      bg: "bg-emerald-50",
    },
    {
      label: "Suppliers",
      value: counts.suppliers,
      href: "/dashboard/suppliers",
      icon: Truck,
      color: "text-blue-600",
      bg: "bg-blue-50",
    },
    {
      label: "Customers",
      value: counts.customers,
      href: "/dashboard/customers",
      icon: Users,
      color: "text-violet-600",
      bg: "bg-violet-50",
    },
    {
      label: "Doctors",
      value: counts.doctors,
      href: "/dashboard/doctors",
      icon: Stethoscope,
      color: "text-amber-600",
      bg: "bg-amber-50",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Inventory & Alert Cards */}
      <div className="space-y-2">
        <h2 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
          Inventory & Expiry Alerts
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {inventoryCards.map((c) => (
            <Card key={c.label} className="shadow-sm">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardDescription className="text-xs font-medium">
                  {c.label}
                </CardDescription>
                <span className={`rounded-md p-1.5 ${c.bg}`}>
                  <c.icon className={`size-4 ${c.color}`} />
                </span>
              </CardHeader>
              <CardContent>
                <p className="text-3xl font-bold tabular-nums">{c.value}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {c.subtitle}
                </p>
                <Link
                  href={c.href}
                  className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-emerald-600 hover:underline"
                >
                  {c.cta} <ArrowRight className="size-3" />
                </Link>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>

      {/* Dead / Expired Stock One-Click Write-Off */}
      {inventory.expiredBatches.length > 0 && (
        <DeadStockPanel
          expiredBatches={inventory.expiredBatches}
          deadStockCost={inv.expiredStockCost}
          deadStockMrp={inv.expiredStockMrp}
          role={profile?.role ?? "cashier"}
        />
      )}

      {/* Store Master Counts */}
      <div className="space-y-2">
        <h2 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
          Store Masters
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {masterCards.map((c) => (
            <Card key={c.label} className="shadow-sm">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardDescription className="text-xs font-medium">
                  {c.label}
                </CardDescription>
                <span className={`rounded-md p-1.5 ${c.bg}`}>
                  <c.icon className={`size-4 ${c.color}`} />
                </span>
              </CardHeader>
              <CardContent>
                <p className="text-3xl font-bold tabular-nums">{c.value}</p>
                <Link
                  href={c.href}
                  className="mt-1 inline-flex items-center gap-1 text-xs text-emerald-600 hover:underline"
                >
                  Manage <ArrowRight className="size-3" />
                </Link>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}

function StatsSkeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
        <Card key={i} className="shadow-sm">
          <CardHeader className="pb-2">
            <div className="h-4 w-24 animate-pulse rounded bg-muted" />
          </CardHeader>
          <CardContent>
            <div className="h-8 w-12 animate-pulse rounded bg-muted" />
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

export default function DashboardPage() {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Store Overview</h1>
          <p className="text-sm text-muted-foreground">
            Monitor live stock, low-stock & expiry alerts, counter billing, and
            purchases.
          </p>
        </div>
        <Badge variant="secondary">Multi-Tenant Store ERP</Badge>
      </div>

      <Suspense fallback={<StatsSkeleton />}>
        <OverviewStats />
      </Suspense>

      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle className="text-base">Quick Actions</CardTitle>
          <CardDescription>
            Jump directly to counter billing, stock inward, or store masters.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2.5">
          <Link
            href="/dashboard/billing"
            className={cn(
              buttonVariants({ variant: "default", size: "sm" }),
              "gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700"
            )}
          >
            <Plus className="size-3.5" />
            Counter Billing
          </Link>
          <Link
            href="/dashboard/purchases/new"
            className={cn(
              buttonVariants({ variant: "outline", size: "sm" }),
              "gap-1.5"
            )}
          >
            <Plus className="size-3.5" />
            New Purchase
          </Link>
          <Link
            href="/dashboard/stock"
            className={cn(
              buttonVariants({ variant: "outline", size: "sm" }),
              "gap-1.5"
            )}
          >
            Stock & Alerts
          </Link>
          <Link
            href="/dashboard/products/new"
            className={cn(
              buttonVariants({ variant: "outline", size: "sm" }),
              "gap-1.5"
            )}
          >
            <Plus className="size-3.5" />
            Add Medicine
          </Link>
          <Link
            href="/dashboard/suppliers/new"
            className={cn(
              buttonVariants({ variant: "outline", size: "sm" }),
              "gap-1.5"
            )}
          >
            <Plus className="size-3.5" />
            Add Supplier
          </Link>
          <Link
            href="/dashboard/customers/new"
            className={cn(
              buttonVariants({ variant: "outline", size: "sm" }),
              "gap-1.5"
            )}
          >
            <Plus className="size-3.5" />
            Add Customer
          </Link>
          <Link
            href="/dashboard/doctors/new"
            className={cn(
              buttonVariants({ variant: "outline", size: "sm" }),
              "gap-1.5"
            )}
          >
            <Plus className="size-3.5" />
            Add Doctor
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
