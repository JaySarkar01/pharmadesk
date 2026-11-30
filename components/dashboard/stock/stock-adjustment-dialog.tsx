"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Loader2, SlidersHorizontal } from "lucide-react";
import { adjustBatchStockAction } from "@/app/dashboard/stock/actions";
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
import type { BatchStockRow } from "@/lib/dashboard/inventory-queries";
import {
  ADJUSTMENT_REASON_LABELS,
  ADJUSTMENT_REASON_TYPES,
} from "@/lib/validations/inventory";
import type { StockAdjustmentReasonType } from "@/types";

export interface AdjustBatchTarget {
  batch: BatchStockRow;
  presetDirection?: "increase" | "decrease";
  presetQty?: number;
  presetReasonType?: StockAdjustmentReasonType;
  presetReason?: string;
}

function StockAdjustmentForm({
  target,
  onClose,
}: {
  target: AdjustBatchTarget;
  onClose: () => void;
}) {
  const router = useRouter();
  const { batch } = target;

  const [direction, setDirection] = useState<"increase" | "decrease">(
    target.presetDirection ??
      (batch.expiry_bucket === "expired" ? "decrease" : "decrease")
  );
  const [qty, setQty] = useState<number>(
    target.presetQty ??
      (batch.expiry_bucket === "expired" ? batch.qty_available : 1)
  );
  const [reasonType, setReasonType] = useState<StockAdjustmentReasonType>(
    target.presetReasonType ??
      (batch.expiry_bucket === "expired" ? "expired_writeoff" : "damage")
  );
  const [reason, setReason] = useState<string>(
    target.presetReason ??
      (batch.expiry_bucket === "expired" ? "Expired batch write-off" : "")
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const delta = direction === "increase" ? Math.abs(qty) : -Math.abs(qty);
  const resultingQty = batch.qty_available + delta;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!Number.isInteger(qty) || qty <= 0) {
      setError("Quantity must be a positive whole number.");
      return;
    }
    if (resultingQty < 0) {
      setError(
        `Cannot deduct ${qty} units — only ${batch.qty_available} units available in batch.`
      );
      return;
    }
    if (reason.trim().length < 2) {
      setError("Please enter a reason for the stock adjustment.");
      return;
    }

    setSubmitting(true);
    const res = await adjustBatchStockAction({
      batch_id: batch.batch_id,
      qty_delta: delta,
      reason_type: reasonType,
      reason: reason.trim(),
    });
    setSubmitting(false);

    if (!res.ok) {
      setError(res.error ?? "Stock adjustment failed.");
      return;
    }

    onClose();
    router.refresh();
  }

  const selectClassName =
    "h-8 w-full rounded-lg border border-input bg-background px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="rounded-lg border bg-muted/30 p-3 text-xs space-y-1">
        <div className="flex justify-between">
          <span className="text-muted-foreground">Medicine</span>
          <span className="font-semibold text-foreground">
            {batch.product_name}
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-muted-foreground">Batch / Expiry</span>
          <span className="font-mono">
            {batch.batch_no} · {batch.expiry_date}
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-muted-foreground">Current Stock</span>
          <span className="font-semibold tabular-nums">
            {batch.qty_available} {batch.unit}
          </span>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="adj_dir">Adjustment Type</Label>
          <select
            id="adj_dir"
            className={selectClassName}
            value={direction}
            onChange={(e) => {
              const dir = e.target.value as "increase" | "decrease";
              setDirection(dir);
              if (dir === "increase" && reasonType === "damage") {
                setReasonType("count_surplus");
              }
            }}
          >
            <option value="decrease">Decrease (- Deduct)</option>
            <option value="increase">Increase (+ Add)</option>
          </select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="adj_qty">Quantity ({batch.unit})</Label>
          <Input
            id="adj_qty"
            type="number"
            min={1}
            value={qty}
            onChange={(e) =>
              setQty(Math.max(0, Math.floor(Number(e.target.value) || 0)))
            }
          />
        </div>

        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="adj_reason_type">Reason Category</Label>
          <select
            id="adj_reason_type"
            className={selectClassName}
            value={reasonType}
            onChange={(e) =>
              setReasonType(e.target.value as StockAdjustmentReasonType)
            }
          >
            {ADJUSTMENT_REASON_TYPES.map((rt) => (
              <option key={rt} value={rt}>
                {ADJUSTMENT_REASON_LABELS[rt]}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="adj_reason">Detailed Reason *</Label>
          <Input
            id="adj_reason"
            placeholder="e.g., 2 strips damaged in transit / Physical count variance"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </div>
      </div>

      <div className="flex items-center justify-between rounded-lg border border-dashed px-3 py-2 text-xs">
        <span className="text-muted-foreground">Stock After Adjustment</span>
        <span
          className={`font-bold tabular-nums ${resultingQty < 0 ? "text-destructive" : "text-emerald-700"}`}
        >
          {resultingQty} {batch.unit}
        </span>
      </div>

      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          onClick={onClose}
          disabled={submitting}
        >
          Cancel
        </Button>
        <Button
          type="submit"
          disabled={submitting || resultingQty < 0}
          className="gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700"
        >
          {submitting && <Loader2 className="size-3.5 animate-spin" />}
          Save Adjustment
        </Button>
      </DialogFooter>
    </form>
  );
}

export function StockAdjustmentDialog({
  target,
  onClose,
}: {
  target: AdjustBatchTarget | null;
  onClose: () => void;
}) {
  return (
    <Dialog open={Boolean(target)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-1.5">
            <SlidersHorizontal className="size-4 text-emerald-600" />
            Adjust Batch Stock
          </DialogTitle>
          <DialogDescription>
            Records an audited stock adjustment in base units inside one
            transaction.
          </DialogDescription>
        </DialogHeader>

        {target && (
          <StockAdjustmentForm
            key={`${target.batch.batch_id}-${target.presetReasonType ?? "std"}`}
            target={target}
            onClose={onClose}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
