import type { Metadata } from "next";
import Link from "next/link";
import {
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Pill,
  ScrollText,
  Store,
} from "lucide-react";
import { adminSignOutAction } from "@/app/admin/login/actions";
import { Button } from "@/components/ui/button";
import { SITE_CONFIG } from "@/lib/constants";

export const metadata: Metadata = {
  title: {
    template: "%s | Admin · PharmaDesk",
    default: "Admin · PharmaDesk",
  },
  description: "Platform administration console.",
};

const NAV_LINKS = [
  { label: "Dashboard", href: "/admin", icon: LayoutDashboard },
  { label: "Requests", href: "/admin/requests", icon: ClipboardList },
  { label: "Shops", href: "/admin/shops", icon: Store },
  { label: "Audit Log", href: "/admin/audit-log", icon: ScrollText },
] as const;

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col bg-muted/20">
      {/* ── Header ── */}
      <header className="sticky top-0 z-40 border-b border-border bg-background">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          {/* Brand */}
          <Link
            href="/admin"
            className="flex shrink-0 items-center gap-2 font-semibold text-foreground"
          >
            <span className="flex size-8 items-center justify-center rounded-lg bg-emerald-600 text-white">
              <Pill className="size-4" />
            </span>
            <span className="hidden sm:inline">{SITE_CONFIG.name} Admin</span>
          </Link>

          {/* Nav links */}
          <nav className="flex items-center gap-1">
            {NAV_LINKS.map(({ label, href, icon: Icon }) => (
              <Link
                key={href}
                href={href}
                className="flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              >
                <Icon className="size-4" />
                <span className="hidden md:inline">{label}</span>
              </Link>
            ))}
          </nav>

          {/* Sign out */}
          <form action={adminSignOutAction}>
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

      {/* ── Main ── */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        {children}
      </main>
    </div>
  );
}
