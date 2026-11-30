"use client";

import { useState } from "react";
import Link from "next/link";
import { Eye, IndianRupee } from "lucide-react";
import {
  type PaymentTarget,
  SupplierPaymentDialog,
} from "@/components/dashboard/purchases/supplier-payment-dialog";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatInr } from "@/lib/dashboard/ledger-utils";
import type {
  OpenPurchaseOption,
  PurchaseSupplierOption,
  PurchaseWithSupplier,
} from "@/lib/dashboard/purchase-queries";
import { cn } from "@/lib/utils";

const STATUS_BADGE: Record<string, string> = {
  paid: "bg-emerald-100 text-emerald-800",
  partial: "bg-amber-100 text-amber-800",
  unpaid: "bg-red-100 text-red-800",
};

export function PurchasesTable({
  purchases,
  suppliers,
  openPurchases,
  todayIso,
  searchQuery,
}: {
  purchases: PurchaseWithSupplier[];
  suppliers: PurchaseSupplierOption[];
  openPurchases: OpenPurchaseOption[];
  todayIso: string;
  searchQuery?: string;
}) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [preset, setPreset] = useState<PaymentTarget | null>(null);

  function openPayDialog(p?: PurchaseWithSupplier) {
    if (p) {
      const due = Math.max(
        0,
        Math.round((p.total_amount - p.paid_amount) * 100) / 100
      );
      setPreset({
        supplierId: p.supplier_id,
        purchaseId: p.id,
        amount: due,
        referenceNo: p.invoice_no,
      });
    } else {
      setPreset(null);
    }
    setDialogOpen(true);
  }

  return (
    <>
      <div className="mb-3 flex justify-end">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={suppliers.length === 0}
          className="gap-1.5"
          onClick={() => openPayDialog()}
        >
          <IndianRupee className="size-3.5" />
          Record Supplier Payment
        </Button>
      </div>

      {purchases.length === 0 ? (
        <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
          No purchase invoices found
          {searchQuery ? ` matching "${searchQuery}"` : ""}.
          {!searchQuery && (
            <div className="mt-3">
              <Link
                href="/dashboard/purchases/new"
                className={cn(
                  buttonVariants({ variant: "default", size: "sm" }),
                  "bg-emerald-600 text-white hover:bg-emerald-700"
                )}
              >
                Record your first purchase
              </Link>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-lg border bg-background">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Invoice No</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Supplier</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead className="hidden text-right sm:table-cell">
                  Paid
                </TableHead>
                <TableHead className="hidden text-right md:table-cell">
                  Balance Due
                </TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {purchases.map((p) => {
                const due = Math.max(
                  0,
                  Math.round((p.total_amount - p.paid_amount) * 100) / 100
                );
                return (
                  <TableRow key={p.id}>
                    <TableCell>
                      <Link
                        href={`/dashboard/purchases/${p.id}`}
                        className="font-mono text-xs font-semibold text-foreground hover:text-emerald-700 hover:underline"
                      >
                        {p.invoice_no}
                      </Link>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                      {new Date(p.invoice_date).toLocaleDateString("en-IN", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      })}
                    </TableCell>
                    <TableCell>
                      <Link
                        href={`/dashboard/suppliers/${p.supplier_id}`}
                        className="text-sm font-medium hover:text-emerald-700 hover:underline"
                      >
                        {p.supplier_name}
                      </Link>
                    </TableCell>
                    <TableCell className="text-right text-xs font-semibold tabular-nums">
                      {formatInr(p.total_amount)}
                    </TableCell>
                    <TableCell className="hidden text-right text-xs tabular-nums text-emerald-700 sm:table-cell">
                      {formatInr(p.paid_amount)}
                    </TableCell>
                    <TableCell className="hidden text-right text-xs font-medium tabular-nums text-amber-700 md:table-cell">
                      {formatInr(due)}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="secondary"
                        className={cn(
                          "text-xs capitalize",
                          STATUS_BADGE[p.payment_status] ?? ""
                        )}
                      >
                        {p.payment_status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        {due > 0 && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-7 gap-1 px-2 text-xs"
                            onClick={() => openPayDialog(p)}
                          >
                            <IndianRupee className="size-3" />
                            Pay
                          </Button>
                        )}
                        <Link
                          href={`/dashboard/purchases/${p.id}`}
                          className={cn(
                            buttonVariants({
                              variant: "ghost",
                              size: "icon-sm",
                            })
                          )}
                          title={`View ${p.invoice_no}`}
                        >
                          <Eye className="size-3.5" />
                          <span className="sr-only">View</span>
                        </Link>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      <SupplierPaymentDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        suppliers={suppliers}
        openPurchases={openPurchases}
        todayIso={todayIso}
        preset={preset}
      />
    </>
  );
}
