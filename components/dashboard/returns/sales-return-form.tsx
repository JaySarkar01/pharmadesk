"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, Loader2, RotateCcw } from "lucide-react";
import { createSalesReturnAction } from "@/app/dashboard/returns/actions";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
  ReturnableSaleLine,
  ReturnableSaleOption,
} from "@/lib/dashboard/return-queries";
import { cn } from "@/lib/utils";
import { round2 } from "@/lib/validations/purchase";
import { SALES_REFUND_MODES } from "@/lib/validations/returns";
import type { SalesReturnRefundMode } from "@/types";

export function SalesReturnForm({
  sales,
  selectedSale,
  lines,
}: {
  sales: ReturnableSaleOption[];
  selectedSale: ReturnableSaleOption | null;
  lines: ReturnableSaleLine[];
}) {
  const router = useRouter();
  const [qtys, setQtys] = useState<Record<string, number>>(() => {
    const map: Record<string, number> = {};
    for (const l of lines) map[l.sale_item_id] = 0;
    return map;
  });
  const [refundMode, setRefundMode] = useState<SalesReturnRefundMode>(
    selectedSale?.customer_id ? "Ledger Credit" : "Cash"
  );
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const estimatedTotal = round2(
    lines.reduce((acc, l) => {
      const q = qtys[l.sale_item_id] ?? 0;
      if (q <= 0 || l.sold_units <= 0) return acc;
      return acc + round2((l.line_total * q) / l.sold_units);
    }, 0)
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!selectedSale) return;

    const items = lines
      .map((l) => ({
        sale_item_id: l.sale_item_id,
        qty_base_units: Math.max(0, Math.floor(qtys[l.sale_item_id] ?? 0)),
      }))
      .filter((i) => i.qty_base_units > 0);

    if (items.length === 0) {
      setError("Enter a return quantity for at least one medicine.");
      return;
    }

    setSubmitting(true);
    const res = await createSalesReturnAction({
      sale_id: selectedSale.id,
      refund_mode: refundMode,
      reason,
      items,
    });
    setSubmitting(false);

    if (!res.ok) {
      setError(res.error ?? "Failed to record sales return.");
      return;
    }

    router.push("/dashboard/returns?tab=sales");
    router.refresh();
  }

  const selectClassName =
    "h-8 w-full rounded-lg border border-input bg-background px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid gap-4 rounded-lg border bg-background p-4 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor="sr_bill">Select Completed Bill *</Label>
          <select
            id="sr_bill"
            className={selectClassName}
            value={selectedSale?.id ?? ""}
            onChange={(e) => {
              const id = e.target.value;
              router.push(
                id
                  ? `/dashboard/returns/sales/new?saleId=${id}`
                  : "/dashboard/returns/sales/new"
              );
            }}
          >
            <option value="">Choose bill…</option>
            {sales.map((s) => (
              <option key={s.id} value={s.id}>
                {s.bill_no} · {s.customer_name ?? "Walk-in"} (
                {formatInr(s.total_amount)})
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="sr_mode">Refund Mode</Label>
          <select
            id="sr_mode"
            className={selectClassName}
            value={refundMode}
            onChange={(e) =>
              setRefundMode(e.target.value as SalesReturnRefundMode)
            }
          >
            {SALES_REFUND_MODES.map((m) => (
              <option
                key={m}
                value={m}
                disabled={m === "Ledger Credit" && !selectedSale?.customer_id}
              >
                {m}
                {m === "Ledger Credit" && !selectedSale?.customer_id
                  ? " (requires customer)"
                  : ""}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="sr_reason">Reason</Label>
          <Input
            id="sr_reason"
            placeholder="e.g., Patient returned unused strip"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </div>
      </div>

      {selectedSale && (
        <>
          <div className="rounded-lg border bg-background">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Medicine</TableHead>
                  <TableHead>Batch / Exp</TableHead>
                  <TableHead className="text-right">Sold</TableHead>
                  <TableHead className="text-right">Returned</TableHead>
                  <TableHead className="text-right">Returnable</TableHead>
                  <TableHead className="w-32 text-right">Return Qty</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {lines.map((l) => (
                  <TableRow key={l.sale_item_id}>
                    <TableCell className="font-medium text-xs">
                      {l.product_name}
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {l.batch_no} · {l.expiry_date.slice(0, 7)}
                    </TableCell>
                    <TableCell className="text-right text-xs tabular-nums">
                      {l.sold_units} {l.product_unit}
                    </TableCell>
                    <TableCell className="text-right text-xs tabular-nums text-muted-foreground">
                      {l.already_returned}
                    </TableCell>
                    <TableCell className="text-right text-xs font-semibold tabular-nums text-emerald-700">
                      {l.returnable_units} {l.product_unit}
                    </TableCell>
                    <TableCell className="text-right">
                      <Input
                        type="number"
                        min={0}
                        max={l.returnable_units}
                        disabled={l.returnable_units === 0}
                        value={qtys[l.sale_item_id] ?? 0}
                        onChange={(e) => {
                          const val = Math.min(
                            l.returnable_units,
                            Math.max(0, Math.floor(Number(e.target.value) || 0))
                          );
                          setQtys((prev) => ({
                            ...prev,
                            [l.sale_item_id]: val,
                          }));
                        }}
                        className="ml-auto h-8 w-24 text-right text-xs tabular-nums"
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border bg-background p-4">
            <div>
              <p className="text-xs text-muted-foreground">
                Estimated Refund / Credit Note
              </p>
              <p className="text-xl font-bold tabular-nums text-emerald-700">
                {formatInr(estimatedTotal)}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="submit"
                disabled={submitting || estimatedTotal <= 0}
                className="gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700"
              >
                {submitting ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <RotateCcw className="size-4" />
                )}
                Save Sales Return & Restore Stock
              </Button>
              <Link
                href="/dashboard/returns?tab=sales"
                className={cn(buttonVariants({ variant: "outline" }))}
              >
                Cancel
              </Link>
            </div>
          </div>
        </>
      )}
    </form>
  );
}
