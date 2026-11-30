import { Suspense } from "react";
import Link from "next/link";
import { RequestsTable } from "@/components/admin/requests-table";
import { getShopRequests } from "@/lib/admin/queries";

export const metadata = { title: "Shop Requests" };

const STATUS_TABS = [
  { label: "All", value: "all" },
  { label: "Pending", value: "pending" },
  { label: "Approved", value: "approved" },
  { label: "Rejected", value: "rejected" },
] as const;

type RequestFilter = (typeof STATUS_TABS)[number]["value"];

function parseStatus(raw: string | undefined): RequestFilter {
  if (raw === "pending" || raw === "approved" || raw === "rejected") {
    return raw;
  }
  return "all";
}

async function RequestsContent({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const resolved = await searchParams;
  const currentStatus = parseStatus(resolved.status);
  const requests = await getShopRequests(currentStatus);

  return (
    <>
      {/* Status filter tabs */}
      <div className="flex w-fit gap-1 rounded-lg border bg-background p-1">
        {STATUS_TABS.map((tab) => (
          <Link
            key={tab.value}
            href={
              tab.value === "all"
                ? "/admin/requests"
                : `/admin/requests?status=${tab.value}`
            }
            className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
              currentStatus === tab.value
                ? "bg-emerald-600 text-white"
                : "text-muted-foreground hover:bg-accent"
            }`}
          >
            {tab.label}
          </Link>
        ))}
      </div>

      <RequestsTable requests={requests} currentStatus={currentStatus} />
    </>
  );
}

export default function AdminRequestsPage(props: {
  searchParams: Promise<{ status?: string }>;
}) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Shop Requests</h1>
        <p className="text-sm text-muted-foreground">
          Review and manage pharmacy onboarding requests.
        </p>
      </div>

      <Suspense
        fallback={
          <div className="h-48 animate-pulse rounded-lg border bg-muted/40" />
        }
      >
        <RequestsContent searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}
