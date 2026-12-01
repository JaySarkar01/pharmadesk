import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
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
import { getAllSalts } from "@/lib/dashboard/product-queries";
import { getCurrentProfile } from "@/lib/supabase/profile";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Add Medicine",
};

async function NewProductGuard() {
  const [profile, availableSalts] = await Promise.all([
    getCurrentProfile(),
    getAllSalts(),
  ]);
  if (!profile) redirect("/login");
  if (profile.role !== "owner" && profile.role !== "pharmacist") {
    redirect("/dashboard/products");
  }

  return <ProductForm availableSalts={availableSalts} />;
}

export default function NewProductPage() {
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
        <h1 className="text-2xl font-bold tracking-tight">Add Medicine</h1>
      </div>

      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle className="text-base">Medicine Details</CardTitle>
          <CardDescription>
            Pack size defines how many tablets/units make one strip or pack for
            inventory conversion.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Suspense
            fallback={
              <div className="h-64 animate-pulse rounded-lg bg-muted/40" />
            }
          >
            <NewProductGuard />
          </Suspense>
        </CardContent>
      </Card>
    </div>
  );
}
