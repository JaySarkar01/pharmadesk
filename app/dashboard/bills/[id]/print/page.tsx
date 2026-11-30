import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { BillPrintViews } from "@/components/dashboard/billing/bill-print-views";
import { getBillById } from "@/lib/dashboard/billing-queries";
import { getCurrentProfile } from "@/lib/supabase/profile";

export const metadata: Metadata = {
  title: "Print Bill",
};

async function PrintBillContent({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ format?: string; autoprint?: string }>;
}) {
  const [{ id }, resolvedSearch, profile] = await Promise.all([
    params,
    searchParams,
    getCurrentProfile(),
  ]);
  if (!profile) redirect("/login");

  const detail = await getBillById(id, profile.store_name);
  if (!detail) notFound();

  const format = resolvedSearch.format === "80mm" ? "80mm" : "a4";
  const autoPrint = resolvedSearch.autoprint === "1";

  return (
    <BillPrintViews detail={detail} format={format} autoPrint={autoPrint} />
  );
}

export default function PrintBillPage(props: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ format?: string; autoprint?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="h-96 animate-pulse rounded-lg border bg-muted/40" />
      }
    >
      <PrintBillContent
        params={props.params}
        searchParams={props.searchParams}
      />
    </Suspense>
  );
}
