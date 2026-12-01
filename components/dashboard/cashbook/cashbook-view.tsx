"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Banknote,
  CalendarDays,
  CheckCircle2,
  CreditCard,
  Lock,
  Plus,
  ReceiptIndianRupee,
  Smartphone,
  Trash2,
} from "lucide-react";
import {
  closeDayAction,
  createExpenseAction,
  deleteExpenseAction,
} from "@/app/dashboard/cashbook/actions";
import { ExportButtons } from "@/components/dashboard/reports/export-buttons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
  CashbookEntryRow,
  DailyCashbookSummary,
} from "@/lib/dashboard/cashbook-queries";
import { formatInr } from "@/lib/dashboard/ledger-utils";
import { cn } from "@/lib/utils";
import {
  CASHBOOK_PAYMENT_MODES,
  EXPENSE_CATEGORIES,
} from "@/lib/validations/cashbook";
import type {
  DayClosing,
  Expense,
  ExpenseCategory,
  ExpensePaymentMode,
  UserRole,
} from "@/types";

type TabKey = "register" | "expenses" | "closing";

const SELECT_CLS =
  "flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function CashbookView({
  date,
  todayDate,
  storeName,
  userRole,
  summary,
  entries,
  expenses,
  recentClosings,
}: {
  date: string;
  todayDate: string;
  storeName: string;
  userRole: UserRole;
  summary: DailyCashbookSummary;
  entries: CashbookEntryRow[];
  expenses: Expense[];
  recentClosings: DayClosing[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [activeTab, setActiveTab] = useState<TabKey>("register");
  const [modeFilter, setModeFilter] = useState<string>("all");
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Expense Form State
  const [expDate, setExpDate] = useState(date);
  const [expCategory, setExpCategory] =
    useState<ExpenseCategory>("Miscellaneous");
  const [expMode, setExpMode] = useState<ExpensePaymentMode>("Cash");
  const [expAmount, setExpAmount] = useState("");
  const [expPaidTo, setExpPaidTo] = useState("");
  const [expRefNo, setExpRefNo] = useState("");
  const [expNotes, setExpNotes] = useState("");

  // Day Closing Form State (derived until manually edited so expense/sale updates stay live)
  const [openingCashEdited, setOpeningCashEdited] = useState(false);
  const [openingCashDraft, setOpeningCashDraft] = useState("");
  const [physicalCashEdited, setPhysicalCashEdited] = useState(false);
  const [physicalCashDraft, setPhysicalCashDraft] = useState("");
  const [closingNotesEdited, setClosingNotesEdited] = useState(false);
  const [closingNotesDraft, setClosingNotesDraft] = useState("");

  const openingCashInput = openingCashEdited
    ? openingCashDraft
    : String(summary.opening_cash);
  const physicalCashInput = physicalCashEdited
    ? physicalCashDraft
    : summary.closing
      ? String(summary.closing.physical_cash_counted)
      : String(Math.max(0, summary.expected_closing_cash));
  const closingNotes = closingNotesEdited
    ? closingNotesDraft
    : (summary.closing?.notes ?? "");

  const canCloseDay = userRole === "owner" || userRole === "pharmacist";
  const canSubmitClose =
    canCloseDay && (!summary.is_closed || userRole === "owner");

  const parsedOpening = Math.max(0, Number(openingCashInput) || 0);
  const liveExpectedCash = round2(
    parsedOpening + summary.cash_inflows - summary.cash_outflows
  );
  const parsedPhysical = Math.max(0, Number(physicalCashInput) || 0);
  const liveVariance = round2(parsedPhysical - liveExpectedCash);

  const totalExpenses = round2(summary.cash_expenses + summary.digital_expenses);
  const netDigitalNonCash = round2(
    summary.net_upi + summary.net_card + summary.net_bank
  );

  const filteredEntries =
    modeFilter === "all"
      ? entries
      : entries.filter((e) => e.payment_mode === modeFilter);

  function navigateDate(nextDate: string) {
    if (!nextDate) return;
    setExpDate(nextDate);
    router.push(`/dashboard/cashbook?date=${nextDate}`);
  }

  function handleExpenseSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    const amt = Number(expAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setFeedback({ type: "error", text: "Enter a valid positive amount." });
      return;
    }

    startTransition(async () => {
      const res = await createExpenseAction({
        expense_date: expDate,
        category: expCategory,
        payment_mode: expMode,
        amount: amt,
        paid_to: expPaidTo,
        reference_no: expRefNo,
        notes: expNotes,
      });
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: res.error ?? "Failed to record expense.",
        });
        return;
      }
      setExpAmount("");
      setExpPaidTo("");
      setExpRefNo("");
      setExpNotes("");
      setFeedback({ type: "success", text: res.message ?? "Expense saved." });
      router.refresh();
    });
  }

  function handleDeleteExpense(id: string) {
    setFeedback(null);
    startTransition(async () => {
      const res = await deleteExpenseAction(id);
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: res.error ?? "Failed to delete expense.",
        });
        return;
      }
      setFeedback({ type: "success", text: res.message ?? "Expense deleted." });
      router.refresh();
    });
  }

  function handleCloseDay(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);

    startTransition(async () => {
      const res = await closeDayAction({
        closing_date: date,
        opening_cash: parsedOpening,
        physical_cash_counted: parsedPhysical,
        notes: closingNotes,
      });
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: res.error ?? "Failed to close day.",
        });
        return;
      }
      setOpeningCashEdited(false);
      setPhysicalCashEdited(false);
      setClosingNotesEdited(false);
      setFeedback({
        type: "success",
        text: res.message ?? "Day closed cleanly.",
      });
      router.refresh();
    });
  }

  function buildExportOptions() {
    const columns = [
      { key: "time", header: "Time", width: 10 },
      { key: "category", header: "Category", width: 22 },
      { key: "reference", header: "Ref / Bill", width: 16 },
      { key: "particulars", header: "Particulars", width: 40 },
      { key: "mode", header: "Mode", width: 14 },
      { key: "inflow", header: "Inflow (INR)", align: "right" as const, width: 15 },
      { key: "outflow", header: "Outflow (INR)", align: "right" as const, width: 15 },
    ];

    const rows = filteredEntries.map((row) => ({
      time: row.time_label,
      category: row.category,
      reference: row.reference_no,
      particulars: row.particulars,
      mode: row.payment_mode,
      inflow: row.inflow,
      outflow: row.outflow,
    }));

    const totalInflow = filteredEntries.reduce((s, r) => s + r.inflow, 0);
    const totalOutflow = filteredEntries.reduce((s, r) => s + r.outflow, 0);

    return {
      filename: `cashbook-${date}`,
      sheetName: `CashBook-${date}`,
      storeName,
      title: `Daily Cash Book - ${date}`,
      subtitle: `Opening Cash: ${formatInr(summary.opening_cash)} | Expected Cash: ${formatInr(summary.expected_closing_cash)} | Net UPI: ${formatInr(summary.net_upi)} | Net Card: ${formatInr(summary.net_card)} | Expenses: ${formatInr(totalExpenses)}`,
      columns,
      rows,
      summaryRows: [
        {
          time: "",
          category: "TOTAL",
          reference: `${filteredEntries.length} txns`,
          particulars: summary.is_closed
            ? `Closed (Physical: ${formatInr(summary.closing?.physical_cash_counted ?? 0)})`
            : "Day Open",
          mode: modeFilter === "all" ? "All Modes" : modeFilter,
          inflow: round2(totalInflow),
          outflow: round2(totalOutflow),
        },
      ],
    };
  }

  return (
    <div className="space-y-6">
      {/* Header + Date Controls */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              Daily Cash Book &amp; Day-End Closing
            </h1>
            {summary.is_closed ? (
              <Badge className="bg-emerald-600 text-white">
                <Lock className="mr-1 size-3" />
                Closed
              </Badge>
            ) : (
              <Badge variant="outline" className="text-amber-700 border-amber-300 bg-amber-50">
                Open Day
              </Badge>
            )}
          </div>
          <p className="text-sm text-muted-foreground">
            Track Cash, UPI, Card, Credit sales, store expenses, and reconcile daily drawer closing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5">
            <CalendarDays className="size-4 text-muted-foreground" />
            <Input
              type="date"
              aria-label="Cash book date"
              value={date}
              onChange={(e) => navigateDate(e.target.value)}
              className="h-9 w-40"
            />
          </div>
          {date !== todayDate && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => navigateDate(todayDate)}
            >
              Today
            </Button>
          )}
          <ExportButtons getOptions={buildExportOptions} />
        </div>
      </div>

      {feedback && (
        <div
          role="alert"
          className={cn(
            "rounded-md border px-3 py-2 text-sm",
            feedback.type === "error"
              ? "border-red-200 bg-red-50 text-red-700"
              : "border-emerald-200 bg-emerald-50 text-emerald-700"
          )}
        >
          {feedback.text}
        </div>
      )}

      {/* Top KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Cash in Drawer
            </CardTitle>
            <Banknote className="size-4 text-emerald-600" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold tabular-nums text-foreground">
              {formatInr(summary.expected_closing_cash)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground tabular-nums">
              Open {formatInr(summary.opening_cash)} + In {formatInr(summary.cash_inflows)} - Out{" "}
              {formatInr(summary.cash_outflows)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              UPI Total (Net)
            </CardTitle>
            <Smartphone className="size-4 text-blue-600" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold tabular-nums text-foreground">
              {formatInr(summary.net_upi)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground tabular-nums">
              UPI Sales: {formatInr(summary.upi_sales)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Card &amp; Bank (Net)
            </CardTitle>
            <CreditCard className="size-4 text-violet-600" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold tabular-nums text-foreground">
              {formatInr(summary.net_card + summary.net_bank)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground tabular-nums">
              Card: {formatInr(summary.net_card)} · Bank: {formatInr(summary.net_bank)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Expenses &amp; Credit Bills
            </CardTitle>
            <ReceiptIndianRupee className="size-4 text-amber-600" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold tabular-nums text-foreground">
              {formatInr(totalExpenses)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground tabular-nums">
              {expenses.length} expenses · Credit Issued: {formatInr(summary.credit_bills)}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b pb-2">
        {(
          [
            { key: "register", label: `Cash Book Register (${entries.length})` },
            { key: "expenses", label: `Expenses Entry (${expenses.length})` },
            { key: "closing", label: "Day-End Closing & History" },
          ] as const
        ).map((tab) => (
          <Button
            key={tab.key}
            type="button"
            variant={activeTab === tab.key ? "default" : "ghost"}
            size="sm"
            onClick={() => setActiveTab(tab.key)}
          >
            {tab.label}
          </Button>
        ))}
      </div>

      {/* TAB 1: CASH BOOK REGISTER */}
      {activeTab === "register" && (
        <div className="space-y-6">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">
                Mode-Wise Cash &amp; Collection Summary ({date})
              </CardTitle>
              <CardDescription>
                {summary.bills_count} completed bills totaling{" "}
                <span className="font-medium text-foreground">
                  {formatInr(summary.gross_sales)}
                </span>{" "}
                (Digital Net: {formatInr(netDigitalNonCash)}, Credit Balance:{" "}
                {formatInr(summary.credit_bills)})
              </CardDescription>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Head</TableHead>
                    <TableHead className="text-right">Cash</TableHead>
                    <TableHead className="text-right">UPI</TableHead>
                    <TableHead className="text-right">Card</TableHead>
                    <TableHead className="text-right">Bank</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <TableRow>
                    <TableCell className="font-medium">Opening Cash Balance</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatInr(summary.opening_cash)}
                    </TableCell>
                    <TableCell className="text-right text-muted-foreground">-</TableCell>
                    <TableCell className="text-right text-muted-foreground">-</TableCell>
                    <TableCell className="text-right text-muted-foreground">-</TableCell>
                    <TableCell className="text-right font-medium tabular-nums">
                      {formatInr(summary.opening_cash)}
                    </TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell className="font-medium text-emerald-700">
                      Counter Sales Collections (+)
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatInr(summary.cash_sales)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatInr(summary.upi_sales)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatInr(summary.card_sales)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatInr(summary.bank_sales)}
                    </TableCell>
                    <TableCell className="text-right font-medium tabular-nums">
                      {formatInr(
                        summary.cash_sales +
                          summary.upi_sales +
                          summary.card_sales +
                          summary.bank_sales
                      )}
                    </TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell className="text-emerald-700">
                      Customer Receipts &amp; PR Refunds (+)
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatInr(
                        summary.customer_receipts_cash + summary.purchase_return_cash
                      )}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatInr(
                        summary.customer_receipts_upi + summary.purchase_return_upi
                      )}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatInr(
                        summary.customer_receipts_card + summary.purchase_return_card
                      )}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatInr(
                        summary.customer_receipts_bank + summary.purchase_return_bank
                      )}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatInr(
                        summary.customer_receipts_cash +
                          summary.purchase_return_cash +
                          summary.customer_receipts_digital +
                          summary.purchase_return_digital
                      )}
                    </TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell className="text-rose-700">
                      Sales Refunds &amp; Cancellations (-)
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-rose-700">
                      -{formatInr(summary.sales_refunds_cash)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-rose-700">
                      -{formatInr(summary.sales_refunds_upi)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-rose-700">
                      -{formatInr(summary.sales_refunds_card)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-rose-700">
                      -{formatInr(summary.sales_refunds_bank)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-rose-700">
                      -{formatInr(summary.sales_refunds_cash + summary.sales_refunds_digital)}
                    </TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell className="text-rose-700">
                      Supplier Payments &amp; Expenses (-)
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-rose-700">
                      -{formatInr(summary.supplier_payments_cash + summary.cash_expenses)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-rose-700">
                      -{formatInr(summary.supplier_payments_upi + summary.expenses_upi)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-rose-700">
                      -{formatInr(summary.supplier_payments_card + summary.expenses_card)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-rose-700">
                      -{formatInr(summary.supplier_payments_bank + summary.expenses_bank)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-rose-700">
                      -
                      {formatInr(
                        summary.supplier_payments_cash +
                          summary.cash_expenses +
                          summary.supplier_payments_digital +
                          summary.digital_expenses
                      )}
                    </TableCell>
                  </TableRow>
                  <TableRow className="bg-muted/50 font-semibold">
                    <TableCell>Net Closing Balance</TableCell>
                    <TableCell className="text-right tabular-nums text-emerald-700">
                      {formatInr(summary.expected_closing_cash)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatInr(summary.net_upi)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatInr(summary.net_card)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatInr(summary.net_bank)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatInr(
                        summary.expected_closing_cash +
                          summary.net_upi +
                          summary.net_card +
                          summary.net_bank
                      )}
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="text-base">Itemized Cash Book Entries</CardTitle>
                <CardDescription>
                  Every bill receipt, return refund, party payment, and expense on {date}
                </CardDescription>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {["all", ...CASHBOOK_PAYMENT_MODES].map((m) => (
                  <Button
                    key={m}
                    type="button"
                    size="xs"
                    variant={modeFilter === m ? "default" : "outline"}
                    onClick={() => setModeFilter(m)}
                  >
                    {m === "all" ? "All Modes" : m}
                  </Button>
                ))}
              </div>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              {filteredEntries.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  No cash book transactions recorded for {date}.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Time</TableHead>
                      <TableHead>Category</TableHead>
                      <TableHead>Ref / Bill</TableHead>
                      <TableHead>Particulars</TableHead>
                      <TableHead>Mode</TableHead>
                      <TableHead className="text-right">Inflow (+)</TableHead>
                      <TableHead className="text-right">Outflow (-)</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredEntries.map((row) => (
                      <TableRow key={row.id}>
                        <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                          {row.time_label}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="font-normal">
                            {row.category}
                          </Badge>
                        </TableCell>
                        <TableCell className="font-mono text-xs">
                          {row.reference_no}
                        </TableCell>
                        <TableCell className="max-w-xs truncate text-sm">
                          {row.particulars}
                        </TableCell>
                        <TableCell className="text-xs">{row.payment_mode}</TableCell>
                        <TableCell className="text-right tabular-nums text-emerald-700 font-medium">
                          {row.inflow > 0 ? formatInr(row.inflow) : "-"}
                        </TableCell>
                        <TableCell className="text-right tabular-nums text-rose-700 font-medium">
                          {row.outflow > 0 ? formatInr(row.outflow) : "-"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 2: EXPENSES ENTRY */}
      {activeTab === "expenses" && (
        <div className="grid gap-6 lg:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Record Store Expense</CardTitle>
              <CardDescription>
                Deducts from Cash drawer or digital total on the expense date.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleExpenseSubmit} className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label htmlFor="exp-date">Date</Label>
                    <Input
                      id="exp-date"
                      type="date"
                      value={expDate}
                      onChange={(e) => setExpDate(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="exp-mode">Payment Mode</Label>
                    <select
                      id="exp-mode"
                      value={expMode}
                      onChange={(e) =>
                        setExpMode(e.target.value as ExpensePaymentMode)
                      }
                      className={SELECT_CLS}
                    >
                      {CASHBOOK_PAYMENT_MODES.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-1">
                  <Label htmlFor="exp-cat">Category</Label>
                  <select
                    id="exp-cat"
                    value={expCategory}
                    onChange={(e) =>
                      setExpCategory(e.target.value as ExpenseCategory)
                    }
                    className={SELECT_CLS}
                  >
                    {EXPENSE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <Label htmlFor="exp-amt">Amount (₹)</Label>
                  <Input
                    id="exp-amt"
                    type="number"
                    step="0.01"
                    min="0.01"
                    placeholder="0.00"
                    value={expAmount}
                    onChange={(e) => setExpAmount(e.target.value)}
                    required
                  />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="exp-paidto">Paid To</Label>
                  <Input
                    id="exp-paidto"
                    placeholder="Vendor / Staff / Landlord"
                    value={expPaidTo}
                    onChange={(e) => setExpPaidTo(e.target.value)}
                  />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="exp-ref">Voucher / Ref No.</Label>
                  <Input
                    id="exp-ref"
                    placeholder="Optional receipt no."
                    value={expRefNo}
                    onChange={(e) => setExpRefNo(e.target.value)}
                  />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="exp-notes">Notes</Label>
                  <Input
                    id="exp-notes"
                    placeholder="Details..."
                    value={expNotes}
                    onChange={(e) => setExpNotes(e.target.value)}
                  />
                </div>

                <Button type="submit" className="w-full" disabled={isPending}>
                  <Plus className="mr-1.5 size-4" />
                  {isPending ? "Saving..." : "Save Expense"}
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle className="text-base">Expenses on {date}</CardTitle>
              <CardDescription>
                Cash: {formatInr(summary.cash_expenses)} · Digital:{" "}
                {formatInr(summary.digital_expenses)}
              </CardDescription>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              {expenses.length === 0 ? (
                <p className="py-10 text-center text-sm text-muted-foreground">
                  No expenses recorded for {date}.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Category</TableHead>
                      <TableHead>Paid To</TableHead>
                      <TableHead>Mode</TableHead>
                      <TableHead>Notes</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                      {userRole === "owner" && <TableHead className="w-10" />}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {expenses.map((exp) => (
                      <TableRow key={exp.id}>
                        <TableCell className="font-medium">{exp.category}</TableCell>
                        <TableCell>{exp.paid_to || "-"}</TableCell>
                        <TableCell>
                          <Badge variant="outline">{exp.payment_mode}</Badge>
                        </TableCell>
                        <TableCell className="max-w-xs truncate text-xs text-muted-foreground">
                          {exp.reference_no ? `[${exp.reference_no}] ` : ""}
                          {exp.notes || "-"}
                        </TableCell>
                        <TableCell className="text-right font-medium tabular-nums text-rose-700">
                          {formatInr(exp.amount)}
                        </TableCell>
                        {userRole === "owner" && (
                          <TableCell>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              aria-label="Delete expense"
                              disabled={isPending}
                              onClick={() => handleDeleteExpense(exp.id)}
                            >
                              <Trash2 className="size-4 text-muted-foreground hover:text-rose-600" />
                            </Button>
                          </TableCell>
                        )}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 3: DAY-END CLOSING & HISTORY */}
      {activeTab === "closing" && (
        <div className="grid gap-6 lg:grid-cols-5">
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle className="flex items-center justify-between text-base">
                <span>Day-End Cash Reconciliation ({date})</span>
                {summary.is_closed && (
                  <Badge className="bg-emerald-600 text-white">Closed</Badge>
                )}
              </CardTitle>
              <CardDescription>
                Compare system expected cash against counted physical drawer cash.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCloseDay} className="space-y-4">
                <div className="rounded-md border bg-muted/30 p-3 text-sm space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Opening Cash</span>
                    <span className="font-medium tabular-nums">
                      {formatInr(parsedOpening)}
                    </span>
                  </div>
                  <div className="flex justify-between text-emerald-700">
                    <span>+ Cash Inflows (Sales &amp; Receipts)</span>
                    <span className="tabular-nums">
                      {formatInr(summary.cash_inflows)}
                    </span>
                  </div>
                  <div className="flex justify-between text-rose-700">
                    <span>- Cash Outflows (Refunds, Payments, Exp)</span>
                    <span className="tabular-nums">
                      {formatInr(summary.cash_outflows)}
                    </span>
                  </div>
                  <div className="flex justify-between border-t pt-1.5 font-semibold">
                    <span>Expected Closing Cash</span>
                    <span className="tabular-nums">
                      {formatInr(liveExpectedCash)}
                    </span>
                  </div>
                </div>

                <div className="space-y-1">
                  <Label htmlFor="closing-opening">
                    Opening Cash Balance (₹)
                  </Label>
                  <Input
                    id="closing-opening"
                    type="number"
                    step="0.01"
                    min="0"
                    disabled={!canSubmitClose}
                    value={openingCashInput}
                    onChange={(e) => {
                      setOpeningCashEdited(true);
                      setOpeningCashDraft(e.target.value);
                    }}
                  />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="closing-counted">
                    Physical Cash Counted (₹)
                  </Label>
                  <Input
                    id="closing-counted"
                    type="number"
                    step="0.01"
                    min="0"
                    disabled={!canSubmitClose}
                    value={physicalCashInput}
                    onChange={(e) => {
                      setPhysicalCashEdited(true);
                      setPhysicalCashDraft(e.target.value);
                    }}
                    required
                  />
                </div>

                <div
                  className={cn(
                    "flex items-center justify-between rounded-md border px-3 py-2 text-sm font-medium",
                    liveVariance === 0
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                      : liveVariance > 0
                        ? "border-blue-200 bg-blue-50 text-blue-800"
                        : "border-rose-200 bg-rose-50 text-rose-800"
                  )}
                >
                  <span>Cash Variance (Counted - Expected)</span>
                  <span className="tabular-nums">
                    {liveVariance === 0
                      ? "Matched (₹0.00)"
                      : `${liveVariance > 0 ? "+" : ""}${formatInr(liveVariance)} (${liveVariance > 0 ? "Excess" : "Short"})`}
                  </span>
                </div>

                <div className="space-y-1">
                  <Label htmlFor="closing-notes">Closing Notes</Label>
                  <Input
                    id="closing-notes"
                    placeholder="Cash handover / variance explanation..."
                    disabled={!canSubmitClose}
                    value={closingNotes}
                    onChange={(e) => {
                      setClosingNotesEdited(true);
                      setClosingNotesDraft(e.target.value);
                    }}
                  />
                </div>

                {!canCloseDay ? (
                  <p className="text-xs text-muted-foreground">
                    Only owners and pharmacists can finalize day-end closing.
                  </p>
                ) : summary.is_closed && userRole !== "owner" ? (
                  <p className="text-xs text-amber-700">
                    This day is locked. Only the store owner can update a closed day.
                  </p>
                ) : (
                  <Button type="submit" className="w-full" disabled={isPending}>
                    <CheckCircle2 className="mr-1.5 size-4" />
                    {isPending
                      ? "Saving Closing..."
                      : summary.is_closed
                        ? "Update Day Closing"
                        : "Close Day & Lock Cash"}
                  </Button>
                )}
              </form>
            </CardContent>
          </Card>

          <Card className="lg:col-span-3">
            <CardHeader>
              <CardTitle className="text-base">Recent Day Closings</CardTitle>
              <CardDescription>
                Last 30 closed days with cash drawer variance tracking.
              </CardDescription>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              {recentClosings.length === 0 ? (
                <p className="py-10 text-center text-sm text-muted-foreground">
                  No days have been closed yet.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead className="text-right">Opening</TableHead>
                      <TableHead className="text-right">Cash Sales</TableHead>
                      <TableHead className="text-right">Digital Sales</TableHead>
                      <TableHead className="text-right">Expected</TableHead>
                      <TableHead className="text-right">Counted</TableHead>
                      <TableHead className="text-right">Variance</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {recentClosings.map((c) => (
                      <TableRow
                        key={c.id}
                        className="cursor-pointer hover:bg-muted/40"
                        onClick={() => navigateDate(c.closing_date)}
                      >
                        <TableCell className="font-medium">
                          {c.closing_date}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatInr(c.opening_cash)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatInr(c.cash_sales)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatInr(c.upi_sales + c.card_sales + c.bank_sales)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatInr(c.expected_closing_cash)}
                        </TableCell>
                        <TableCell className="text-right font-medium tabular-nums">
                          {formatInr(c.physical_cash_counted)}
                        </TableCell>
                        <TableCell
                          className={cn(
                            "text-right tabular-nums font-medium",
                            c.cash_variance === 0
                              ? "text-emerald-700"
                              : c.cash_variance > 0
                                ? "text-blue-700"
                                : "text-rose-700"
                          )}
                        >
                          {c.cash_variance > 0 ? "+" : ""}
                          {formatInr(c.cash_variance)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
