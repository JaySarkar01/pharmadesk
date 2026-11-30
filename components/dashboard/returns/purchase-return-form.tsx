"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, Loader2, RotateCcw } from "lucide-react";
import { createPurchaseReturnAction } from "@/app/dashboard/returns/actions";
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
  ReturnablePurchaseLine,
  ReturnablePurchaseOption,
} from "@/lib/dashboard/return-queries";
import { cn } from "@/lib/utils";
import { round2 } from "@/lib/validations/purchase";
import { PURCHASE_RETURN_MODES } from "@/lib/validations/returns";
import type { PurchaseReturnSettlementMode } from "@/types";

export function PurchaseReturnForm({
  purchases,
  selectedPurchase,
  lines,
  todayIso,
}: {
  purchases: ReturnablePurchaseOption[];
  selectedPurchase: ReturnablePurchaseOption | null;
  lines: ReturnablePurchaseLine[];
  todayIso: string;
}) {
  const router = useRouter();
  const [qtys, setQtys] = useState<Record<string, number>>(() => {
    const map: Record<string, number> = {};
    for (const l of lines) map[l.purchase_item_id] = 0;
    return map;
  });
  const [returnDate, setReturnDate] = useState(todayIso);
  const [settlementMode, setSettlementMode] =
    useState<PurchaseReturnSettlementMode>("Ledger Debit");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const estimatedTotal = round2(
    lines.reduce((acc, l) => {
      const q = qtys[l.purchase_item_id] ?? 0;
      if (q <= 0 || l.purchased_units <= 0) return acc;
      return acc + round2((l.line_total * q) / l.purchased_units);
    }, 0)
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!selectedPurchase) return;

    const items = lines
      .map((l) => ({
        purchase_item_id: l.purchase_item_id,
        qty_base_units: Math.max(0, Math.floor(qtys[l.purchase_item_id] ?? 0)),
      }))
      .filter((i) => i.qty_base_units > 0);

    if (items.length === 0) {
      setError("Enter a return quantity for at least one purchased line.");
      return;
    }

    setSubmitting(true);
    const res = await createPurchaseReturnAction({
      purchase_id: selectedPurchase.id,
      return_date: returnDate,
      settlement_mode: settlementMode,
      reason,
      items,
    });
    setSubmitting(false);

    if (!res.ok) {
      setError(res.error ?? "Failed to record purchase return.");
      return;
    }

    router.push("/dashboard/returns?tab=purchases");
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

      <div className="grid gap-4 rounded-lg border bg-background p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-1.5 lg:col-span-2">
          <Label htmlFor="pr_inv">Select Purchase Invoice *</Label>
          <select
            id="pr_inv"
            className={selectClassName}
            value={selectedPurchase?.id ?? ""}
            onChange={(e) => {
              const id = e.target.value;
              router.push(
                id
                  ? `/dashboard/returns/purchases/new?purchaseId=${id}`
                  : "/dashboard/returns/purchases/new"
              );
            }}
          >
            <option value="">Choose purchase invoice…</option>
            {purchases.map((p) => (
              <option key={p.id} value={p.id}>
                {p.invoice_no} · {p.supplier_name} ({formatInr(p.total_amount)})
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="pr_date">Return Date</Label>
          <Input
            id="pr_date"
            type="date"
            value={returnDate}
            onChange={(e) => setReturnDate(e.target.value)}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="pr_mode">Settlement Mode</Label>
          <select
            id="pr_mode"
            className={selectClassName}
            value={settlementMode}
            onChange={(e) =>
              setSettlementMode(e.target.value as PurchaseReturnSettlementMode)
            }
          >
            {PURCHASE_RETURN_MODES.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5 sm:col-span-2 lg:col-span-4">
          <Label htmlFor="pr_reason">Reason</Label>
          <Input
            id="pr_reason"
            placeholder="e.g., Near-expiry return / damaged stock returned to distributor"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </div>
      </div>

      {selectedPurchase && (
        <>
          <div className="rounded-lg border bg-background">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Medicine</TableHead>
                  <TableHead>Batch / Exp</TableHead>
                  <TableHead className="text-right">Purchased</TableHead>
                  <TableHead className="text-right">Batch Stock</TableHead>
                  <TableHead className="text-right">Max Returnable</TableHead>
                  <TableHead className="w-32 text-right">Return Qty</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {lines.map((l) => (
                  <TableRow key={l.purchase_item_id}>
                    <TableCell className="font-medium text-xs">
                      {l.product_name}
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {l.batch_no} · {l.expiry_date.slice(0, 7)}
                    </TableCell>
                    <TableCell className="text-right text-xs tabular-nums">
                      {l.purchased_units} {l.product_unit}
                    </TableCell>
                    <TableCell className="text-right text-xs tabular-nums">
                      {l.batch_available} {l.product_unit}
                    </TableCell>
                    <TableCell className="text-right text-xs font-semibold tabular-nums text-emerald-700">
                      {l.max_returnable_units} {l.product_unit}
                    </TableCell>
                    <TableCell className="text-right">
                      <Input
                        type="number"
                        min={0}
                        max={l.max_returnable_units}
                        disabled={l.max_returnable_units === 0}
                        value={qtys[l.purchase_item_id] ?? 0}
                        onChange={(e) => {
                          const val = Math.min(
                            l.max_returnable_units,
                            Math.max(0, Math.floor(Number(e.target.value) || 0))
                          );
                          setQtys((prev) => ({
                            ...prev,
                            [l.purchase_item_id]: val,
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
                Estimated Debit Note Value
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
                Save Purchase Return & Deduct Stock
              </Button>
              <Link
                href="/dashboard/returns?tab=purchases"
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
