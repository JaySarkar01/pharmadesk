"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, Loader2, Plus, Save, Trash2 } from "lucide-react";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import { createPurchaseAction } from "@/app/dashboard/purchases/actions";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatInr } from "@/lib/dashboard/ledger-utils";
import type {
  PurchaseProductOption,
  PurchaseSupplierOption,
} from "@/lib/dashboard/purchase-queries";
import { cn } from "@/lib/utils";
import { PAYMENT_MODES } from "@/lib/validations/party";
import { GST_RATES } from "@/lib/validations/product";
import {
  calculateLineAmounts,
  calculatePurchaseTotals,
  type PurchaseInput,
  purchaseSchema,
} from "@/lib/validations/purchase";

export function PurchaseForm({
  suppliers,
  products,
  todayIso,
  defaultExpiryIso,
}: {
  suppliers: PurchaseSupplierOption[];
  products: PurchaseProductOption[];
  todayIso: string;
  defaultExpiryIso: string;
}) {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);

  const productMap = new Map(products.map((p) => [p.id, p]));

  const emptyLine = () => ({
    product_id: "",
    batch_no: "",
    expiry_date: defaultExpiryIso,
    mrp: 0,
    purchase_rate: 0,
    qty: 1,
    free_qty: 0,
    discount_percent: 0,
    gst_percent: 12,
  });

  const {
    register,
    control,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<PurchaseInput>({
    resolver: zodResolver(purchaseSchema),
    defaultValues: {
      supplier_id: suppliers[0]?.id ?? "",
      invoice_no: "",
      invoice_date: todayIso,
      notes: "",
      paid_amount: 0,
      payment_mode: "Cash",
      items: [emptyLine()],
    },
  });

  const { fields, append, remove } = useFieldArray({
    control,
    name: "items",
  });

  const watchedItems = useWatch({ control, name: "items" }) ?? [];
  const watchedPaid = useWatch({ control, name: "paid_amount" }) ?? 0;

  const totals = calculatePurchaseTotals(watchedItems);
  const balanceDue = Math.max(
    0,
    Math.round((totals.totalAmount - (Number(watchedPaid) || 0)) * 100) / 100
  );

  function handleProductSelect(index: number, productId: string) {
    setValue(`items.${index}.product_id`, productId, {
      shouldValidate: true,
    });
    const prod = productMap.get(productId);
    if (prod) {
      setValue(`items.${index}.gst_percent`, prod.gst_percent, {
        shouldValidate: true,
      });
    }
  }

  async function onSubmit(values: PurchaseInput) {
    setServerError(null);
    const res = await createPurchaseAction(values);

    if (!res.ok) {
      setServerError(res.error ?? "Unable to save purchase invoice.");
      return;
    }

    router.push(
      res.purchaseId
        ? `/dashboard/purchases/${res.purchaseId}`
        : "/dashboard/purchases"
    );
    router.refresh();
  }

  const selectClassName =
    "h-8 w-full rounded-lg border border-input bg-background px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

  if (suppliers.length === 0 || products.length === 0) {
    return (
      <div className="rounded-lg border border-dashed p-6 text-sm text-muted-foreground space-y-3">
        <p>
          Before recording a purchase, make sure you have at least one active{" "}
          <strong>Supplier</strong> and one active <strong>Product</strong>.
        </p>
        <div className="flex flex-wrap gap-2">
          {suppliers.length === 0 && (
            <Link
              href="/dashboard/suppliers/new"
              className={cn(
                buttonVariants({ variant: "default", size: "sm" }),
                "bg-emerald-600 text-white hover:bg-emerald-700"
              )}
            >
              Add Supplier
            </Link>
          )}
          {products.length === 0 && (
            <Link
              href="/dashboard/products/new"
              className={cn(
                buttonVariants({ variant: "default", size: "sm" }),
                "bg-emerald-600 text-white hover:bg-emerald-700"
              )}
            >
              Add Medicine
            </Link>
          )}
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-6">
      {serverError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span>{serverError}</span>
        </div>
      )}

      {/* Invoice Header */}
      <div className="grid gap-4 rounded-lg border bg-background p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="supplier_id">
            Supplier <span className="text-destructive">*</span>
          </Label>
          <select
            id="supplier_id"
            className={selectClassName}
            {...register("supplier_id")}
          >
            <option value="">Select supplier…</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
                {s.gstin ? ` (${s.gstin})` : ""}
              </option>
            ))}
          </select>
          {errors.supplier_id && (
            <p className="text-xs text-destructive">
              {errors.supplier_id.message}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="invoice_no">
            Supplier Invoice No <span className="text-destructive">*</span>
          </Label>
          <Input
            id="invoice_no"
            placeholder="e.g., INV-2026-0412"
            {...register("invoice_no")}
          />
          {errors.invoice_no && (
            <p className="text-xs text-destructive">
              {errors.invoice_no.message}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="invoice_date">
            Invoice Date <span className="text-destructive">*</span>
          </Label>
          <Input
            id="invoice_date"
            type="date"
            {...register("invoice_date")}
          />
          {errors.invoice_date && (
            <p className="text-xs text-destructive">
              {errors.invoice_date.message}
            </p>
          )}
        </div>

        <div className="space-y-1.5 sm:col-span-2 lg:col-span-4">
          <Label htmlFor="notes">Notes (Optional)</Label>
          <Input
            id="notes"
            placeholder="e.g., Received via courier, checked cold-chain items"
            {...register("notes")}
          />
        </div>
      </div>

      {/* Line Items */}
      <div className="space-y-3 rounded-lg border bg-background p-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Invoice Line Items
            </h2>
            <p className="text-xs text-muted-foreground">
              Enter pack quantities; stock is automatically converted and added
              to batches in base units (tablets/units).
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="gap-1.5"
            onClick={() => append(emptyLine())}
          >
            <Plus className="size-3.5" />
            Add Row
          </Button>
        </div>

        {errors.items?.root && (
          <p className="text-xs text-destructive">
            {errors.items.root.message}
          </p>
        )}

        <div className="space-y-3">
          {fields.map((field, index) => {
            const line = watchedItems[index] ?? emptyLine();
            const prod = productMap.get(line.product_id);
            const calc = calculateLineAmounts(line);
            const totalUnits =
              ((Number(line.qty) || 0) + (Number(line.free_qty) || 0)) *
              (prod?.pack_size ?? 1);
            const lineErrors = errors.items?.[index];

            return (
              <div
                key={field.id}
                className="space-y-3 rounded-lg border border-border/80 bg-muted/20 p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-muted-foreground">
                    Item #{index + 1}
                    {prod && (
                      <span className="ml-2 font-normal text-emerald-700">
                        Pack: {prod.pack_size} {prod.unit} → Adding{" "}
                        {totalUnits} units
                      </span>
                    )}
                  </span>
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-semibold tabular-nums">
                      Line Total: {formatInr(calc.total)}
                    </span>
                    {fields.length > 1 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        className="text-destructive hover:text-destructive"
                        onClick={() => remove(index)}
                        title="Remove line item"
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    )}
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
                  <div className="space-y-1 lg:col-span-2">
                    <Label className="text-xs">Medicine *</Label>
                    <select
                      className={selectClassName}
                      value={line.product_id}
                      onChange={(e) =>
                        handleProductSelect(index, e.target.value)
                      }
                    >
                      <option value="">Select medicine…</option>
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.pack_size} {p.unit})
                        </option>
                      ))}
                    </select>
                    {lineErrors?.product_id && (
                      <p className="text-[11px] text-destructive">
                        {lineErrors.product_id.message}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1">
                    <Label className="text-xs">Batch No *</Label>
                    <Input
                      placeholder="e.g., B2409"
                      className="uppercase"
                      {...register(`items.${index}.batch_no`)}
                    />
                    {lineErrors?.batch_no && (
                      <p className="text-[11px] text-destructive">
                        {lineErrors.batch_no.message}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1">
                    <Label className="text-xs">Expiry Date *</Label>
                    <Input
                      type="date"
                      {...register(`items.${index}.expiry_date`)}
                    />
                    {lineErrors?.expiry_date && (
                      <p className="text-[11px] text-destructive">
                        {lineErrors.expiry_date.message}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1">
                    <Label className="text-xs">MRP (₹/pack) *</Label>
                    <Input
                      type="number"
                      step="0.01"
                      min={0}
                      {...register(`items.${index}.mrp`, {
                        valueAsNumber: true,
                      })}
                    />
                    {lineErrors?.mrp && (
                      <p className="text-[11px] text-destructive">
                        {lineErrors.mrp.message}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1">
                    <Label className="text-xs">Pur. Rate (₹/pack) *</Label>
                    <Input
                      type="number"
                      step="0.01"
                      min={0}
                      {...register(`items.${index}.purchase_rate`, {
                        valueAsNumber: true,
                      })}
                    />
                    {lineErrors?.purchase_rate && (
                      <p className="text-[11px] text-destructive">
                        {lineErrors.purchase_rate.message}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1">
                    <Label className="text-xs">Qty (packs) *</Label>
                    <Input
                      type="number"
                      min={0}
                      {...register(`items.${index}.qty`, {
                        valueAsNumber: true,
                      })}
                    />
                    {lineErrors?.qty && (
                      <p className="text-[11px] text-destructive">
                        {lineErrors.qty.message}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1">
                    <Label className="text-xs">Free Qty (packs)</Label>
                    <Input
                      type="number"
                      min={0}
                      {...register(`items.${index}.free_qty`, {
                        valueAsNumber: true,
                      })}
                    />
                    {lineErrors?.free_qty && (
                      <p className="text-[11px] text-destructive">
                        {lineErrors.free_qty.message}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1">
                    <Label className="text-xs">Discount %</Label>
                    <Input
                      type="number"
                      step="0.01"
                      min={0}
                      max={100}
                      {...register(`items.${index}.discount_percent`, {
                        valueAsNumber: true,
                      })}
                    />
                    {lineErrors?.discount_percent && (
                      <p className="text-[11px] text-destructive">
                        {lineErrors.discount_percent.message}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1">
                    <Label className="text-xs">GST %</Label>
                    <select
                      className={selectClassName}
                      {...register(`items.${index}.gst_percent`, {
                        valueAsNumber: true,
                      })}
                    >
                      {GST_RATES.map((rate) => (
                        <option key={rate} value={rate}>
                          {rate}%
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-col justify-end text-xs text-muted-foreground lg:col-span-2">
                    <div className="rounded-md bg-background px-2.5 py-1.5 border">
                      Taxable: {formatInr(calc.taxable)} + GST:{" "}
                      {formatInr(calc.gst)}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Totals + Optional Payment */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3 rounded-lg border bg-background p-4">
          <h3 className="text-sm font-semibold">
            Immediate Payment (Optional)
          </h3>
          <p className="text-xs text-muted-foreground">
            Leave ₹0 for credit purchase, or enter amount paid at delivery.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="paid_amount">Paid Amount (₹)</Label>
              <Input
                id="paid_amount"
                type="number"
                step="0.01"
                min={0}
                {...register("paid_amount", { valueAsNumber: true })}
              />
              {errors.paid_amount && (
                <p className="text-xs text-destructive">
                  {errors.paid_amount.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="payment_mode">Payment Mode</Label>
              <select
                id="payment_mode"
                className={selectClassName}
                {...register("payment_mode")}
              >
                {PAYMENT_MODES.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="space-y-2 rounded-lg border bg-background p-4 text-sm">
          <div className="flex justify-between text-muted-foreground">
            <span>Subtotal</span>
            <span className="tabular-nums">{formatInr(totals.subtotal)}</span>
          </div>
          <div className="flex justify-between text-muted-foreground">
            <span>Discount</span>
            <span className="tabular-nums">
              -{formatInr(totals.discountAmount)}
            </span>
          </div>
          <div className="flex justify-between text-muted-foreground">
            <span>Taxable Amount</span>
            <span className="tabular-nums">
              {formatInr(totals.taxableAmount)}
            </span>
          </div>
          <div className="flex justify-between text-muted-foreground">
            <span>GST</span>
            <span className="tabular-nums">{formatInr(totals.gstAmount)}</span>
          </div>
          <div className="flex justify-between border-t pt-2 text-base font-bold">
            <span>Grand Total</span>
            <span className="tabular-nums">
              {formatInr(totals.totalAmount)}
            </span>
          </div>
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>Balance Due to Supplier</span>
            <span className="font-semibold text-amber-700 tabular-nums">
              {formatInr(balanceDue)}
            </span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <Button
          type="submit"
          disabled={isSubmitting}
          className="gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700"
        >
          {isSubmitting ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Save className="size-4" />
          )}
          Save Purchase & Update Stock
        </Button>
        <Link
          href="/dashboard/purchases"
          className={cn(buttonVariants({ variant: "outline" }))}
        >
          Cancel
        </Link>
      </div>
    </form>
  );
}
