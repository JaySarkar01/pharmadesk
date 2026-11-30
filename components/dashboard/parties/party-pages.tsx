import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, Plus, Search } from "lucide-react";
import { PartiesTable } from "@/components/dashboard/parties/parties-table";
import { PartyForm } from "@/components/dashboard/parties/party-form";
import { PartyLedgerView } from "@/components/dashboard/parties/party-ledger-view";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  getPartiesWithBalance,
  getPartyById,
  getPartyLedger,
} from "@/lib/dashboard/party-queries";
import { getCurrentProfile } from "@/lib/supabase/profile";
import { cn } from "@/lib/utils";
import type { PartyType } from "@/types";

function partyMeta(partyType: PartyType) {
  return partyType === "supplier"
    ? {
        singular: "Supplier",
        plural: "Suppliers",
        basePath: "/dashboard/suppliers",
        subtitle: "Manage pharmaceutical distributors, GSTINs, and payables.",
      }
    : {
        singular: "Customer",
        plural: "Customers",
        basePath: "/dashboard/customers",
        subtitle: "Manage retail/credit customers, GSTINs, and udhaar ledgers.",
      };
}

async function PartyListContent({
  partyType,
  searchParams,
}: {
  partyType: PartyType;
  searchParams: Promise<{ search?: string }>;
}) {
  const [resolved, profile] = await Promise.all([
    searchParams,
    getCurrentProfile(),
  ]);
  if (!profile) redirect("/login");
  if (partyType === "supplier" && profile.role === "cashier") {
    redirect("/dashboard");
  }

  const meta = partyMeta(partyType);
  const search = resolved.search ?? "";
  const parties = await getPartiesWithBalance(partyType, search, 150);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <form className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative min-w-60 flex-1 max-w-md">
            <Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
            <Input
              name="search"
              placeholder={`Search ${meta.singular.toLowerCase()} name, mobile, or GSTIN…`}
              defaultValue={search}
              className="pl-9"
            />
          </div>
          <Button type="submit" size="sm" variant="secondary">
            Search
          </Button>
          {search && (
            <Link
              href={meta.basePath}
              className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}
            >
              Reset
            </Link>
          )}
        </form>

        <Link
          href={`${meta.basePath}/new`}
          className={cn(
            buttonVariants({ variant: "default", size: "sm" }),
            "gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700"
          )}
        >
          <Plus className="size-3.5" />
          Add {meta.singular}
        </Link>
      </div>

      <PartiesTable
        partyType={partyType}
        parties={parties}
        role={profile.role}
        searchQuery={search}
      />
    </div>
  );
}

export function PartyListPageView({
  partyType,
  searchParams,
}: {
  partyType: PartyType;
  searchParams: Promise<{ search?: string }>;
}) {
  const meta = partyMeta(partyType);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{meta.plural}</h1>
        <p className="text-sm text-muted-foreground">{meta.subtitle}</p>
      </div>

      <Suspense
        fallback={
          <div className="h-64 animate-pulse rounded-lg border bg-muted/40" />
        }
      >
        <PartyListContent partyType={partyType} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function PartyNewGuard({ partyType }: { partyType: PartyType }) {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/login");
  if (partyType === "supplier" && profile.role === "cashier") {
    redirect("/dashboard");
  }
  return <PartyForm partyType={partyType} />;
}

export function PartyNewPageView({ partyType }: { partyType: PartyType }) {
  const meta = partyMeta(partyType);
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <Link
          href={meta.basePath}
          className={cn(
            buttonVariants({ variant: "ghost", size: "sm" }),
            "mb-2 gap-1.5 pl-0 text-muted-foreground"
          )}
        >
          <ArrowLeft className="size-3.5" />
          Back to {meta.plural}
        </Link>
        <h1 className="text-2xl font-bold tracking-tight">
          Add {meta.singular}
        </h1>
      </div>

      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle className="text-base">{meta.singular} Details</CardTitle>
          <CardDescription>
            Enter contact details, GSTIN, and any opening ledger balance.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Suspense
            fallback={
              <div className="h-56 animate-pulse rounded-lg bg-muted/40" />
            }
          >
            <PartyNewGuard partyType={partyType} />
          </Suspense>
        </CardContent>
      </Card>
    </div>
  );
}

async function PartyEditContent({
  partyType,
  params,
}: {
  partyType: PartyType;
  params: Promise<{ id: string }>;
}) {
  const [{ id }, profile] = await Promise.all([params, getCurrentProfile()]);
  if (!profile) redirect("/login");
  if (partyType === "supplier" && profile.role === "cashier") {
    redirect("/dashboard");
  }

  const party = await getPartyById(partyType, id);
  if (!party) notFound();

  return <PartyForm partyType={partyType} party={party} />;
}

export function PartyEditPageView({
  partyType,
  params,
}: {
  partyType: PartyType;
  params: Promise<{ id: string }>;
}) {
  const meta = partyMeta(partyType);
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <Link
          href={meta.basePath}
          className={cn(
            buttonVariants({ variant: "ghost", size: "sm" }),
            "mb-2 gap-1.5 pl-0 text-muted-foreground"
          )}
        >
          <ArrowLeft className="size-3.5" />
          Back to {meta.plural}
        </Link>
        <h1 className="text-2xl font-bold tracking-tight">
          Edit {meta.singular}
        </h1>
      </div>

      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle className="text-base">
            Update {meta.singular} Details
          </CardTitle>
          <CardDescription>
            Updating opening balance automatically updates the running ledger.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Suspense
            fallback={
              <div className="h-56 animate-pulse rounded-lg bg-muted/40" />
            }
          >
            <PartyEditContent partyType={partyType} params={params} />
          </Suspense>
        </CardContent>
      </Card>
    </div>
  );
}

async function PartyLedgerContent({
  partyType,
  params,
}: {
  partyType: PartyType;
  params: Promise<{ id: string }>;
}) {
  const [{ id }, profile] = await Promise.all([params, getCurrentProfile()]);
  if (!profile) redirect("/login");
  if (partyType === "supplier" && profile.role === "cashier") {
    redirect("/dashboard");
  }

  const data = await getPartyLedger(partyType, id);
  if (!data) notFound();

  // Compute today's ISO date after async request-bound DB work
  const todayIso = new Date().toISOString().slice(0, 10);

  return (
    <PartyLedgerView
      partyType={partyType}
      party={data.party}
      entries={data.entries}
      summary={data.summary}
      role={profile.role}
      todayIso={todayIso}
    />
  );
}

export function PartyLedgerPageView({
  partyType,
  params,
}: {
  partyType: PartyType;
  params: Promise<{ id: string }>;
}) {
  const meta = partyMeta(partyType);
  return (
    <div className="space-y-6">
      <div>
        <Link
          href={meta.basePath}
          className={cn(
            buttonVariants({ variant: "ghost", size: "sm" }),
            "gap-1.5 pl-0 text-muted-foreground"
          )}
        >
          <ArrowLeft className="size-3.5" />
          Back to {meta.plural}
        </Link>
      </div>

      <Suspense
        fallback={
          <div className="h-80 animate-pulse rounded-lg border bg-muted/40" />
        }
      >
        <PartyLedgerContent partyType={partyType} params={params} />
      </Suspense>
    </div>
  );
}
