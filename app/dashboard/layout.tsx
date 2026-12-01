import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { getHeaderExpiryAlerts } from "@/lib/dashboard/expiry-queries";
import { getCurrentProfile } from "@/lib/supabase/profile";

export const metadata: Metadata = {
  title: {
    template: "%s | PharmaDesk",
    default: "Dashboard | PharmaDesk",
  },
  description: "Multi-tenant pharmacy ERP workspace.",
};

function DashboardLayoutSkeleton() {
  return (
    <div className="flex min-h-screen bg-muted/20">
      <aside className="hidden w-60 shrink-0 border-r border-border bg-background md:block">
        <div className="h-14 border-b border-border px-4 py-3">
          <div className="h-7 w-36 animate-pulse rounded bg-muted" />
        </div>
        <div className="space-y-3 p-4">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="h-7 animate-pulse rounded bg-muted" />
          ))}
        </div>
      </aside>
      <div className="flex flex-1 flex-col">
        <header className="flex h-14 items-center justify-between border-b border-border bg-background px-6">
          <div className="h-5 w-40 animate-pulse rounded bg-muted" />
          <div className="h-8 w-24 animate-pulse rounded bg-muted" />
        </header>
        <main className="p-6">
          <div className="h-48 animate-pulse rounded-lg border bg-muted/40" />
        </main>
      </div>
    </div>
  );
}

async function AuthenticatedDashboard({
  children,
}: {
  children: React.ReactNode;
}) {
  const profile = await getCurrentProfile();
  if (!profile) {
    redirect("/login");
  }

  const alertSummary = await getHeaderExpiryAlerts();

  return (
    <DashboardShell profile={profile} alertSummary={alertSummary}>
      {children}
    </DashboardShell>
  );
}

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense fallback={<DashboardLayoutSkeleton />}>
      <AuthenticatedDashboard>{children}</AuthenticatedDashboard>
    </Suspense>
  );
}
