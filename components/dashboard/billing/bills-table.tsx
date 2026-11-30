"use client";

import { useState } from "react";
import Link from "next/link";
import { Eye, FileText, PencilLine, Printer, XCircle } from "lucide-react";
import {
  CancelBillDialog,
  type CancelBillTarget,
} from "@/components/dashboard/billing/cancel-bill-dialog";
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
import type { BillListRow } from "@/lib/dashboard/billing-queries";
import { formatInr } from "@/lib/dashboard/ledger-utils";
import { cn } from "@/lib/utils";

const BILL_STATUS_COLORS: Record<string, string> = {
  completed: "bg-emerald-100 text-emerald-800",
  cancelled: "bg-red-100 text-red-800",
  amended: "bg-amber-100 text-amber-800",
};

export function BillsTable({
  bills,
  searchQuery,
  compact = false,
}: {
  bills: BillListRow[];
  searchQuery?: string;
  compact?: boolean;
}) {
  const [cancelTarget, setCancelTarget] = useState<CancelBillTarget | null>(
    null
  );

  if (bills.length === 0) {
    return (
      <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
        No bills found{searchQuery ? ` matching "${searchQuery}"` : ""}.
      </div>
    );
  }

  return (
    <>
      <div className="rounded-lg border bg-background">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Bill No</TableHead>
              <TableHead>Date & Time</TableHead>
              <TableHead>Patient</TableHead>
              {!compact && (
                <TableHead className="hidden md:table-cell">Doctor</TableHead>
              )}
              <TableHead>Mode</TableHead>
              <TableHead className="text-right">Total</TableHead>
              {!compact && (
                <TableHead className="hidden text-right sm:table-cell">
                  Paid
                </TableHead>
              )}
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {bills.map((bill) => (
              <TableRow
                key={bill.id}
                className={bill.status !== "completed" ? "opacity-70" : ""}
              >
                <TableCell>
                  <Link
                    href={`/dashboard/bills/${bill.id}`}
                    className="font-mono text-xs font-semibold text-foreground hover:text-emerald-700 hover:underline"
                  >
                    {bill.bill_no}
                  </Link>
                </TableCell>
                <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                  {new Date(bill.bill_date).toLocaleString("en-IN", {
                    day: "2-digit",
                    month: "short",
                    hour: "2-digit",
                    minute: "2-digit",
                    hour12: true,
                  })}
                </TableCell>
                <TableCell className="text-xs">
                  <div className="font-medium text-foreground">
                    {bill.customer_name ?? "Walk-in"}
                  </div>
                  {bill.customer_mobile && (
                    <div className="text-[11px] text-muted-foreground">
                      {bill.customer_mobile}
                    </div>
                  )}
                </TableCell>
                {!compact && (
                  <TableCell className="hidden text-xs text-muted-foreground md:table-cell">
                    {bill.doctor_name ?? "—"}
                  </TableCell>
                )}
                <TableCell className="text-xs">{bill.payment_mode}</TableCell>
                <TableCell className="text-right text-xs font-semibold tabular-nums">
                  {formatInr(bill.total_amount)}
                </TableCell>
                {!compact && (
                  <TableCell className="hidden text-right text-xs tabular-nums text-emerald-700 sm:table-cell">
                    {formatInr(bill.paid_amount)}
                  </TableCell>
                )}
                <TableCell>
                  <Badge
                    variant="secondary"
                    className={cn(
                      "text-[11px] capitalize",
                      BILL_STATUS_COLORS[bill.status] ?? ""
                    )}
                  >
                    {bill.status}
                  </Badge>
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex items-center justify-end gap-1">
                    <Link
                      href={`/dashboard/bills/${bill.id}`}
                      className={cn(
                        buttonVariants({ variant: "ghost", size: "icon-sm" })
                      )}
                      title={`View ${bill.bill_no}`}
                    >
                      <Eye className="size-3.5" />
                      <span className="sr-only">View</span>
                    </Link>
                    <Link
                      href={`/dashboard/bills/${bill.id}/print?format=80mm`}
                      className={cn(
                        buttonVariants({ variant: "ghost", size: "icon-sm" })
                      )}
                      title="Print 80mm Thermal"
                    >
                      <Printer className="size-3.5" />
                      <span className="sr-only">Print 80mm</span>
                    </Link>
                    <Link
                      href={`/dashboard/bills/${bill.id}/print?format=a4`}
                      className={cn(
                        buttonVariants({ variant: "ghost", size: "icon-sm" })
                      )}
                      title="Print A4 Invoice"
                    >
                      <FileText className="size-3.5" />
                      <span className="sr-only">Print A4</span>
                    </Link>
                    {bill.status === "completed" && (
                      <>
                        <Link
                          href={`/dashboard/billing?amend=${bill.id}`}
                          className={cn(
                            buttonVariants({
                              variant: "ghost",
                              size: "icon-sm",
                            })
                          )}
                          title={`Amend ${bill.bill_no}`}
                        >
                          <PencilLine className="size-3.5" />
                          <span className="sr-only">Amend</span>
                        </Link>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          className="text-destructive hover:text-destructive"
                          onClick={() =>
                            setCancelTarget({
                              id: bill.id,
                              billNo: bill.bill_no,
                            })
                          }
                          title={`Cancel ${bill.bill_no}`}
                        >
                          <XCircle className="size-3.5" />
                          <span className="sr-only">Cancel</span>
                        </Button>
                      </>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <CancelBillDialog
        target={cancelTarget}
        onClose={() => setCancelTarget(null)}
      />
    </>
  );
}
