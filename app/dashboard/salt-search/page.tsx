import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { SaltSearchView } from "@/components/dashboard/products/salt-search-view";
import { buttonVariants } from "@/components/ui/button";
import { searchProductsBySalt } from "@/lib/dashboard/product-queries";
import { getCurrentProfile } from "@/lib/supabase/profile";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Salt Search",
  description:
    "Search medicines by active salt / generic ingredient across your store catalog.",
};

async function SaltSearchContent({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const [resolved, profile] = await Promise.all([
    searchParams,
    getCurrentProfile(),
  ]);
  if (!profile) redirect("/login");

  const data = await searchProductsBySalt(resolved.q);

  return (
    <SaltSearchView
      query={data.query}
      salts={data.salts}
      products={data.products}
      role={profile.role}
    />
  );
}

export default function SaltSearchPage(props: {
  searchParams: Promise<{ q?: string }>;
}) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href="/dashboard/products"
            className={cn(
              buttonVariants({ variant: "ghost", size: "sm" }),
              "mb-1 gap-1.5 pl-0 text-muted-foreground"
            )}
          >
            <ArrowLeft className="size-3.5" />
            Back to Products
          </Link>
          <h1 className="text-2xl font-bold tracking-tight">Salt Search</h1>
          <p className="text-sm text-muted-foreground">
            Find every medicine containing a given salt and compare stock, price
            per tablet, expiry, and exact alternatives.
          </p>
        </div>
      </div>

      <Suspense
        fallback={
          <div className="h-64 animate-pulse rounded-lg border bg-muted/40" />
        }
      >
        <SaltSearchContent searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}
