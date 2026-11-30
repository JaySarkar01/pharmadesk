"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, IndianRupee, Loader2 } from "lucide-react";
import { useForm, useWatch } from "react-hook-form";
import { recordSupplierPaymentAction } from "@/app/dashboard/purchases/actions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatInr } from "@/lib/dashboard/ledger-utils";
import type {
  OpenPurchaseOption,
  PurchaseSupplierOption,
} from "@/lib/dashboard/purchase-queries";
import { PAYMENT_MODES } from "@/lib/validations/party";
import {
  type SupplierPaymentInput,
  supplierPaymentSchema,
} from "@/lib/validations/purchase";

export interface PaymentTarget {
  supplierId: string;
  purchaseId?: string;
  amount?: number;
  referenceNo?: string;
}

function SupplierPaymentForm({
  onClose,
  suppliers,
  openPurchases,
  todayIso,
  preset,
}: {
  onClose: () => void;
  suppliers: PurchaseSupplierOption[];
  openPurchases: OpenPurchaseOption[];
  todayIso: string;
  preset?: PaymentTarget | null;
}) {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);

  const form = useForm<SupplierPaymentInput>({
    resolver: zodResolver(supplierPaymentSchema),
    defaultValues: {
      supplier_id: preset?.supplierId ?? suppliers[0]?.id ?? "",
      purchase_id: preset?.purchaseId ?? "",
      payment_date: todayIso,
      amount: preset?.amount ?? 0,
      payment_mode: "Cash",
      reference_no: preset?.referenceNo ?? "",
      notes: "",
    },
  });

  const selectedSupplierId = useWatch({
    control: form.control,
    name: "supplier_id",
  });
  const selectedPurchaseId = useWatch({
    control: form.control,
    name: "purchase_id",
  });

  const matchingInvoices = openPurchases.filter(
    (p) => p.supplier_id === selectedSupplierId
  );

  function handleInvoiceChange(purchaseId: string) {
    form.setValue("purchase_id", purchaseId);
    const inv = matchingInvoices.find((m) => m.id === purchaseId);
    if (inv) {
      form.setValue("amount", inv.balance_due);
      form.setValue("reference_no", inv.invoice_no);
    }
  }

  async function onSubmit(values: SupplierPaymentInput) {
    setServerError(null);
    const res = await recordSupplierPaymentAction(values);
    if (!res.ok) {
      setServerError(res.error ?? "Failed to record payment.");
      return;
    }

    onClose();
    router.refresh();
  }

  const selectClassName =
    "h-8 w-full rounded-lg border border-input bg-background px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

  return (
    <form
      onSubmit={form.handleSubmit(onSubmit)}
      noValidate
      className="space-y-4"
    >
      {serverError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span>{serverError}</span>
        </div>
      )}

      <div className="space-y-3">
        <div className="space-y-1.5">
          <Label htmlFor="pay_supplier_id">Supplier *</Label>
          <select
            id="pay_supplier_id"
            className={selectClassName}
            value={selectedSupplierId}
            onChange={(e) => {
              form.setValue("supplier_id", e.target.value, {
                shouldValidate: true,
              });
              form.setValue("purchase_id", "");
            }}
          >
            <option value="">Select supplier…</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          {form.formState.errors.supplier_id && (
            <p className="text-xs text-destructive">
              {form.formState.errors.supplier_id.message}
            </p>
          )}
        </div>

        {matchingInvoices.length > 0 && (
          <div className="space-y-1.5">
            <Label htmlFor="pay_purchase_id">
              Apply Against Purchase Invoice (Optional)
            </Label>
            <select
              id="pay_purchase_id"
              className={selectClassName}
              value={selectedPurchaseId ?? ""}
              onChange={(e) => handleInvoiceChange(e.target.value)}
            >
              <option value="">On-account / General payment</option>
              {matchingInvoices.map((inv) => (
                <option key={inv.id} value={inv.id}>
                  {inv.invoice_no} (Due: {formatInr(inv.balance_due)})
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="payment_date">Date *</Label>
            <Input
              id="payment_date"
              type="date"
              {...form.register("payment_date")}
            />
            {form.formState.errors.payment_date && (
              <p className="text-xs text-destructive">
                {form.formState.errors.payment_date.message}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="pay_amount">Amount (₹) *</Label>
            <Input
              id="pay_amount"
              type="number"
              step="0.01"
              min={0.01}
              {...form.register("amount", { valueAsNumber: true })}
            />
            {form.formState.errors.amount && (
              <p className="text-xs text-destructive">
                {form.formState.errors.amount.message}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="pay_mode">Payment Mode</Label>
            <select
              id="pay_mode"
              className={selectClassName}
              {...form.register("payment_mode")}
            >
              {PAYMENT_MODES.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="pay_ref">UTR / Cheque / Ref No</Label>
            <Input
              id="pay_ref"
              placeholder="Optional ref no"
              {...form.register("reference_no")}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="pay_notes">Notes</Label>
          <Input
            id="pay_notes"
            placeholder="Optional remarks"
            {...form.register("notes")}
          />
        </div>
      </div>

      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          onClick={onClose}
          disabled={form.formState.isSubmitting}
        >
          Cancel
        </Button>
        <Button
          type="submit"
          disabled={form.formState.isSubmitting}
          className="gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700"
        >
          {form.formState.isSubmitting && (
            <Loader2 className="size-3.5 animate-spin" />
          )}
          Record Payment
        </Button>
      </DialogFooter>
    </form>
  );
}

export function SupplierPaymentDialog({
  open,
  onOpenChange,
  suppliers,
  openPurchases,
  todayIso,
  preset,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  suppliers: PurchaseSupplierOption[];
  openPurchases: OpenPurchaseOption[];
  todayIso: string;
  preset?: PaymentTarget | null;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-1.5">
            <IndianRupee className="size-4 text-emerald-600" />
            Record Supplier Payment
          </DialogTitle>
          <DialogDescription>
            Posts a debit entry to the supplier ledger and updates invoice
            payment status atomically.
          </DialogDescription>
        </DialogHeader>

        {open && (
          <SupplierPaymentForm
            key={`${preset?.supplierId ?? "default"}-${preset?.purchaseId ?? "none"}`}
            onClose={() => onOpenChange(false)}
            suppliers={suppliers}
            openPurchases={openPurchases}
            todayIso={todayIso}
            preset={preset}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
