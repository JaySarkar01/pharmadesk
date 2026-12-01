import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { ProductForm } from "@/components/dashboard/products/product-form";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  getAllSalts,
  getProductById,
  getProductSalts,
} from "@/lib/dashboard/product-queries";
import { getCurrentProfile } from "@/lib/supabase/profile";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Edit Medicine",
};

async function EditProductContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [{ id }, profile] = await Promise.all([params, getCurrentProfile()]);
  if (!profile) redirect("/login");
  if (profile.role !== "owner" && profile.role !== "pharmacist") {
    redirect("/dashboard/products");
  }

  const [product, initialSalts, availableSalts] = await Promise.all([
    getProductById(id),
    getProductSalts(id),
    getAllSalts(),
  ]);
  if (!product) {
    notFound();
  }

  return (
    <ProductForm
      product={product}
      initialSalts={initialSalts}
      availableSalts={availableSalts}
    />
  );
}

export default function EditProductPage(props: {
  params: Promise<{ id: string }>;
}) {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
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
        <h1 className="text-2xl font-bold tracking-tight">Edit Medicine</h1>
      </div>

      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle className="text-base">Update Medicine Details</CardTitle>
          <CardDescription>
            Changes apply across future purchases and billing.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Suspense
            fallback={
              <div className="h-64 animate-pulse rounded-lg bg-muted/40" />
            }
          >
            <EditProductContent params={props.params} />
          </Suspense>
        </CardContent>
      </Card>
    </div>
  );
}
