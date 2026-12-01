"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  History,
  Loader2,
  Skull,
  Trash2,
} from "lucide-react";
import { writeOffExpiredBatchAction } from "@/app/dashboard/expiry/actions";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { BatchStockRow } from "@/lib/dashboard/inventory-queries";
import { formatInr } from "@/lib/dashboard/ledger-utils";
import { cn } from "@/lib/utils";
import type { UserRole } from "@/types";

export function DeadStockPanel({
  expiredBatches,
  deadStockCost,
  deadStockMrp,
  role,
}: {
  expiredBatches: BatchStockRow[];
  deadStockCost: number;
  deadStockMrp: number;
  role: UserRole;
}) {
  const router = useRouter();
  const canWriteOff = role === "owner" || role === "pharmacist";
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [busyBatchId, setBusyBatchId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  if (expiredBatches.length === 0) {
    return null;
  }

  async function handleWriteOff(batch: BatchStockRow) {
    setFeedback(null);
    setBusyBatchId(batch.batch_id);
    const reasonText =
      (reasons[batch.batch_id] ?? "").trim() ||
      `Expired batch write-off (${batch.batch_no})`;

    const res = await writeOffExpiredBatchAction(batch.batch_id, reasonText);
    setBusyBatchId(null);

    if (!res.ok) {
      setFeedback({
        type: "error",
        text: res.error ?? "Failed to write off expired batch.",
      });
      return;
    }

    setFeedback({
      type: "success",
      text: `${batch.product_name} (${batch.batch_no}) written off and logged to adjustment audit log.`,
    });
    router.refresh();
  }

  return (
    <Card className="border-red-200/80 shadow-sm">
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 pb-3">
        <div className="space-y-1">
          <CardTitle className="flex items-center gap-2 text-base text-red-900">
            <Skull className="size-4 text-red-600" />
            Dead / Expired Stock — Write-Off Queue
          </CardTitle>
          <CardDescription>
            {expiredBatches.length} expired batch
            {expiredBatches.length === 1 ? "" : "es"} blocked from billing ·
            Cost at risk{" "}
            <strong className="text-red-700">{formatInr(deadStockCost)}</strong>{" "}
            (MRP {formatInr(deadStockMrp)})
          </CardDescription>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/dashboard/expiry?tab=returns"
            className={cn(
              buttonVariants({ variant: "outline", size: "sm" }),
              "text-xs"
            )}
          >
            Return to Supplier
          </Link>
          <Link
            href="/dashboard/stock?tab=adjustments"
            className={cn(
              buttonVariants({ variant: "ghost", size: "sm" }),
              "gap-1.5 text-xs"
            )}
          >
            <History className="size-3.5" />
            Audit Log
          </Link>
        </div>
      </CardHeader>

      <CardContent className="space-y-3">
        {feedback && (
          <div
            role={feedback.type === "error" ? "alert" : "status"}
            className={cn(
              "flex items-start gap-2 rounded-lg border px-3 py-2 text-xs",
              feedback.type === "error"
                ? "border-destructive/40 bg-destructive/10 text-destructive"
                : "border-emerald-300 bg-emerald-50 text-emerald-900"
            )}
          >
            {feedback.type === "error" ? (
              <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
            ) : (
              <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-emerald-600" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        <div className="rounded-lg border bg-background">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Medicine</TableHead>
                <TableHead>Batch</TableHead>
                <TableHead>Expired</TableHead>
                <TableHead className="text-right">Qty</TableHead>
                <TableHead className="text-right">Dead Value (Cost)</TableHead>
                {canWriteOff && <TableHead>Write-Off Reason &amp; Action</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {expiredBatches.slice(0, 10).map((b) => {
                const isBusy = busyBatchId === b.batch_id;
                return (
                  <TableRow key={b.batch_id}>
                    <TableCell>
                      <div className="font-medium text-foreground">
                        {b.product_name}
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        {b.product_company || "—"}
                      </div>
                    </TableCell>
                    <TableCell className="font-mono text-xs font-semibold">
                      {b.batch_no}
                    </TableCell>
                    <TableCell>
                      <Badge variant="destructive" className="text-[11px]">
                        {b.expiry_date.slice(0, 7)} ({Math.abs(b.days_to_expiry)}d ago)
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right text-xs font-semibold tabular-nums">
                      {b.qty_available} {b.unit}
                    </TableCell>
                    <TableCell className="text-right text-xs font-semibold text-red-700 tabular-nums">
                      {formatInr(b.value_cost)}
                    </TableCell>
                    {canWriteOff && (
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Input
                            value={
                              reasons[b.batch_id] ?? "Expired batch write-off"
                            }
                            onChange={(e) =>
                              setReasons((prev) => ({
                                ...prev,
                                [b.batch_id]: e.target.value,
                              }))
                            }
                            placeholder="Write-off reason"
                            className="h-7 min-w-44 text-xs"
                            aria-label={`Write-off reason for ${b.batch_no}`}
                          />
                          <Button
                            type="button"
                            size="xs"
                            variant="destructive"
                            disabled={isBusy}
                            onClick={() => void handleWriteOff(b)}
                            className="h-7 shrink-0 gap-1"
                          >
                            {isBusy ? (
                              <Loader2 className="size-3 animate-spin" />
                            ) : (
                              <Trash2 className="size-3" />
                            )}
                            Write Off
                          </Button>
                        </div>
                      </TableCell>
                    )}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}
