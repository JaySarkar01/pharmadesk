"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Boxes,
  Clock,
  FileSpreadsheet,
  FlaskConical,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Pill,
  ReceiptText,
  RotateCcw,
  Settings,
  ShoppingBag,
  Stethoscope,
  Truck,
  UserCheck,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { signOutAction } from "@/app/login/actions";
import { NotificationBell } from "@/components/dashboard/expiry/notification-bell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SITE_CONFIG } from "@/lib/constants";
import type { HeaderAlertSummary } from "@/lib/dashboard/expiry-queries";
import {
  getMenuForRole,
  type SidebarIconKey,
} from "@/lib/dashboard/sidebar-config";
import type { CurrentProfile } from "@/lib/supabase/profile";
import { cn } from "@/lib/utils";

const ICONS: Record<SidebarIconKey, React.ComponentType<{ className?: string }>> =
  {
    dashboard: LayoutDashboard,
    products: Package,
    salts: FlaskConical,
    suppliers: Truck,
    customers: Users,
    doctors: Stethoscope,
    stock: Boxes,
    expiry: Clock,
    billing: ReceiptText,
    purchases: ShoppingBag,
    returns: RotateCcw,
    cashbook: Wallet,
    reports: FileSpreadsheet,
    staff: UserCheck,
    settings: Settings,
  };

const ROLE_BADGE_STYLES: Record<string, string> = {
  owner: "bg-emerald-100 text-emerald-800",
  pharmacist: "bg-blue-100 text-blue-800",
  cashier: "bg-amber-100 text-amber-800",
};

function SidebarNav({
  profile,
  onNavigate,
}: {
  profile: CurrentProfile;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const groups = getMenuForRole(profile.role);

  return (
    <div className="flex h-full flex-col">
      {/* Brand */}
      <div className="flex h-14 items-center gap-2.5 border-b border-border px-4">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-white">
          <Pill className="size-4" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-foreground">
            {SITE_CONFIG.name}
          </p>
          <p className="truncate text-[11px] text-muted-foreground">
            {profile.store_name}
          </p>
        </div>
      </div>

      {/* Groups */}
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {groups.map((group) => (
          <div key={group.title} className="space-y-1">
            <p className="px-2.5 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
              {group.title}
            </p>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = ICONS[item.icon];
                const isActive =
                  item.href === "/dashboard"
                    ? pathname === "/dashboard"
                    : pathname === item.href ||
                      pathname.startsWith(`${item.href}/`);

                if (item.soon) {
                  return (
                    <div
                      key={item.href}
                      aria-disabled="true"
                      className="flex cursor-not-allowed items-center justify-between rounded-md px-2.5 py-1.5 text-sm text-muted-foreground/60"
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className="size-4 shrink-0" />
                        <span>{item.label}</span>
                      </span>
                      <Badge
                        variant="outline"
                        className="px-1.5 py-0 text-[10px] font-normal text-muted-foreground"
                      >
                        Soon
                      </Badge>
                    </div>
                  );
                }

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={onNavigate}
                    className={cn(
                      "flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm transition-colors",
                      isActive
                        ? "bg-emerald-50 font-medium text-emerald-700"
                        : "text-muted-foreground hover:bg-accent hover:text-foreground"
                    )}
                  >
                    <Icon className="size-4 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Footer role info */}
      <div className="border-t border-border p-3">
        <div className="rounded-lg bg-muted/50 px-3 py-2">
          <div className="flex items-center justify-between gap-2">
            <p className="truncate text-xs font-medium text-foreground">
              {profile.full_name}
            </p>
            <Badge
              variant="secondary"
              className={cn(
                "text-[10px] capitalize",
                ROLE_BADGE_STYLES[profile.role] ?? ""
              )}
            >
              {profile.role}
            </Badge>
          </div>
          {profile.email && (
            <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
              {profile.email}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

export function DashboardShell({
  profile,
  alertSummary,
  children,
}: {
  profile: CurrentProfile;
  alertSummary: HeaderAlertSummary;
  children: React.ReactNode;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="flex min-h-screen bg-muted/20 print:block print:bg-white">
      {/* Desktop fixed sidebar */}
      <aside className="hidden w-60 shrink-0 border-r border-border bg-background md:fixed md:inset-y-0 md:left-0 md:z-30 md:flex md:flex-col print:hidden">
        <SidebarNav profile={profile} />
      </aside>

      {/* Mobile drawer overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden print:hidden">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 flex w-64 flex-col bg-background shadow-xl">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute top-3.5 right-3 rounded-md p-1 text-muted-foreground hover:bg-accent"
              aria-label="Close sidebar"
            >
              <X className="size-4" />
            </button>
            <SidebarNav
              profile={profile}
              onNavigate={() => setMobileOpen(false)}
            />
          </aside>
        </div>
      )}

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col md:pl-60 print:pl-0">
        {/* Top Header */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-4 border-b border-border bg-background px-4 sm:px-6 print:hidden">
          <div className="flex items-center gap-3 min-w-0">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="md:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
            >
              <Menu className="size-4" />
            </Button>
            <div className="flex items-center gap-2 min-w-0">
              <span className="truncate text-sm font-semibold text-foreground">
                {profile.store_name}
              </span>
              <Badge
                variant="secondary"
                className={cn(
                  "hidden text-[11px] capitalize sm:inline-flex",
                  ROLE_BADGE_STYLES[profile.role] ?? ""
                )}
              >
                {profile.role}
              </Badge>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <NotificationBell initialSummary={alertSummary} />
            <span className="hidden text-xs text-muted-foreground sm:inline">
              {profile.full_name}
            </span>
            <form action={signOutAction}>
              <Button
                type="submit"
                variant="outline"
                size="sm"
                className="gap-1.5"
              >
                <LogOut className="size-3.5" />
                <span className="hidden sm:inline">Sign Out</span>
              </Button>
            </form>
          </div>
        </header>

        {/* Page Content */}
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 print:max-w-none print:p-0">
          {children}
        </main>
      </div>
    </div>
  );
}
