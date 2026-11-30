"use client";

import { useState } from "react";
import Link from "next/link";
import { FileText, PencilLine, Printer, RotateCcw, XCircle } from "lucide-react";
import { CancelBillDialog } from "@/components/dashboard/billing/cancel-bill-dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { SaleStatus } from "@/types";

export function BillDetailActions({
  saleId,
  billNo,
  status,
}: {
  saleId: string;
  billNo: string;
  status: SaleStatus;
}) {
  const [cancelOpen, setCancelOpen] = useState(false);

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Link
          href={`/dashboard/bills/${saleId}/print?format=80mm`}
          className={cn(
            buttonVariants({ variant: "outline", size: "sm" }),
            "gap-1.5"
          )}
        >
          <Printer className="size-3.5" />
          Print 80mm
        </Link>
        <Link
          href={`/dashboard/bills/${saleId}/print?format=a4`}
          className={cn(
            buttonVariants({ variant: "outline", size: "sm" }),
            "gap-1.5"
          )}
        >
          <FileText className="size-3.5" />
          Print A4
        </Link>
        {status === "completed" && (
          <>
            <Link
              href={`/dashboard/returns/sales/new?saleId=${saleId}`}
              className={cn(
                buttonVariants({ variant: "outline", size: "sm" }),
                "gap-1.5"
              )}
            >
              <RotateCcw className="size-3.5" />
              Sales Return
            </Link>
            <Link
              href={`/dashboard/billing?amend=${saleId}`}
              className={cn(
                buttonVariants({ variant: "default", size: "sm" }),
                "gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700"
              )}
            >
              <PencilLine className="size-3.5" />
              Amend Bill
            </Link>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              className="gap-1.5"
              onClick={() => setCancelOpen(true)}
            >
              <XCircle className="size-3.5" />
              Cancel Bill
            </Button>
          </>
        )}
      </div>

      <CancelBillDialog
        target={cancelOpen ? { id: saleId, billNo } : null}
        onClose={() => setCancelOpen(false)}
      />
    </>
  );
}
