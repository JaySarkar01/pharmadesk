"use client";

import Link from "next/link";
import { Plus, RotateCcw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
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
  PurchaseReturnRow,
  SalesReturnRow,
} from "@/lib/dashboard/return-queries";
import { cn } from "@/lib/utils";
import type { UserRole } from "@/types";

export function ReturnsListView({
  tab,
  role,
  salesReturns,
  purchaseReturns,
}: {
  tab: "sales" | "purchases";
  role: UserRole;
  salesReturns: SalesReturnRow[];
  purchaseReturns: PurchaseReturnRow[];
}) {
  const canPurchaseReturn = role === "owner" || role === "pharmacist";
  const activeTab = canPurchaseReturn ? tab : "sales";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 rounded-lg border bg-background p-1">
          <Link
            href="/dashboard/returns?tab=sales"
            className={cn(
              "flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
              activeTab === "sales"
                ? "bg-emerald-600 text-white"
                : "text-muted-foreground hover:bg-accent hover:text-foreground"
            )}
          >
            <RotateCcw className="size-3.5" />
            Sales Returns ({salesReturns.length})
          </Link>
          {canPurchaseReturn && (
            <Link
              href="/dashboard/returns?tab=purchases"
              className={cn(
                "flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                activeTab === "purchases"
                  ? "bg-emerald-600 text-white"
                  : "text-muted-foreground hover:bg-accent hover:text-foreground"
              )}
            >
              <RotateCcw className="size-3.5" />
              Purchase Returns ({purchaseReturns.length})
            </Link>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/dashboard/returns/sales/new"
            className={cn(
              buttonVariants({ variant: "default", size: "sm" }),
              "gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700"
            )}
          >
            <Plus className="size-3.5" />
            New Sales Return
          </Link>
          {canPurchaseReturn && (
            <Link
              href="/dashboard/returns/purchases/new"
              className={cn(
                buttonVariants({ variant: "outline", size: "sm" }),
                "gap-1.5"
              )}
            >
              <Plus className="size-3.5" />
              New Purchase Return
            </Link>
          )}
        </div>
      </div>

      {activeTab === "sales" ? (
        salesReturns.length === 0 ? (
          <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
            No sales returns recorded yet.
          </div>
        ) : (
          <div className="rounded-lg border bg-background">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Return No</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Original Bill</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead>Refund Mode</TableHead>
                  <TableHead className="text-right">Total Credit</TableHead>
                  <TableHead className="hidden md:table-cell">Reason</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {salesReturns.map((sr) => (
                  <TableRow key={sr.id}>
                    <TableCell className="font-mono text-xs font-semibold">
                      {sr.return_no}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                      {new Date(sr.return_date).toLocaleDateString("en-IN", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      })}
                    </TableCell>
                    <TableCell>
                      <Link
                        href={`/dashboard/bills/${sr.sale_id}`}
                        className="font-mono text-xs text-emerald-700 hover:underline"
                      >
                        {sr.bill_no}
                      </Link>
                    </TableCell>
                    <TableCell className="text-xs">
                      {sr.customer_id ? (
                        <Link
                          href={`/dashboard/customers/${sr.customer_id}`}
                          className="hover:underline"
                        >
                          {sr.customer_name ?? "Customer"}
                        </Link>
                      ) : (
                        "Walk-in"
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="text-[11px]">
                        {sr.refund_mode}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right text-xs font-semibold tabular-nums">
                      {formatInr(sr.total_amount)}
                    </TableCell>
                    <TableCell className="hidden max-w-xs truncate text-xs text-muted-foreground md:table-cell">
                      {sr.reason || "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )
      ) : purchaseReturns.length === 0 ? (
        <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
          No purchase returns recorded yet.
        </div>
      ) : (
        <div className="rounded-lg border bg-background">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Return No</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Invoice No</TableHead>
                <TableHead>Supplier</TableHead>
                <TableHead>Settlement</TableHead>
                <TableHead className="text-right">Debit Note Amt</TableHead>
                <TableHead className="hidden md:table-cell">Reason</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {purchaseReturns.map((pr) => (
                <TableRow key={pr.id}>
                  <TableCell className="font-mono text-xs font-semibold">
                    {pr.return_no}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                    {new Date(pr.return_date).toLocaleDateString("en-IN", {
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                    })}
                  </TableCell>
                  <TableCell>
                    <Link
                      href={`/dashboard/purchases/${pr.purchase_id}`}
                      className="font-mono text-xs text-emerald-700 hover:underline"
                    >
                      {pr.invoice_no}
                    </Link>
                  </TableCell>
                  <TableCell className="text-xs">
                    <Link
                      href={`/dashboard/suppliers/${pr.supplier_id}`}
                      className="hover:underline"
                    >
                      {pr.supplier_name}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className="text-[11px]">
                      {pr.settlement_mode}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right text-xs font-semibold tabular-nums">
                    {formatInr(pr.total_amount)}
                  </TableCell>
                  <TableCell className="hidden max-w-xs truncate text-xs text-muted-foreground md:table-cell">
                    {pr.reason || "—"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
