import { Suspense } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ClipboardList,
  Pause,
  ShieldCheck,
  Store,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getAdminDashboardStats } from "@/lib/admin/queries";

export const metadata = { title: "Dashboard" };

async function DashboardStatsGrid() {
  const stats = await getAdminDashboardStats();

  const cards = [
    {
      label: "Total Shops",
      value: stats.totalShops,
      icon: Store,
      color: "text-blue-600",
      bg: "bg-blue-50",
    },
    {
      label: "Pending Requests",
      value: stats.pendingRequests,
      icon: ClipboardList,
      color: "text-amber-600",
      bg: "bg-amber-50",
      href: "/admin/requests?status=pending",
    },
    {
      label: "Active Shops",
      value: stats.activeShops,
      icon: ShieldCheck,
      color: "text-emerald-600",
      bg: "bg-emerald-50",
    },
    {
      label: "Suspended",
      value: stats.suspendedShops,
      icon: Pause,
      color: "text-red-600",
      bg: "bg-red-50",
    },
  ];

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {cards.map((c) => (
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
            <p className="text-3xl font-bold">{c.value}</p>
            {c.href && c.value > 0 && (
              <Link
                href={c.href}
                className="mt-1 inline-flex items-center gap-1 text-xs text-emerald-600 hover:underline"
              >
                Review now <ArrowRight className="size-3" />
              </Link>
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

function DashboardStatsSkeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {[0, 1, 2, 3].map((i) => (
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

export default function AdminDashboardPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
        <p className="text-sm text-muted-foreground">
          Platform overview and quick stats.
        </p>
      </div>

      {/* Stats grid */}
      <Suspense fallback={<DashboardStatsSkeleton />}>
        <DashboardStatsGrid />
      </Suspense>

      {/* Quick links */}
      <div className="grid gap-4 sm:grid-cols-2">
        <Card className="shadow-sm">
          <CardHeader>
            <CardTitle className="text-base">Shop Requests</CardTitle>
            <CardDescription>
              Approve or reject new pharmacy onboarding requests.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link href="/admin/requests">
              <Badge
                variant="secondary"
                className="cursor-pointer gap-1 hover:bg-accent"
              >
                View Requests <ArrowRight className="size-3" />
              </Badge>
            </Link>
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardHeader>
            <CardTitle className="text-base">Manage Shops</CardTitle>
            <CardDescription>
              Suspend, reactivate, reset passwords, or soft-delete stores.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link href="/admin/shops">
              <Badge
                variant="secondary"
                className="cursor-pointer gap-1 hover:bg-accent"
              >
                View Shops <ArrowRight className="size-3" />
              </Badge>
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
