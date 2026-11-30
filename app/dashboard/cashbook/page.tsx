import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CashbookView } from "@/components/dashboard/cashbook/cashbook-view";
import {
  getDailyCashbookPageData,
  todayIstIso,
} from "@/lib/dashboard/cashbook-queries";
import { getCurrentProfile } from "@/lib/supabase/profile";

export const metadata: Metadata = {
  title: "Cash Book & Day Closing",
  description: "Daily cash book, UPI/card totals, expense entry, and day-end closing.",
};

async function CashbookContent({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const profile = await getCurrentProfile();
  if (!profile) {
    redirect("/login");
  }

  const sp = await searchParams;
  const data = await getDailyCashbookPageData(sp.date);

  return (
    <CashbookView
      key={`${data.date}-${data.summary.closing?.closed_at ?? "open"}`}
      date={data.date}
      todayDate={todayIstIso()}
      storeName={profile.store_name}
      userRole={profile.role}
      summary={data.summary}
      entries={data.entries}
      expenses={data.expenses}
      recentClosings={data.recentClosings}
    />
  );
}

export default function CashbookPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-8 w-64 animate-pulse rounded bg-muted" />
          <div className="grid gap-4 sm:grid-cols-4">
            <div className="h-24 animate-pulse rounded-xl bg-muted" />
            <div className="h-24 animate-pulse rounded-xl bg-muted" />
            <div className="h-24 animate-pulse rounded-xl bg-muted" />
            <div className="h-24 animate-pulse rounded-xl bg-muted" />
          </div>
          <div className="h-72 animate-pulse rounded-xl bg-muted" />
        </div>
      }
    >
      <CashbookContent searchParams={searchParams} />
    </Suspense>
  );
}
