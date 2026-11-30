import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Plus, Search } from "lucide-react";
import { DoctorsTable } from "@/components/dashboard/doctors/doctors-table";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getDoctors } from "@/lib/dashboard/doctor-queries";
import { getCurrentProfile } from "@/lib/supabase/profile";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Doctors",
  description: "Prescribing doctor master directory.",
};

async function DoctorsContent({
  searchParams,
}: {
  searchParams: Promise<{ search?: string }>;
}) {
  const [resolved, profile] = await Promise.all([
    searchParams,
    getCurrentProfile(),
  ]);
  if (!profile) redirect("/login");

  const search = resolved.search ?? "";
  const doctors = await getDoctors(search, 150);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <form className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative min-w-60 flex-1 max-w-md">
            <Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
            <Input
              name="search"
              placeholder="Search doctor name, reg no, specialization, clinic…"
              defaultValue={search}
              className="pl-9"
            />
          </div>
          <Button type="submit" size="sm" variant="secondary">
            Search
          </Button>
          {search && (
            <Link
              href="/dashboard/doctors"
              className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}
            >
              Reset
            </Link>
          )}
        </form>

        <Link
          href="/dashboard/doctors/new"
          className={cn(
            buttonVariants({ variant: "default", size: "sm" }),
            "gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700"
          )}
        >
          <Plus className="size-3.5" />
          Add Doctor
        </Link>
      </div>

      <DoctorsTable
        doctors={doctors}
        role={profile.role}
        searchQuery={search}
      />
    </div>
  );
}

export default function DoctorsPage(props: {
  searchParams: Promise<{ search?: string }>;
}) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Doctor Master</h1>
        <p className="text-sm text-muted-foreground">
          Manage prescribing doctors, registration numbers, and clinics for
          Schedule H/H1/X billing.
        </p>
      </div>

      <Suspense
        fallback={
          <div className="h-64 animate-pulse rounded-lg border bg-muted/40" />
        }
      >
        <DoctorsContent searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}
