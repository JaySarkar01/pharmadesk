import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { BillDetailActions } from "@/components/dashboard/billing/bill-detail-actions";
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
import { getBillById } from "@/lib/dashboard/billing-queries";
import { formatInr } from "@/lib/dashboard/ledger-utils";
import { getCurrentProfile } from "@/lib/supabase/profile";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Bill Details",
};

const BILL_STATUS_COLORS: Record<string, string> = {
  completed: "bg-emerald-100 text-emerald-800",
  cancelled: "bg-red-100 text-red-800",
  amended: "bg-amber-100 text-amber-800",
};

async function BillDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [{ id }, profile] = await Promise.all([params, getCurrentProfile()]);
  if (!profile) redirect("/login");

  const detail = await getBillById(id, profile.store_name);
  if (!detail) notFound();

  const { sale, items } = detail;
  const balanceDue = Math.max(
    0,
    Math.round((sale.total_amount - sale.paid_amount) * 100) / 100
  );

  return (
    <div className="space-y-6">
      <Card className="shadow-sm">
        <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle className="font-mono text-xl">{sale.bill_no}</CardTitle>
              <Badge
                variant="secondary"
                className={cn(
                  "capitalize",
                  BILL_STATUS_COLORS[sale.status] ?? ""
                )}
              >
                {sale.status}
              </Badge>
              <Badge variant="outline">{sale.payment_mode}</Badge>
            </div>
            <CardDescription className="space-x-3 text-xs">
              <span>
                Patient:{" "}
                <strong className="text-foreground">
                  {sale.customer_name ?? "Walk-in"}
                </strong>
                {sale.customer_mobile ? ` (${sale.customer_mobile})` : ""}
              </span>
              {sale.doctor_name && <span>Doctor: {sale.doctor_name}</span>}
              <span>
                Date:{" "}
                {new Date(sale.bill_date).toLocaleString("en-IN", {
                  day: "2-digit",
                  month: "short",
                  year: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                  hour12: true,
                })}
              </span>
            </CardDescription>
            {sale.cancel_reason && (
              <p className="text-xs text-muted-foreground">
                Reason: {sale.cancel_reason}
              </p>
            )}
            {sale.amended_from_sale_id && (
              <p className="text-xs">
                Replaces{" "}
                <Link
                  href={`/dashboard/bills/${sale.amended_from_sale_id}`}
                  className="text-emerald-700 hover:underline"
                >
                  previous bill
                </Link>
              </p>
            )}
          </div>

          <BillDetailActions
            saleId={sale.id}
            billNo={sale.bill_no}
            status={sale.status}
          />
        </CardHeader>
      </Card>

      {/* Summary */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Card className="shadow-sm">
          <CardHeader className="pb-1">
            <CardDescription className="text-xs">
              Value of Goods
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-lg font-bold tabular-nums">
              {formatInr(sale.subtotal)}
            </p>
            <p className="text-[11px] text-muted-foreground">
              Disc ({sale.discount_percent}%):{" "}
              {formatInr(sale.discount_amount)}
            </p>
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardHeader className="pb-1">
            <CardDescription className="text-xs">Taxable Value</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-lg font-bold tabular-nums">
              {formatInr(sale.taxable_amount)}
            </p>
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardHeader className="pb-1">
            <CardDescription className="text-xs">GST (Incl.)</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-lg font-bold tabular-nums">
              {formatInr(sale.gst_amount)}
            </p>
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardHeader className="pb-1">
            <CardDescription className="text-xs">Bill Total</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-lg font-bold tabular-nums text-emerald-700">
              {formatInr(sale.total_amount)}
            </p>
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardHeader className="pb-1">
            <CardDescription className="text-xs">
              Paid / Balance
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-lg font-bold tabular-nums">
              {formatInr(sale.paid_amount)}
            </p>
            <p className="text-[11px] text-muted-foreground">
              {balanceDue > 0 ? `Due: ${formatInr(balanceDue)}` : "Settled"}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Line items with FEFO batch splits */}
      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle className="text-base">Billed Medicines & Batches</CardTitle>
          <CardDescription>
            Batch-level allocation picked via FEFO.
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
                  <TableHead className="text-right">Units Sold</TableHead>
                  <TableHead className="text-right">MRP</TableHead>
                  <TableHead className="text-right">Disc</TableHead>
                  <TableHead className="text-right">GST</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell>
                      <div className="font-medium">{item.product_name}</div>
                      <div className="text-xs text-muted-foreground">
                        Pack: {item.pack_size} {item.product_unit}
                      </div>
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
                      {item.qty_base_units} {item.product_unit}
                    </TableCell>
                    <TableCell className="text-right text-xs tabular-nums">
                      {formatInr(item.mrp)}
                    </TableCell>
                    <TableCell className="text-right text-xs tabular-nums">
                      {formatInr(item.discount_amount)}
                    </TableCell>
                    <TableCell className="text-right text-xs tabular-nums">
                      {formatInr(item.gst_amount)} ({item.gst_percent}%)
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

export default function BillDetailPage(props: {
  params: Promise<{ id: string }>;
}) {
  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/dashboard/bills"
          className={cn(
            buttonVariants({ variant: "ghost", size: "sm" }),
            "gap-1.5 pl-0 text-muted-foreground"
          )}
        >
          <ArrowLeft className="size-3.5" />
          Back to Bills
        </Link>
      </div>

      <Suspense
        fallback={
          <div className="h-96 animate-pulse rounded-lg border bg-muted/40" />
        }
      >
        <BillDetailContent params={props.params} />
      </Suspense>
    </div>
  );
}
