import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, BookOpen, RotateCcw } from "lucide-react";
import { PurchaseDetailPayButton } from "@/components/dashboard/purchases/purchase-detail-pay-button";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatInr } from "@/lib/dashboard/ledger-utils";
import {
  getOpenPurchases,
  getPurchaseById,
  getPurchaseFormOptions,
} from "@/lib/dashboard/purchase-queries";
import { getCurrentProfile } from "@/lib/supabase/profile";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Purchase Invoice",
};

const STATUS_BADGE: Record<string, string> = {
  paid: "bg-emerald-100 text-emerald-800",
  partial: "bg-amber-100 text-amber-800",
  unpaid: "bg-red-100 text-red-800",
};

async function PurchaseDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [{ id }, profile] = await Promise.all([params, getCurrentProfile()]);
  if (!profile) redirect("/login");
  if (profile.role !== "owner" && profile.role !== "pharmacist") {
    redirect("/dashboard");
  }

  const [detail, options, openPurchases] = await Promise.all([
    getPurchaseById(id),
    getPurchaseFormOptions(),
    getOpenPurchases(),
  ]);

  if (!detail) notFound();

  const { purchase, items } = detail;
  const balanceDue = Math.max(
    0,
    Math.round((purchase.total_amount - purchase.paid_amount) * 100) / 100
  );
  const todayIso = new Date().toISOString().slice(0, 10);

  return (
    <div className="space-y-6">
      <Card className="shadow-sm">
        <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle className="font-mono text-xl">
                {purchase.invoice_no}
              </CardTitle>
              <Badge
                variant="secondary"
                className={cn(
                  "capitalize",
                  STATUS_BADGE[purchase.payment_status] ?? ""
                )}
              >
                {purchase.payment_status}
              </Badge>
            </div>
            <CardDescription className="text-xs space-x-3">
              <span>
                Supplier:{" "}
                <Link
                  href={`/dashboard/suppliers/${purchase.supplier_id}`}
                  className="font-medium text-foreground hover:text-emerald-700 hover:underline"
                >
                  {purchase.supplier_name}
                </Link>
              </span>
              <span>
                Date:{" "}
                {new Date(purchase.invoice_date).toLocaleDateString("en-IN", {
                  day: "2-digit",
                  month: "short",
                  year: "numeric",
                })}
              </span>
              {purchase.notes && <span>Notes: {purchase.notes}</span>}
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/dashboard/suppliers/${purchase.supplier_id}`}
              className={cn(
                buttonVariants({ variant: "outline", size: "sm" }),
                "gap-1.5"
              )}
            >
              <BookOpen className="size-3.5" />
              Supplier Ledger
            </Link>
            <Link
              href={`/dashboard/returns/purchases/new?purchaseId=${purchase.id}`}
              className={cn(
                buttonVariants({ variant: "outline", size: "sm" }),
                "gap-1.5"
              )}
            >
              <RotateCcw className="size-3.5" />
              Purchase Return
            </Link>
            <PurchaseDetailPayButton
              supplierId={purchase.supplier_id}
              purchaseId={purchase.id}
              invoiceNo={purchase.invoice_no}
              balanceDue={balanceDue}
              suppliers={options.suppliers}
              openPurchases={openPurchases}
              todayIso={todayIso}
            />
          </div>
        </CardHeader>
      </Card>

      {/* Financial summary */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Card className="shadow-sm">
          <CardHeader className="pb-1">
            <CardDescription className="text-xs">Taxable Value</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-lg font-bold tabular-nums">
              {formatInr(purchase.taxable_amount)}
            </p>
            <p className="text-[11px] text-muted-foreground">
              Disc: {formatInr(purchase.discount_amount)}
            </p>
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardHeader className="pb-1">
            <CardDescription className="text-xs">Total GST</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-lg font-bold tabular-nums">
              {formatInr(purchase.gst_amount)}
            </p>
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardHeader className="pb-1">
            <CardDescription className="text-xs">Invoice Total</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-lg font-bold tabular-nums">
              {formatInr(purchase.total_amount)}
            </p>
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardHeader className="pb-1">
            <CardDescription className="text-xs">Paid Amount</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-lg font-bold tabular-nums text-emerald-700">
              {formatInr(purchase.paid_amount)}
            </p>
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardHeader className="pb-1">
            <CardDescription className="text-xs">Balance Due</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-lg font-bold tabular-nums text-amber-700">
              {formatInr(balanceDue)}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Items table */}
      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle className="text-base">Purchased Line Items</CardTitle>
          <CardDescription>
            Each row updated batch stock in base units (pack size × (qty + free
            qty)).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Medicine</TableHead>
                  <TableHead>Batch</TableHead>
                  <TableHead>Expiry</TableHead>
                  <TableHead className="text-right">Qty + Free</TableHead>
                  <TableHead className="text-right">Stock Added</TableHead>
                  <TableHead className="text-right">MRP</TableHead>
                  <TableHead className="text-right">Rate</TableHead>
                  <TableHead className="text-right">Disc %</TableHead>
                  <TableHead className="text-right">GST %</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell>
                      <div className="font-medium">{item.product_name}</div>
                      {item.product_company && (
                        <div className="text-xs text-muted-foreground">
                          {item.product_company}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {item.batch_no}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-xs">
                      {new Date(item.expiry_date).toLocaleDateString("en-IN", {
                        month: "short",
                        year: "numeric",
                      })}
                    </TableCell>
                    <TableCell className="text-right text-xs tabular-nums">
                      {item.qty}
                      {item.free_qty > 0 ? ` + ${item.free_qty}` : ""}
                    </TableCell>
                    <TableCell className="text-right text-xs font-medium text-emerald-700 tabular-nums">
                      +{item.total_base_units} {item.product_unit}
                    </TableCell>
                    <TableCell className="text-right text-xs tabular-nums">
                      {formatInr(item.mrp)}
                    </TableCell>
                    <TableCell className="text-right text-xs tabular-nums">
                      {formatInr(item.purchase_rate)}
                    </TableCell>
                    <TableCell className="text-right text-xs tabular-nums">
                      {item.discount_percent}%
                    </TableCell>
                    <TableCell className="text-right text-xs tabular-nums">
                      {item.gst_percent}%
                    </TableCell>
                    <TableCell className="text-right text-xs font-semibold tabular-nums">
                      {formatInr(item.line_total)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default function PurchaseDetailPage(props: {
  params: Promise<{ id: string }>;
}) {
  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/dashboard/purchases"
          className={cn(
            buttonVariants({ variant: "ghost", size: "sm" }),
            "gap-1.5 pl-0 text-muted-foreground"
          )}
        >
          <ArrowLeft className="size-3.5" />
          Back to Purchases
        </Link>
      </div>

      <Suspense
        fallback={
          <div className="h-96 animate-pulse rounded-lg border bg-muted/40" />
        }
      >
        <PurchaseDetailContent params={props.params} />
      </Suspense>
    </div>
  );
}
