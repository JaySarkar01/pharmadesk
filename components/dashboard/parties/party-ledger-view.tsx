"use client";

import { useState } from "react";
import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircle,
  Loader2,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Trash2,
} from "lucide-react";
import { useForm } from "react-hook-form";
import {
  createLedgerEntryAction,
  deleteLedgerEntryAction,
} from "@/app/dashboard/parties/actions";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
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
import {
  type BalanceSummary,
  buildLedgerTimeline,
  describeSignedBalance,
  formatInr,
} from "@/lib/dashboard/ledger-utils";
import type { PartyRecord } from "@/lib/dashboard/party-queries";
import { cn } from "@/lib/utils";
import {
  type LedgerEntryInput,
  ledgerEntrySchema,
  PAYMENT_MODES,
} from "@/lib/validations/party";
import type { PartyLedgerEntry, PartyType, UserRole } from "@/types";

export function PartyLedgerView({
  partyType,
  party,
  entries,
  summary,
  role,
  todayIso,
}: {
  partyType: PartyType;
  party: PartyRecord;
  entries: PartyLedgerEntry[];
  summary: BalanceSummary;
  role: UserRole;
  todayIso: string;
}) {
  const basePath =
    partyType === "supplier" ? "/dashboard/suppliers" : "/dashboard/customers";
  const canManage =
    partyType === "supplier"
      ? role === "owner" || role === "pharmacist"
      : true;
  const canDeleteEntry = role === "owner";

  const [entryDialogOpen, setEntryDialogOpen] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const timeline = buildLedgerTimeline(
    party.opening_balance,
    party.opening_balance_type,
    entries
  );

  const netDesc = describeSignedBalance(summary.closingSigned, partyType);
  const openingDesc = describeSignedBalance(summary.openingSigned, partyType);

  const form = useForm<LedgerEntryInput>({
    resolver: zodResolver(ledgerEntrySchema),
    defaultValues: {
      entry_date: todayIso,
      entry_type: partyType === "supplier" ? "debit" : "credit",
      amount: 0,
      reference_type: partyType === "supplier" ? "payment" : "receipt",
      reference_no: "",
      payment_mode: "Cash",
      notes: "",
    },
  });

  async function onSubmitEntry(values: LedgerEntryInput) {
    setServerError(null);
    const res = await createLedgerEntryAction(partyType, party.id, values);
    if (!res.ok) {
      setServerError(res.error ?? "Failed to record ledger entry.");
      return;
    }

    form.reset({
      entry_date: todayIso,
      entry_type: partyType === "supplier" ? "debit" : "credit",
      amount: 0,
      reference_type: partyType === "supplier" ? "payment" : "receipt",
      reference_no: "",
      payment_mode: "Cash",
      notes: "",
    });
    setEntryDialogOpen(false);
  }

  async function handleDeleteEntry(entryId: string) {
    setDeletingId(entryId);
    await deleteLedgerEntryAction(partyType, party.id, entryId);
    setDeletingId(null);
  }

  const selectClassName =
    "h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

  return (
    <div className="space-y-6">
      {/* Party Header Card */}
      <Card className="shadow-sm">
        <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle className="text-xl">{party.name}</CardTitle>
              <Badge variant="secondary" className="capitalize">
                {partyType}
              </Badge>
              {!party.is_active && <Badge variant="outline">Inactive</Badge>}
            </div>
            <CardDescription className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
              {party.mobile && (
                <span className="inline-flex items-center gap-1">
                  <Phone className="size-3" />
                  {party.mobile}
                </span>
              )}
              {party.gstin && (
                <span className="font-mono">GSTIN: {party.gstin}</span>
              )}
              {party.address && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="size-3" />
                  {party.address}
                </span>
              )}
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canManage && (
              <>
                <Link
                  href={`${basePath}/${party.id}/edit`}
                  className={cn(
                    buttonVariants({ variant: "outline", size: "sm" }),
                    "gap-1.5"
                  )}
                >
                  <Pencil className="size-3.5" />
                  Edit Details
                </Link>
                <Button
                  type="button"
                  size="sm"
                  className="gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700"
                  onClick={() => {
                    setServerError(null);
                    setEntryDialogOpen(true);
                  }}
                >
                  <Plus className="size-3.5" />
                  Record Entry
                </Button>
              </>
            )}
          </div>
        </CardHeader>
      </Card>

      {/* Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="shadow-sm">
          <CardHeader className="pb-1.5">
            <CardDescription className="text-xs">
              Opening Balance
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-xl font-bold tabular-nums">
              {formatInr(openingDesc.amount)}
            </p>
            <p className="text-xs text-muted-foreground">{openingDesc.label}</p>
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardHeader className="pb-1.5">
            <CardDescription className="text-xs">
              Total Debits (Dr)
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-xl font-bold tabular-nums text-red-700">
              {formatInr(summary.totalDebit)}
            </p>
            <p className="text-xs text-muted-foreground">
              {partyType === "supplier"
                ? "Payments & returns"
                : "Credit sales & charges"}
            </p>
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardHeader className="pb-1.5">
            <CardDescription className="text-xs">
              Total Credits (Cr)
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-xl font-bold tabular-nums text-emerald-700">
              {formatInr(summary.totalCredit)}
            </p>
            <p className="text-xs text-muted-foreground">
              {partyType === "supplier"
                ? "Purchase bills & payables"
                : "Payments received & returns"}
            </p>
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardHeader className="pb-1.5">
            <CardDescription className="text-xs">
              Closing Net Balance
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-xl font-bold tabular-nums">
              {formatInr(netDesc.amount)}
            </p>
            <Badge
              variant="secondary"
              className={cn(
                "mt-1 text-xs",
                netDesc.type === "settled"
                  ? "bg-muted text-muted-foreground"
                  : netDesc.type === "credit"
                    ? partyType === "supplier"
                      ? "bg-amber-100 text-amber-800"
                      : "bg-emerald-100 text-emerald-800"
                    : partyType === "supplier"
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-red-100 text-red-800"
              )}
            >
              {netDesc.label}
            </Badge>
          </CardContent>
        </Card>
      </div>

      {/* Ledger Table */}
      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle className="text-base">Credit / Debit Ledger</CardTitle>
          <CardDescription>
            Chronological history with running balance.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {timeline.length === 0 ? (
            <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
              No ledger entries yet. Click <strong>Record Entry</strong> to log
              a payment, receipt, or credit/debit adjustment.
            </div>
          ) : (
            <div className="rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Type / Ref</TableHead>
                    <TableHead className="hidden sm:table-cell">Mode</TableHead>
                    <TableHead className="hidden md:table-cell">
                      Notes
                    </TableHead>
                    <TableHead className="text-right">Debit (Dr)</TableHead>
                    <TableHead className="text-right">Credit (Cr)</TableHead>
                    <TableHead className="text-right">Balance</TableHead>
                    {canDeleteEntry && (
                      <TableHead className="w-10 text-right" />
                    )}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {timeline.map((row) => {
                    const runDesc = describeSignedBalance(
                      row.runningSigned,
                      partyType
                    );
                    return (
                      <TableRow key={row.id}>
                        <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                          {row.isOpening
                            ? "Opening"
                            : new Date(row.entry_date).toLocaleDateString(
                                "en-IN",
                                {
                                  day: "2-digit",
                                  month: "short",
                                  year: "numeric",
                                }
                              )}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1.5">
                            <Badge
                              variant="outline"
                              className="text-[11px] capitalize"
                            >
                              {row.reference_type}
                            </Badge>
                            {row.reference_no && !row.isOpening && (
                              <span className="font-mono text-xs text-muted-foreground">
                                {row.reference_no}
                              </span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="hidden text-xs text-muted-foreground sm:table-cell">
                          {row.payment_mode || "—"}
                        </TableCell>
                        <TableCell className="hidden max-w-xs truncate text-xs text-muted-foreground md:table-cell">
                          {row.notes || "—"}
                        </TableCell>
                        <TableCell className="text-right text-xs font-medium tabular-nums text-red-700">
                          {row.debit > 0 ? formatInr(row.debit) : "—"}
                        </TableCell>
                        <TableCell className="text-right text-xs font-medium tabular-nums text-emerald-700">
                          {row.credit > 0 ? formatInr(row.credit) : "—"}
                        </TableCell>
                        <TableCell className="text-right text-xs font-semibold tabular-nums whitespace-nowrap">
                          {formatInr(runDesc.amount)}{" "}
                          <span className="font-normal text-muted-foreground">
                            {row.runningType === "credit"
                              ? "Cr"
                              : row.runningType === "debit"
                                ? "Dr"
                                : ""}
                          </span>
                        </TableCell>
                        {canDeleteEntry && (
                          <TableCell className="text-right">
                            {!row.isOpening && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                className="text-destructive hover:text-destructive"
                                disabled={deletingId === row.id}
                                onClick={() => handleDeleteEntry(row.id)}
                                title="Delete entry"
                              >
                                {deletingId === row.id ? (
                                  <Loader2 className="size-3.5 animate-spin" />
                                ) : (
                                  <Trash2 className="size-3.5" />
                                )}
                              </Button>
                            )}
                          </TableCell>
                        )}
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Record Ledger Entry Dialog */}
      <Dialog open={entryDialogOpen} onOpenChange={setEntryDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Record Ledger Transaction</DialogTitle>
            <DialogDescription>
              Log a credit or debit entry for {party.name}.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={form.handleSubmit(onSubmitEntry)}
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

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="entry_date">Date</Label>
                <Input
                  id="entry_date"
                  type="date"
                  {...form.register("entry_date")}
                />
                {form.formState.errors.entry_date && (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.entry_date.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="entry_type">Entry Type</Label>
                <select
                  id="entry_type"
                  className={selectClassName}
                  {...form.register("entry_type")}
                >
                  {partyType === "supplier" ? (
                    <>
                      <option value="debit">Debit (Payment Paid / Return)</option>
                      <option value="credit">Credit (Purchase / Payable)</option>
                    </>
                  ) : (
                    <>
                      <option value="credit">
                        Credit (Payment Received / Advance)
                      </option>
                      <option value="debit">
                        Debit (Credit Bill / Receivable)
                      </option>
                    </>
                  )}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="amount">Amount (₹)</Label>
                <Input
                  id="amount"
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
                <Label htmlFor="reference_type">Category</Label>
                <select
                  id="reference_type"
                  className={selectClassName}
                  {...form.register("reference_type")}
                >
                  <option value="payment">Payment</option>
                  <option value="receipt">Receipt</option>
                  <option value="purchase">Purchase</option>
                  <option value="sale">Sale</option>
                  <option value="return">Return</option>
                  <option value="adjustment">Adjustment</option>
                  <option value="manual">Manual</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="payment_mode">Payment Mode</Label>
                <select
                  id="payment_mode"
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
                <Label htmlFor="reference_no">Reference / Bill No</Label>
                <Input
                  id="reference_no"
                  placeholder="e.g., INV-102 / UTR"
                  {...form.register("reference_no")}
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="notes">Notes</Label>
                <Input
                  id="notes"
                  placeholder="Optional remarks"
                  {...form.register("notes")}
                />
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setEntryDialogOpen(false)}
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
                Save Entry
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
