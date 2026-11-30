import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { PurchaseForm } from "@/components/dashboard/purchases/purchase-form";
import { buttonVariants } from "@/components/ui/button";
import { getPurchaseFormOptions } from "@/lib/dashboard/purchase-queries";
import { getCurrentProfile } from "@/lib/supabase/profile";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "New Purchase Entry",
};

async function NewPurchaseContent() {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/login");
  if (profile.role !== "owner" && profile.role !== "pharmacist") {
    redirect("/dashboard");
  }

  const { suppliers, products } = await getPurchaseFormOptions();

  const now = new Date();
  const todayIso = now.toISOString().slice(0, 10);
  const nextYear = new Date(now);
  nextYear.setFullYear(now.getFullYear() + 1);
  const defaultExpiryIso = nextYear.toISOString().slice(0, 10);

  return (
    <PurchaseForm
      suppliers={suppliers}
      products={products}
      todayIso={todayIso}
      defaultExpiryIso={defaultExpiryIso}
    />
  );
}

export default function NewPurchasePage() {
  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/dashboard/purchases"
          className={cn(
            buttonVariants({ variant: "ghost", size: "sm" }),
            "mb-2 gap-1.5 pl-0 text-muted-foreground"
          )}
        >
          <ArrowLeft className="size-3.5" />
          Back to Purchases
        </Link>
        <h1 className="text-2xl font-bold tracking-tight">
          New Purchase Entry
        </h1>
        <p className="text-sm text-muted-foreground">
          Saves purchase bill, creates/updates batches in tablets/units, and
          posts supplier ledger in one transaction.
        </p>
      </div>

      <Suspense
        fallback={
          <div className="h-96 animate-pulse rounded-lg border bg-muted/40" />
        }
      >
        <NewPurchaseContent />
      </Suspense>
    </div>
  );
}
