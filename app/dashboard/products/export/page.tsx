import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { CsvDownloadButton } from "@/components/dashboard/products/csv-download-button";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getProductsForExport } from "@/lib/dashboard/product-queries";
import { getCurrentProfile } from "@/lib/supabase/profile";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Export Products CSV",
};

async function ExportContent() {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/login");
  const products = await getProductsForExport();
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Found <span className="font-semibold text-foreground">{products.length}</span>{" "}
        products in your store catalog ready for CSV export.
      </p>
      <CsvDownloadButton products={products} />
    </div>
  );
}

export default function ExportProductsPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <Link
          href="/dashboard/products"
          className={cn(
            buttonVariants({ variant: "ghost", size: "sm" }),
            "mb-2 gap-1.5 pl-0 text-muted-foreground"
          )}
        >
          <ArrowLeft className="size-3.5" />
          Back to Products
        </Link>
        <h1 className="text-2xl font-bold tracking-tight">
          Export Products CSV
        </h1>
      </div>

      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle className="text-base">Download Store Catalog</CardTitle>
          <CardDescription>
            Export all medicines including HSN, GST %, pack size, rack, and
            schedule into a CSV spreadsheet.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Suspense
            fallback={
              <div className="h-24 animate-pulse rounded-lg bg-muted/40" />
            }
          >
            <ExportContent />
          </Suspense>
        </CardContent>
      </Card>
    </div>
  );
}
