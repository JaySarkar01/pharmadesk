"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Bell,
  CheckCheck,
  CheckCircle2,
  Download,
  FileText,
  Loader2,
  Play,
  Printer,
  Send,
  Skull,
  Trash2,
  Truck,
} from "lucide-react";
import {
  confirmExpiryReturnAction,
  createExpiryReturnAction,
  markAllExpiryAlertsReadAction,
  markExpiryAlertReadAction,
  runExpiryAlertsNowAction,
  updateExpiryReturnStatusAction,
  writeOffExpiredBatchAction,
} from "@/app/dashboard/expiry/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type {
  ExpiryAlertRow,
  ExpiryReturnWithDetails,
  SupplierExpiryGroup,
} from "@/lib/dashboard/expiry-queries";
import { formatInr } from "@/lib/dashboard/ledger-utils";
import { exportToPdf } from "@/lib/export/export-utils";
import { cn, todayIstIso } from "@/lib/utils";
import type {
  ExpiryAlertTier,
  ExpiryReturnStatus,
  UserRole,
} from "@/types";

export type ExpiryCenterTab = "alerts" | "returns";
type AlertFilter = "all" | ExpiryAlertTier;

const TIER_META: Record<ExpiryAlertTier, { label: string; cls: string }> = {
  expired: { label: "Expired", cls: "bg-red-100 text-red-800" },
  "30d": { label: "≤ 30 days", cls: "bg-orange-100 text-orange-800" },
  "60d": { label: "≤ 60 days", cls: "bg-amber-100 text-amber-800" },
  "90d": { label: "≤ 90 days", cls: "bg-blue-100 text-blue-800" },
};

const RETURN_STATUS_META: Record<
  ExpiryReturnStatus,
  { label: string; cls: string }
> = {
  draft: { label: "Draft", cls: "bg-muted text-muted-foreground" },
  sent: { label: "Sent for Return", cls: "bg-amber-100 text-amber-800" },
  credited: { label: "Credited (PR Posted)", cls: "bg-emerald-100 text-emerald-800" },
  cancelled: { label: "Cancelled", cls: "bg-red-100 text-red-800" },
};

function r2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function downloadReturnNotePdf(
  storeName: string,
  noteNo: string,
  sentDate: string,
  supplierName: string,
  supplierMobile: string,
  supplierGstin: string,
  notes: string,
  items: Array<{
    product_name: string;
    batch_no: string;
    expiry_date: string;
    invoice_no: string;
    qty_base_units: number;
    unit: string;
    pack_size: number;
    purchase_rate: number;
    value_at_risk: number;
  }>,
  totalRisk: number
) {
  exportToPdf({
    filename: `expiry-return-${noteNo}.pdf`,
    title: `Supplier Expiry Return Note — ${noteNo}`,
    subtitle: `Supplier: ${supplierName}${supplierMobile ? ` (${supplierMobile})` : ""}${supplierGstin ? ` · GSTIN ${supplierGstin}` : ""} · Date: ${sentDate}${notes ? ` · ${notes}` : ""}`,
    storeName,
    columns: [
      { header: "Medicine", key: "medicine" },
      { header: "Batch No", key: "batch_no" },
      { header: "Expiry", key: "expiry_date" },
      { header: "Inv No", key: "invoice_no" },
      { header: "Qty (Units)", key: "qty", align: "right" },
      { header: "Pur. Rate/Pack", key: "rate", align: "right" },
      { header: "Value at Risk", key: "value", align: "right" },
    ],
    rows: items.map((it) => ({
      medicine: `${it.product_name} (${it.pack_size} ${it.unit})`,
      batch_no: it.batch_no,
      expiry_date: it.expiry_date,
      invoice_no: it.invoice_no,
      qty: `${it.qty_base_units} ${it.unit}`,
      rate: `Rs ${it.purchase_rate.toFixed(2)}`,
      value: `Rs ${it.value_at_risk.toFixed(2)}`,
    })),
    summaryRows: [
      {
        medicine: "TOTAL",
        batch_no: "",
        expiry_date: "",
        invoice_no: "",
        qty: `${items.reduce((s, i) => s + i.qty_base_units, 0)} u`,
        rate: "",
        value: `Rs ${totalRisk.toFixed(2)}`,
      },
    ],
    orientation: "landscape",
  });
}

