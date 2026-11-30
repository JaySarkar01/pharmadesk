"use client";

import { useState } from "react";
import { IndianRupee } from "lucide-react";
import { SupplierPaymentDialog } from "@/components/dashboard/purchases/supplier-payment-dialog";
import { Button } from "@/components/ui/button";
import type {
  OpenPurchaseOption,
  PurchaseSupplierOption,
} from "@/lib/dashboard/purchase-queries";

export function PurchaseDetailPayButton({
  supplierId,
  purchaseId,
  invoiceNo,
  balanceDue,
  suppliers,
  openPurchases,
  todayIso,
}: {
  supplierId: string;
  purchaseId: string;
  invoiceNo: string;
  balanceDue: number;
  suppliers: PurchaseSupplierOption[];
  openPurchases: OpenPurchaseOption[];
  todayIso: string;
}) {
  const [open, setOpen] = useState(false);

  if (balanceDue <= 0) return null;

  return (
    <>
      <Button
        type="button"
        size="sm"
        className="gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700"
        onClick={() => setOpen(true)}
      >
        <IndianRupee className="size-3.5" />
        Record Payment
      </Button>

      <SupplierPaymentDialog
        open={open}
        onOpenChange={setOpen}
        suppliers={suppliers}
        openPurchases={openPurchases}
        todayIso={todayIso}
        preset={{
          supplierId,
          purchaseId,
          amount: balanceDue,
          referenceNo: invoiceNo,
        }}
      />
    </>
  );
}