export function ExpiryCenterView({
  initialTab,
  alerts,
  supplierGroups,
  expiryReturns,
  storeName,
  role,
}: {
  initialTab: ExpiryCenterTab;
  alerts: ExpiryAlertRow[];
  supplierGroups: SupplierExpiryGroup[];
  expiryReturns: ExpiryReturnWithDetails[];
  storeName: string;
  role: UserRole;
}) {
  const router = useRouter();
  const canManage = role === "owner" || role === "pharmacist";

  const [tab, setTab] = useState<ExpiryCenterTab>(initialTab);
  const [alertFilter, setAlertFilter] = useState<AlertFilter>("all");
  const [runningJob, setRunningJob] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Batch selection & custom qtys grouped by supplier_id
  const [selectedBySupplier, setSelectedBySupplier] = useState<
    Record<string, Record<string, boolean>>
  >({});
  const [qtyByBatch, setQtyByBatch] = useState<Record<string, number>>({});
  const [notesBySupplier, setNotesBySupplier] = useState<Record<string, string>>(
    {}
  );

  // Confirm Credit modal state
  const [confirmTarget, setConfirmTarget] =
    useState<ExpiryReturnWithDetails | null>(null);
  const [settlementMode, setSettlementMode] = useState<
    "Ledger Debit" | "Cash" | "UPI" | "Bank Transfer"
  >("Ledger Debit");
  const [confirmDate, setConfirmDate] = useState<string>(() => todayIstIso());
  const [confirmReason, setConfirmReason] = useState("");
  const [confirming, setConfirming] = useState(false);

  // Printable return note modal
  const [printNote, setPrintNote] = useState<ExpiryReturnWithDetails | null>(
    null
  );

  const filteredAlerts = useMemo(() => {
    if (alertFilter === "all") return alerts;
    return alerts.filter((a) => a.alert_tier === alertFilter);
  }, [alerts, alertFilter]);

  const unreadCount = useMemo(
    () => alerts.filter((a) => !a.is_read).length,
    [alerts]
  );

  const tierCounts = useMemo(() => {
    const counts = { expired: 0, "30d": 0, "60d": 0, "90d": 0 };
    for (const a of alerts) {
      counts[a.alert_tier] += 1;
    }
    return counts;
  }, [alerts]);

  async function handleRunNow() {
    setFeedback(null);
    setRunningJob(true);
    const res = await runExpiryAlertsNowAction();
    setRunningJob(false);
    setFeedback({
      type: res.ok ? "success" : "error",
      text: res.ok
        ? (res.message ?? "Expiry check complete.")
        : (res.error ?? "Failed to run expiry alert check."),
    });
    router.refresh();
  }

  async function handleMarkAllRead() {
    setFeedback(null);
    setMarkingAll(true);
    const res = await markAllExpiryAlertsReadAction();
    setMarkingAll(false);
    if (!res.ok) {
      setFeedback({
        type: "error",
        text: res.error ?? "Failed marking alerts read.",
      });
    } else {
      setFeedback({ type: "success", text: res.message ?? "All read." });
    }
    router.refresh();
  }

  async function handleMarkRead(alertId: string) {
    setBusyId(alertId);
    await markExpiryAlertReadAction(alertId);
    setBusyId(null);
    router.refresh();
  }

  async function handleWriteOffFromAlert(alert: ExpiryAlertRow) {
    setFeedback(null);
    setBusyId(alert.id);
    const res = await writeOffExpiredBatchAction(
      alert.batch_id,
      `Expired stock write-off from alert (${alert.batch_no})`
    );
    setBusyId(null);
    setFeedback({
      type: res.ok ? "success" : "error",
      text: res.ok
        ? `${alert.product_name} (${alert.batch_no}) written off and logged.`
        : (res.error ?? "Write-off failed."),
    });
    router.refresh();
  }

  function toggleBatch(supplierId: string, batchId: string) {
    setSelectedBySupplier((prev) => {
      const supSel = prev[supplierId] ?? {};
      return {
        ...prev,
        [supplierId]: {
          ...supSel,
          [batchId]: !supSel[batchId],
        },
      };
    });
  }

  function toggleAllForSupplier(group: SupplierExpiryGroup) {
    const supSel = selectedBySupplier[group.supplier_id] ?? {};
    const allChecked = group.batches.every((b) => supSel[b.batch_id]);
    const nextMap: Record<string, boolean> = {};
    for (const b of group.batches) {
      nextMap[b.batch_id] = !allChecked;
    }
    setSelectedBySupplier((prev) => ({
      ...prev,
      [group.supplier_id]: nextMap,
    }));
  }

  async function handleCreateReturnNote(
    group: SupplierExpiryGroup,
    status: "sent" | "draft",
    withPdf: boolean
  ) {
    setFeedback(null);
    const supSel = selectedBySupplier[group.supplier_id] ?? {};
    const selectedBatches = group.batches.filter((b) => supSel[b.batch_id]);
    if (selectedBatches.length === 0) {
      setFeedback({
        type: "error",
        text: `Select at least one batch under ${group.supplier_name}.`,
      });
      return;
    }

    const itemsPayload = selectedBatches.map((b) => ({
      purchase_item_id: b.purchase_item_id,
      qty_base_units: Math.min(
        b.max_return_units,
        Math.max(1, Math.floor(qtyByBatch[b.batch_id] ?? b.max_return_units))
      ),
    }));

    setBusyId(group.supplier_id);
    const res = await createExpiryReturnAction({
      supplier_id: group.supplier_id,
      status,
      notes: notesBySupplier[group.supplier_id] ?? "",
      items: itemsPayload,
    });
    setBusyId(null);

    if (!res.ok) {
      setFeedback({
        type: "error",
        text: res.error ?? "Failed creating expiry return note.",
      });
      return;
    }

    const noteNo = String(res.data?.return_note_no ?? "ERN");
    if (withPdf) {
      const pdfItems = selectedBatches.map((b, idx) => {
        const qty = itemsPayload[idx].qty_base_units;
        const val = r2((qty * b.purchase_rate) / b.pack_size);
        return {
          product_name: b.product_name,
          batch_no: b.batch_no,
          expiry_date: b.expiry_date,
          invoice_no: b.invoice_no,
          qty_base_units: qty,
          unit: b.unit,
          pack_size: b.pack_size,
          purchase_rate: b.purchase_rate,
          value_at_risk: val,
        };
      });
      const totalRisk = r2(pdfItems.reduce((s, i) => s + i.value_at_risk, 0));
      downloadReturnNotePdf(
        storeName,
        noteNo,
        todayIstIso(),
        group.supplier_name,
        group.supplier_mobile,
        group.supplier_gstin,
        notesBySupplier[group.supplier_id] ?? "",
        pdfItems,
        totalRisk
      );
    }

    setSelectedBySupplier((prev) => ({ ...prev, [group.supplier_id]: {} }));
    setNotesBySupplier((prev) => ({ ...prev, [group.supplier_id]: "" }));
    setFeedback({
      type: "success",
      text: res.message ?? `Created ${noteNo}.`,
    });
    router.refresh();
  }

  async function handleConfirmCreditSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!confirmTarget) return;
    setConfirming(true);
    const res = await confirmExpiryReturnAction({
      expiry_return_id: confirmTarget.id,
      return_date: confirmDate,
      settlement_mode: settlementMode,
      reason:
        confirmReason.trim() ||
        `Supplier credit confirmed for ${confirmTarget.return_note_no}`,
    });
    setConfirming(false);

    if (!res.ok) {
      setFeedback({
        type: "error",
        text: res.error ?? "Failed confirming supplier credit.",
      });
      return;
    }

    setConfirmTarget(null);
    setConfirmReason("");
    setFeedback({
      type: "success",
      text: res.message ?? "Supplier credit recorded as Purchase Return.",
    });
    router.refresh();
  }

  return (
    <div className="space-y-5">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 rounded-lg border bg-background p-1">
          <button
            type="button"
            onClick={() => setTab("alerts")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
              tab === "alerts"
                ? "bg-emerald-600 text-white"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Bell className="size-3.5" />
            Expiry Alerts ({alerts.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("returns")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
              tab === "returns"
                ? "bg-emerald-600 text-white"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Truck className="size-3.5" />
            Return to Supplier ({supplierGroups.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={runningJob}
            onClick={() => void handleRunNow()}
            className="gap-1.5"
          >
            {runningJob ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Play className="size-3.5 text-emerald-700" />
            )}
            Run now
          </Button>
          {unreadCount > 0 && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={markingAll}
              onClick={() => void handleMarkAllRead()}
              className="gap-1.5"
            >
              <CheckCheck className="size-3.5" />
              Mark all read ({unreadCount})
            </Button>
          )}
        </div>
      </div>

      {feedback && (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={cn(
            "flex items-start gap-2 rounded-lg border px-4 py-2.5 text-sm",
            feedback.type === "error"
              ? "border-destructive/40 bg-destructive/10 text-destructive"
              : "border-emerald-300 bg-emerald-50 text-emerald-900"
          )}
        >
          {feedback.type === "error" ? (
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
          ) : (
            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* TAB 1: Expiry Alerts */}
      {tab === "alerts" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ["all", `All (${alerts.length})`],
                  ["expired", `Expired (${tierCounts.expired})`],
                  ["30d", `≤ 30d (${tierCounts["30d"]})`],
                  ["60d", `≤ 60d (${tierCounts["60d"]})`],
                  ["90d", `≤ 90d (${tierCounts["90d"]})`],
                ] as Array<[AlertFilter, string]>
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setAlertFilter(key)}
                  className={cn(
                    "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                    alertFilter === key
                      ? "border-emerald-600 bg-emerald-50 text-emerald-800"
                      : "bg-background text-muted-foreground hover:text-foreground"
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              Automated check runs daily at <strong>6:00 AM IST</strong> (pg_cron).
            </p>
          </div>

          <div className="rounded-lg border bg-background">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Medicine</TableHead>
                  <TableHead>Batch No</TableHead>
                  <TableHead>Tier</TableHead>
                  <TableHead>Expiry</TableHead>
                  <TableHead className="text-right">Qty</TableHead>
                  <TableHead className="text-right">Value (Cost)</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredAlerts.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={8}
                      className="py-10 text-center text-sm text-muted-foreground"
                    >
                      No open expiry alerts in this filter. Click{" "}
                      <strong>Run now</strong> above to scan batches.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredAlerts.map((a) => {
                    const meta = TIER_META[a.alert_tier];
                    const isBusy = busyId === a.id;
                    return (
                      <TableRow
                        key={a.id}
                        className={!a.is_read ? "bg-amber-50/35" : ""}
                      >
                        <TableCell>
                          <div className="flex items-center gap-2">
                            {!a.is_read && (
                              <span
                                className="size-2 shrink-0 rounded-full bg-red-600"
                                title="Unread"
                              />
                            )}
                            <div>
                              <div className="font-medium text-foreground">
                                {a.product_name}
                              </div>
                              <div className="text-[11px] text-muted-foreground">
                                {a.product_company || "—"}
                              </div>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="font-mono text-xs font-semibold">
                          {a.batch_no}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="secondary"
                            className={cn("text-[11px]", meta.cls)}
                          >
                            {meta.label}
                          </Badge>
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-xs tabular-nums">
                          {a.expiry_date}
                        </TableCell>
                        <TableCell className="text-right text-xs font-semibold tabular-nums">
                          {a.qty_available} {a.unit}
                        </TableCell>
                        <TableCell className="text-right text-xs font-semibold tabular-nums">
                          {formatInr(a.value_cost)}
                        </TableCell>
                        <TableCell>
                          {a.is_read ? (
                            <span className="text-xs text-muted-foreground">
                              Read
                            </span>
                          ) : (
                            <Badge variant="outline" className="text-[10px] border-red-300 text-red-700">
                              Unread
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {!a.is_read && (
                              <Button
                                type="button"
                                size="xs"
                                variant="ghost"
                                disabled={isBusy}
                                onClick={() => void handleMarkRead(a.id)}
                                className="h-7 text-[11px]"
                              >
                                Mark Read
                              </Button>
                            )}
                            {a.alert_tier === "expired" && canManage && (
                              <Button
                                type="button"
                                size="xs"
                                variant="destructive"
                                disabled={isBusy}
                                onClick={() => void handleWriteOffFromAlert(a)}
                                className="h-7 gap-1 text-[11px]"
                              >
                                <Skull className="size-3" />
                                Write Off
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      {/* TAB 2: Return to Supplier (expiry_returns) */}
      {tab === "returns" && (
        <div className="space-y-6">
          {/* Section A: Grouped by Supplier */}
          <div className="space-y-3">
            <div>
              <h2 className="text-base font-semibold text-foreground">
                Near-Expiry &amp; Expired Stock Grouped by Supplier (≤ 90 days)
              </h2>
              <p className="text-xs text-muted-foreground">
                Select batches bought from each supplier to generate a printable
                / PDF return note and mark them Sent for Return.
              </p>
            </div>

            {supplierGroups.length === 0 ? (
              <div className="rounded-lg border border-dashed bg-background p-8 text-center text-sm text-muted-foreground">
                No near-expiry or expired batches linked to supplier purchase
                invoices have remaining returnable stock.
              </div>
            ) : (
              supplierGroups.map((group) => {
                const supSel = selectedBySupplier[group.supplier_id] ?? {};
                const selectedCount = group.batches.filter(
                  (b) => supSel[b.batch_id]
                ).length;
                const allChecked =
                  group.batches.length > 0 &&
                  selectedCount === group.batches.length;
                const selectedRisk = r2(
                  group.batches
                    .filter((b) => supSel[b.batch_id])
                    .reduce((acc, b) => {
                      const q = Math.min(
                        b.max_return_units,
                        Math.max(
                          1,
                          Math.floor(qtyByBatch[b.batch_id] ?? b.max_return_units)
                        )
                      );
                      return acc + (q * b.purchase_rate) / b.pack_size;
                    }, 0)
                );
                const isBusy = busyId === group.supplier_id;

                return (
                  <Card key={group.supplier_id} className="shadow-sm">
                    <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 pb-3">
                      <div>
                        <CardTitle className="flex items-center gap-2 text-base">
                          <Truck className="size-4 text-emerald-700" />
                          {group.supplier_name}
                        </CardTitle>
                        <CardDescription>
                          {group.supplier_mobile || "No mobile"}
                          {group.supplier_gstin
                            ? ` · GSTIN ${group.supplier_gstin}`
                            : ""}{" "}
                          · {group.batch_count} batch
                          {group.batch_count === 1 ? "" : "es"} ({group.total_units}{" "}
                          units)
                        </CardDescription>
                      </div>

                      <div className="text-right">
                        <p className="text-[11px] text-muted-foreground">
                          Total Value at Risk
                        </p>
                        <p className="text-lg font-bold text-red-700 tabular-nums">
                          {formatInr(group.total_value_at_risk)}
                        </p>
                      </div>
                    </CardHeader>

                    <CardContent className="space-y-3">
                      <div className="rounded-lg border">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead className="w-10">
                                <input
                                  type="checkbox"
                                  checked={allChecked}
                                  onChange={() => toggleAllForSupplier(group)}
                                  aria-label={`Select all batches for ${group.supplier_name}`}
                                  className="size-4 accent-emerald-600"
                                />
                              </TableHead>
                              <TableHead>Medicine</TableHead>
                              <TableHead>Batch / Invoice</TableHead>
                              <TableHead>Expiry</TableHead>
                              <TableHead className="text-right">
                                Return Qty
                              </TableHead>
                              <TableHead className="text-right">
                                Pur. Rate
                              </TableHead>
                              <TableHead className="text-right">
                                Value at Risk
                              </TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {group.batches.map((b) => {
                              const checked = Boolean(supSel[b.batch_id]);
                              const returnQty =
                                qtyByBatch[b.batch_id] ?? b.max_return_units;
                              const lineRisk = r2(
                                (returnQty * b.purchase_rate) / b.pack_size
                              );

                              return (
                                <TableRow
                                  key={b.batch_id}
                                  className={checked ? "bg-emerald-50/40" : ""}
                                >
                                  <TableCell>
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={() =>
                                        toggleBatch(
                                          group.supplier_id,
                                          b.batch_id
                                        )
                                      }
                                      aria-label={`Select batch ${b.batch_no}`}
                                      className="size-4 accent-emerald-600"
                                    />
                                  </TableCell>
                                  <TableCell>
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="font-medium text-foreground">
                                        {b.product_name}
                                      </span>
                                      {b.pending_return_note_no && (
                                        <Badge
                                          variant="secondary"
                                          className="bg-amber-100 text-[10px] text-amber-800"
                                        >
                                          In {b.pending_return_note_no}
                                        </Badge>
                                      )}
                                    </div>
                                    <div className="text-[11px] text-muted-foreground">
                                      Pack {b.pack_size} {b.unit} · Avail:{" "}
                                      {b.qty_available}u
                                    </div>
                                  </TableCell>
                                  <TableCell className="text-xs">
                                    <div className="font-mono font-semibold">
                                      {b.batch_no}
                                    </div>
                                    <div className="text-[11px] text-muted-foreground">
                                      Inv {b.invoice_no}
                                    </div>
                                  </TableCell>
                                  <TableCell>
                                    <Badge
                                      variant="secondary"
                                      className={cn(
                                        "text-[11px]",
                                        b.days_to_expiry < 0
                                          ? "bg-red-100 text-red-800"
                                          : b.days_to_expiry <= 30
                                            ? "bg-orange-100 text-orange-800"
                                            : "bg-amber-100 text-amber-800"
                                      )}
                                    >
                                      {b.expiry_date.slice(0, 7)} (
                                      {b.days_to_expiry < 0
                                        ? `${Math.abs(b.days_to_expiry)}d ago`
                                        : `${b.days_to_expiry}d`}
                                      )
                                    </Badge>
                                  </TableCell>
                                  <TableCell className="text-right">
                                    <Input
                                      type="number"
                                      min={1}
                                      max={b.max_return_units}
                                      value={returnQty}
                                      onChange={(e) => {
                                        const v = Math.min(
                                          b.max_return_units,
                                          Math.max(
                                            1,
                                            Math.floor(
                                              Number(e.target.value) || 1
                                            )
                                          )
                                        );
                                        setQtyByBatch((prev) => ({
                                          ...prev,
                                          [b.batch_id]: v,
                                        }));
                                      }}
                                      className="ml-auto h-7 w-20 text-right text-xs tabular-nums"
                                      aria-label={`Return qty for ${b.batch_no}`}
                                    />
                                  </TableCell>
                                  <TableCell className="text-right text-xs tabular-nums">
                                    {formatInr(b.purchase_rate)}
                                  </TableCell>
                                  <TableCell className="text-right text-xs font-semibold tabular-nums">
                                    {formatInr(lineRisk)}
                                  </TableCell>
                                </TableRow>
                              );
                            })}
                          </TableBody>
                        </Table>
                      </div>

                      {canManage && (
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <Input
                            value={notesBySupplier[group.supplier_id] ?? ""}
                            onChange={(e) =>
                              setNotesBySupplier((prev) => ({
                                ...prev,
                                [group.supplier_id]: e.target.value,
                              }))
                            }
                            placeholder="Optional note for return dispatch / credit claim"
                            className="h-8 max-w-sm text-xs"
                          />

                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs text-muted-foreground tabular-nums">
                              Selected: <strong>{selectedCount}</strong> (
                              <strong>{formatInr(selectedRisk)}</strong>)
                            </span>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={isBusy || selectedCount === 0}
                              onClick={() =>
                                void handleCreateReturnNote(
                                  group,
                                  "draft",
                                  false
                                )
                              }
                            >
                              Save Draft
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              disabled={isBusy || selectedCount === 0}
                              onClick={() =>
                                void handleCreateReturnNote(
                                  group,
                                  "sent",
                                  true
                                )
                              }
                              className="gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700"
                            >
                              {isBusy ? (
                                <Loader2 className="size-3.5 animate-spin" />
                              ) : (
                                <Send className="size-3.5" />
                              )}
                              Mark Sent &amp; Download PDF
                            </Button>
                          </div>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                );
              })
            )}
          </div>

          {/* Section B: Created Expiry Return Notes */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-foreground">
                Expiry Return Notes ({expiryReturns.length})
              </h2>
              <Link
                href="/dashboard/returns"
                className="text-xs font-medium text-emerald-700 hover:underline"
              >
                View Posted Purchase Returns →
              </Link>
            </div>

            <div className="rounded-lg border bg-background">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Note No</TableHead>
                    <TableHead>Supplier</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Value at Risk</TableHead>
                    <TableHead>Purchase Return</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {expiryReturns.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={7}
                        className="py-8 text-center text-sm text-muted-foreground"
                      >
                        No expiry return notes created yet. Select batches under
                        a supplier above to generate one.
                      </TableCell>
                    </TableRow>
                  ) : (
                    expiryReturns.map((er) => {
                      const statusMeta = RETURN_STATUS_META[er.status];
                      const isBusy = busyId === er.id;
                      return (
                        <TableRow key={er.id}>
                          <TableCell className="font-mono text-xs font-semibold">
                            {er.return_note_no}
                            <div className="font-sans text-[11px] font-normal text-muted-foreground">
                              {er.items.length} batch line
                              {er.items.length === 1 ? "" : "s"}
                            </div>
                          </TableCell>
                          <TableCell className="text-xs font-medium">
                            {er.supplier_name}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground tabular-nums">
                            {er.sent_date}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant="secondary"
                              className={cn("text-[11px]", statusMeta.cls)}
                            >
                              {statusMeta.label}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right text-xs font-semibold tabular-nums">
                            {formatInr(er.total_value_at_risk)}
                          </TableCell>
                          <TableCell className="font-mono text-xs">
                            {er.purchase_return_nos.length > 0
                              ? er.purchase_return_nos.join(", ")
                              : "—"}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex flex-wrap items-center justify-end gap-1">
                              <Button
                                type="button"
                                size="xs"
                                variant="outline"
                                className="h-7 gap-1 text-[11px]"
                                onClick={() =>
                                  downloadReturnNotePdf(
                                    storeName,
                                    er.return_note_no,
                                    er.sent_date,
                                    er.supplier_name,
                                    er.supplier_mobile,
                                    er.supplier_gstin,
                                    er.notes,
                                    er.items,
                                    er.total_value_at_risk
                                  )
                                }
                              >
                                <Download className="size-3" />
                                PDF
                              </Button>
                              <Button
                                type="button"
                                size="xs"
                                variant="ghost"
                                className="h-7 gap-1 text-[11px]"
                                onClick={() => setPrintNote(er)}
                              >
                                <Printer className="size-3" />
                                Print
                              </Button>
                              {canManage && er.status === "draft" && (
                                <Button
                                  type="button"
                                  size="xs"
                                  variant="outline"
                                  disabled={isBusy}
                                  className="h-7 text-[11px]"
                                  onClick={async () => {
                                    setBusyId(er.id);
                                    await updateExpiryReturnStatusAction(
                                      er.id,
                                      "sent"
                                    );
                                    setBusyId(null);
                                    router.refresh();
                                  }}
                                >
                                  Mark Sent
                                </Button>
                              )}
                              {canManage &&
                                (er.status === "draft" ||
                                  er.status === "sent") && (
                                  <>
                                    <Button
                                      type="button"
                                      size="xs"
                                      className="h-7 gap-1 bg-emerald-600 text-[11px] text-white hover:bg-emerald-700"
                                      onClick={() => {
                                        setConfirmTarget(er);
                                        setSettlementMode("Ledger Debit");
                                        setConfirmDate(todayIstIso());
                                        setConfirmReason("");
                                      }}
                                    >
                                      <FileText className="size-3" />
                                      Confirm Credit
                                    </Button>
                                    <Button
                                      type="button"
                                      size="icon-sm"
                                      variant="ghost"
                                      className="h-7 w-7 text-destructive"
                                      disabled={isBusy}
                                      onClick={async () => {
                                        setBusyId(er.id);
                                        await updateExpiryReturnStatusAction(
                                          er.id,
                                          "cancelled"
                                        );
                                        setBusyId(null);
                                        router.refresh();
                                      }}
                                      title="Cancel return note"
                                    >
                                      <Trash2 className="size-3" />
                                    </Button>
                                  </>
                                )}
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Credit Modal -> creates Purchase Return via RPC */}
      <Dialog
        open={Boolean(confirmTarget)}
        onOpenChange={(v) => {
          if (!v && !confirming) setConfirmTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Confirm Supplier Credit</DialogTitle>
            <DialogDescription>
              Posts Purchase Return via <code>create_purchase_return()</code>,
              deducts batch stock, and updates{" "}
              <strong>{confirmTarget?.supplier_name}</strong>&apos;s ledger.
            </DialogDescription>
          </DialogHeader>

          {confirmTarget && (
            <form onSubmit={handleConfirmCreditSubmit} className="space-y-4">
              <div className="rounded-lg border bg-muted/30 p-3 text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Return Note</span>
                  <span className="font-mono font-semibold">
                    {confirmTarget.return_note_no}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Batches</span>
                  <span>{confirmTarget.items.length} items</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Value at Risk</span>
                  <span className="font-semibold">
                    {formatInr(confirmTarget.total_value_at_risk)}
                  </span>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="confirm_settlement">Settlement Mode</Label>
                <select
                  id="confirm_settlement"
                  value={settlementMode}
                  onChange={(e) =>
                    setSettlementMode(
                      e.target.value as
                        | "Ledger Debit"
                        | "Cash"
                        | "UPI"
                        | "Bank Transfer"
                    )
                  }
                  className="h-8 w-full rounded-lg border border-input bg-background px-2.5 text-sm outline-none focus-visible:border-ring"
                >
                  <option value="Ledger Debit">
                    Ledger Debit (Credit Note)
                  </option>
                  <option value="Cash">Cash Refund</option>
                  <option value="UPI">UPI Refund</option>
                  <option value="Bank Transfer">Bank Transfer Refund</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="confirm_date">Credit / Return Date</Label>
                <Input
                  id="confirm_date"
                  type="date"
                  value={confirmDate}
                  onChange={(e) => setConfirmDate(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="confirm_reason">Supplier Credit Note / Reason</Label>
                <Input
                  id="confirm_reason"
                  value={confirmReason}
                  onChange={(e) => setConfirmReason(e.target.value)}
                  placeholder={`Credit note ref for ${confirmTarget.return_note_no}`}
                />
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setConfirmTarget(null)}
                  disabled={confirming}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={confirming}
                  className="gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700"
                >
                  {confirming && <Loader2 className="size-4 animate-spin" />}
                  Confirm Credit &amp; Post PR
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Printable Return Note Dialog */}
      <Dialog
        open={Boolean(printNote)}
        onOpenChange={(v) => {
          if (!v) setPrintNote(null);
        }}
      >
        <DialogContent className="sm:max-w-2xl print:border-0 print:shadow-none">
          {printNote && (
            <div className="space-y-4">
              <DialogHeader className="print:text-left">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <DialogTitle>
                      {storeName} — Expiry Return Note ({printNote.return_note_no})
                    </DialogTitle>
                    <DialogDescription>
                      To: <strong>{printNote.supplier_name}</strong>
                      {printNote.supplier_mobile
                        ? ` (${printNote.supplier_mobile})`
                        : ""}
                      {printNote.supplier_gstin
                        ? ` · GSTIN ${printNote.supplier_gstin}`
                        : ""}
                    </DialogDescription>
                  </div>
                  <Badge variant="outline">{printNote.sent_date}</Badge>
                </div>
              </DialogHeader>

              <div className="rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Medicine</TableHead>
                      <TableHead>Batch</TableHead>
                      <TableHead>Expiry</TableHead>
                      <TableHead>Inv No</TableHead>
                      <TableHead className="text-right">Qty</TableHead>
                      <TableHead className="text-right">Rate/Pack</TableHead>
                      <TableHead className="text-right">Value</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {printNote.items.map((it) => (
                      <TableRow key={it.id}>
                        <TableCell className="text-xs font-medium">
                          {it.product_name}
                        </TableCell>
                        <TableCell className="font-mono text-xs">
                          {it.batch_no}
                        </TableCell>
                        <TableCell className="text-xs tabular-nums">
                          {it.expiry_date}
                        </TableCell>
                        <TableCell className="font-mono text-xs">
                          {it.invoice_no}
                        </TableCell>
                        <TableCell className="text-right text-xs tabular-nums">
                          {it.qty_base_units} {it.unit}
                        </TableCell>
                        <TableCell className="text-right text-xs tabular-nums">
                          {formatInr(it.purchase_rate)}
                        </TableCell>
                        <TableCell className="text-right text-xs font-semibold tabular-nums">
                          {formatInr(it.value_at_risk)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <div className="flex items-center justify-between text-sm">
                <span className="text-xs text-muted-foreground">
                  {printNote.notes || "Please issue credit note on receipt."}
                </span>
                <span className="font-bold tabular-nums">
                  Total Value at Risk: {formatInr(printNote.total_value_at_risk)}
                </span>
              </div>

              <DialogFooter className="print:hidden">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setPrintNote(null)}
                >
                  Close
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="gap-1.5"
                  onClick={() =>
                    downloadReturnNotePdf(
                      storeName,
                      printNote.return_note_no,
                      printNote.sent_date,
                      printNote.supplier_name,
                      printNote.supplier_mobile,
                      printNote.supplier_gstin,
                      printNote.notes,
                      printNote.items,
                      printNote.total_value_at_risk
                    )
                  }
                >
                  <Download className="size-3.5" />
                  Download PDF
                </Button>
                <Button
                  type="button"
                  onClick={() => window.print()}
                  className="gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700"
                >
                  <Printer className="size-3.5" />
                  Print Note
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
