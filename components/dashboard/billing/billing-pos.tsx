"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRightLeft,
  CheckCircle2,
  FileText,
  Loader2,
  Printer,
  RotateCcw,
  Save,
  Search,
  Trash2,
} from "lucide-react";
import {
  amendBillAction,
  createBillAction,
  getAlternativesForBillingAction,
} from "@/app/dashboard/billing/actions";
import { AlternativesPanel } from "@/components/dashboard/billing/alternatives-panel";
import { BillsTable } from "@/components/dashboard/billing/bills-table";
import { Badge } from "@/components/ui/badge";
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
import type {
  AmendSeedData,
  BillingCustomerOption,
  BillingDoctorOption,
  BillListRow,
} from "@/lib/dashboard/billing-queries";
import { formatInr } from "@/lib/dashboard/ledger-utils";
import { cn } from "@/lib/utils";
import {
  BILL_PAYMENT_MODES,
  type BillingProductOption,
  previewLineFefo,
} from "@/lib/validations/billing";
import { round2 } from "@/lib/validations/purchase";
import type { ProductAlternative, SalePaymentMode } from "@/types";

interface CartLine {
  rowId: string;
  productId: string;
  strips: number;
  tabs: number;
}

const SCHEDULE_BADGE: Record<string, string> = {
  OTC: "bg-emerald-100 text-emerald-800",
  H: "bg-amber-100 text-amber-800",
  H1: "bg-orange-100 text-orange-800",
  X: "bg-red-100 text-red-800",
};

export function BillingPos({
  products,
  customers,
  doctors,
  recentBills,
  amendSeed,
}: {
  products: BillingProductOption[];
  customers: BillingCustomerOption[];
  doctors: BillingDoctorOption[];
  recentBills: BillListRow[];
  amendSeed?: AmendSeedData | null;
}) {
  const router = useRouter();
  const [extraProducts, setExtraProducts] = useState<
    Record<string, BillingProductOption>
  >({});
  const productMap = useMemo(() => {
    const map = new Map(products.map((p) => [p.id, p]));
    for (const [id, extra] of Object.entries(extraProducts)) {
      if (!map.has(id)) map.set(id, extra);
    }
    return map;
  }, [products, extraProducts]);

  // Form state (seeded when amending)
  const [customerId, setCustomerId] = useState<string>(
    amendSeed?.customerId ?? ""
  );
  const [doctorId, setDoctorId] = useState<string>(amendSeed?.doctorId ?? "");
  const [paymentMode, setPaymentMode] = useState<SalePaymentMode>(
    amendSeed?.paymentMode ?? "Cash"
  );
  const [discountPercent, setDiscountPercent] = useState<number>(
    amendSeed?.discountPercent ?? 0
  );
  const [notes, setNotes] = useState<string>(amendSeed?.notes ?? "");
  const [amendReason, setAmendReason] = useState<string>("Bill correction");
  const [cart, setCart] = useState<CartLine[]>(() =>
    amendSeed
      ? amendSeed.items.map((item, idx) => ({
          rowId: `amend-${idx}-${item.product_id}`,
          productId: item.product_id,
          strips: item.strips,
          tabs: item.tabs,
        }))
      : []
  );

  // Highlighted row & F4 Same-Salt Alternatives side panel state
  const [highlightedRowId, setHighlightedRowId] = useState<string | null>(() =>
    amendSeed && amendSeed.items.length > 0
      ? `amend-0-${amendSeed.items[0].product_id}`
      : null
  );
  const [altPanelOpen, setAltPanelOpen] = useState(false);
  const [altTargetRowId, setAltTargetRowId] = useState<string | null>(null);
  const [altLoading, setAltLoading] = useState(false);
  const [altError, setAltError] = useState<string | null>(null);
  const [alternatives, setAlternatives] = useState<ProductAlternative[]>([]);
  const [selectedAltIdx, setSelectedAltIdx] = useState(0);

  // Manual override tracking for Cash Received (preserve partial payments when amending)
  const [cashEditedManually, setCashEditedManually] = useState<boolean>(
    Boolean(
      amendSeed &&
        amendSeed.paymentMode !== "Credit" &&
        amendSeed.paidAmount < amendSeed.totalAmount
    )
  );
  const [cashReceivedInput, setCashReceivedInput] = useState<number>(
    amendSeed?.paidAmount ?? 0
  );

  // Search autocomplete state
  const [searchTerm, setSearchTerm] = useState("");
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [highlightedIdx, setHighlightedIdx] = useState(0);

  // Feedback & save status
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastSaved, setLastSaved] = useState<{
    saleId: string;
    billNo: string;
    totalAmount: number;
  } | null>(null);

  // Refs for keyboard-first navigation
  const searchInputRef = useRef<HTMLInputElement>(null);
  const stripInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const rowCounterRef = useRef(0);
  const pendingFocusRowIdRef = useRef<string | null>(null);

  // Filtered product matches
  const searchMatches = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return products.slice(0, 10);
    const words = q.split(/\s+/).filter(Boolean);
    return products
      .filter((p) => {
        const hay = `${p.name} ${p.company} ${p.composition} ${p.rack}`.toLowerCase();
        return words.every((w) => hay.includes(w));
      })
      .slice(0, 12);
  }, [products, searchTerm]);

  // Compute live FEFO preview and totals
  const linePreviews = useMemo(() => {
    return cart.map((line) => {
      const prod = productMap.get(line.productId);
      if (!prod) return null;
      return previewLineFefo(prod, line.strips, line.tabs, discountPercent);
    });
  }, [cart, productMap, discountPercent]);

  const summary = useMemo(() => {
    let subtotal = 0;
    let discountAmount = 0;
    let taxableAmount = 0;
    let gstAmount = 0;
    let hasShortfall = false;

    for (const prev of linePreviews) {
      if (!prev) continue;
      subtotal = round2(subtotal + prev.grossAmount);
      discountAmount = round2(discountAmount + prev.discountAmount);
      taxableAmount = round2(taxableAmount + prev.taxableAmount);
      gstAmount = round2(gstAmount + prev.gstAmount);
      if (prev.shortfallUnits > 0) hasShortfall = true;
    }

    const billTotal = round2(taxableAmount + gstAmount);
    return {
      subtotal,
      discountAmount,
      taxableAmount,
      gstAmount,
      billTotal,
      hasShortfall,
    };
  }, [linePreviews]);

  // Derived cash received unless manually edited
  const effectiveCashReceived = cashEditedManually
    ? cashReceivedInput
    : paymentMode === "Credit"
      ? 0
      : summary.billTotal;

  const balanceDiff = round2(effectiveCashReceived - summary.billTotal);

  const activeRowId = useMemo(() => {
    if (cart.length === 0) return null;
    if (highlightedRowId && cart.some((r) => r.rowId === highlightedRowId)) {
      return highlightedRowId;
    }
    return cart[cart.length - 1]?.rowId ?? null;
  }, [cart, highlightedRowId]);

  const altSourceContext = useMemo(() => {
    const targetId = altTargetRowId ?? activeRowId;
    if (!targetId) {
      return {
        product: null,
        pricePerTablet: null,
        neededUnits: 0,
      };
    }
    const idx = cart.findIndex((c) => c.rowId === targetId);
    if (idx === -1) {
      return { product: null, pricePerTablet: null, neededUnits: 0 };
    }
    const line = cart[idx];
    const prod = productMap.get(line.productId) ?? null;
    const prev = linePreviews[idx];
    const mrp = prev?.displayMrp ?? prod?.batches[0]?.mrp ?? 0;
    const pricePerTablet =
      prod && prod.pack_size > 0 && mrp > 0
        ? round2(mrp / prod.pack_size)
        : null;
    const neededUnits = prod
      ? line.strips * prod.pack_size + line.tabs
      : 0;
    return {
      product: prod,
      pricePerTablet,
      neededUnits,
    };
  }, [activeRowId, altTargetRowId, cart, linePreviews, productMap]);

  // Focus Strip input after adding a new row
  useEffect(() => {
    const targetId = pendingFocusRowIdRef.current;
    if (!targetId) return;
    pendingFocusRowIdRef.current = null;
    const el = stripInputRefs.current[targetId];
    if (el) {
      el.focus();
      el.select();
    }
  }, [cart]);

  // Auto-focus product search on initial mount
  useEffect(() => {
    searchInputRef.current?.focus();
  }, []);

  const addProductToCart = useCallback(
    (prod: BillingProductOption) => {
      setError(null);
      const existing = cart.find((c) => c.productId === prod.id);
      if (existing) {
        setCart((prev) =>
          prev.map((c) =>
            c.rowId === existing.rowId ? { ...c, strips: c.strips + 1 } : c
          )
        );
        setHighlightedRowId(existing.rowId);
        pendingFocusRowIdRef.current = existing.rowId;
      } else {
        rowCounterRef.current += 1;
        const newRowId = `row-${rowCounterRef.current}`;
        setCart((prev) => [
          ...prev,
          { rowId: newRowId, productId: prod.id, strips: 1, tabs: 0 },
        ]);
        setHighlightedRowId(newRowId);
        pendingFocusRowIdRef.current = newRowId;
      }
      setSearchTerm("");
      setDropdownOpen(false);
      setHighlightedIdx(0);
    },
    [cart]
  );

  const openAlternativesForRow = useCallback(
    async (rowId?: string | null) => {
      const resolvedRowId = rowId ?? activeRowId;
      if (!resolvedRowId) {
        setError(
          "Add or highlight a cart row first, then press F4 for same-salt alternatives."
        );
        return;
      }
      const line = cart.find((c) => c.rowId === resolvedRowId);
      if (!line) return;

      setError(null);
      setAltError(null);
      setHighlightedRowId(resolvedRowId);
      setAltTargetRowId(resolvedRowId);
      setAltPanelOpen(true);
      setAltLoading(true);
      setAlternatives([]);
      setSelectedAltIdx(0);

      const res = await getAlternativesForBillingAction(line.productId);
      setAltLoading(false);

      if (!res.ok) {
        setAltError(res.error ?? "Failed loading alternatives.");
        return;
      }

      if (res.billingOptions.length > 0) {
        setExtraProducts((prev) => {
          const next = { ...prev };
          for (const opt of res.billingOptions) {
            next[opt.id] = opt;
          }
          return next;
        });
      }

      setAlternatives(res.alternatives);
      setSelectedAltIdx(0);
    },
    [activeRowId, cart]
  );

  const closeAlternativesPanel = useCallback(() => {
    const returnRowId = altTargetRowId ?? activeRowId;
    setAltPanelOpen(false);
    setAltError(null);
    setTimeout(() => {
      if (returnRowId && stripInputRefs.current[returnRowId]) {
        stripInputRefs.current[returnRowId]?.focus();
        stripInputRefs.current[returnRowId]?.select();
      } else {
        searchInputRef.current?.focus();
      }
    }, 0);
  }, [activeRowId, altTargetRowId]);

  const handleReplaceWithAlternative = useCallback(
    (alt: ProductAlternative) => {
      const targetRowId = altTargetRowId ?? activeRowId;
      if (!targetRowId) return;

      if (alt.total_available_stock <= 0) {
        setAltError(
          `"${alt.name}" has 0 non-expired units in stock. Select an in-stock alternative.`
        );
        return;
      }

      const targetLine = cart.find((r) => r.rowId === targetRowId);
      if (!targetLine) {
        setAltPanelOpen(false);
        return;
      }

      const duplicateRow = cart.find(
        (r) => r.rowId !== targetRowId && r.productId === alt.id
      );

      let nextFocusRowId = targetRowId;
      if (duplicateRow) {
        setCart((prev) =>
          prev
            .map((r) =>
              r.rowId === duplicateRow.rowId
                ? {
                    ...r,
                    strips: r.strips + targetLine.strips,
                    tabs: r.tabs + targetLine.tabs,
                  }
                : r
            )
            .filter((r) => r.rowId !== targetRowId)
        );
        nextFocusRowId = duplicateRow.rowId;
      } else {
        setCart((prev) =>
          prev.map((r) =>
            r.rowId === targetRowId ? { ...r, productId: alt.id } : r
          )
        );
      }

      setError(null);
      setAltError(null);
      setHighlightedRowId(nextFocusRowId);
      setAltPanelOpen(false);
      pendingFocusRowIdRef.current = nextFocusRowId;
    },
    [activeRowId, altTargetRowId, cart]
  );

  const handleNewBill = useCallback(() => {
    if (amendSeed) {
      router.push("/dashboard/billing");
      return;
    }
    setCustomerId("");
    setDoctorId("");
    setPaymentMode("Cash");
    setDiscountPercent(0);
    setNotes("");
    setCart([]);
    setHighlightedRowId(null);
    setAltPanelOpen(false);
    setCashEditedManually(false);
    setCashReceivedInput(0);
    setError(null);
    setSearchTerm("");
    setDropdownOpen(false);
    setTimeout(() => {
      searchInputRef.current?.focus();
    }, 0);
  }, [amendSeed, router]);

  const handleSaveBill = useCallback(async () => {
    if (saving) return;
    setError(null);

    if (cart.length === 0) {
      setError("Add at least one medicine before saving the bill.");
      searchInputRef.current?.focus();
      return;
    }

    const paidForRpc = Math.min(
      Math.max(0, round2(effectiveCashReceived)),
      summary.billTotal
    );

    if (
      !customerId &&
      (paymentMode === "Credit" || paidForRpc < summary.billTotal)
    ) {
      setError(
        "Select a patient/customer for credit or partial-payment bills."
      );
      return;
    }

    const payload = {
      customer_id: customerId || null,
      doctor_id: doctorId || null,
      payment_mode: paymentMode,
      discount_percent: discountPercent,
      paid_amount: paidForRpc,
      notes,
      items: cart.map((c) => ({
        product_id: c.productId,
        strips: Math.max(0, Math.floor(Number(c.strips) || 0)),
        tabs: Math.max(0, Math.floor(Number(c.tabs) || 0)),
      })),
    };

    setSaving(true);
    const res = amendSeed
      ? await amendBillAction(amendSeed.saleId, amendReason, payload)
      : await createBillAction(payload);
    setSaving(false);

    if (!res.ok) {
      setError(res.error ?? "Failed to save bill.");
      return;
    }

    if (res.saleId) {
      setLastSaved({
        saleId: res.saleId,
        billNo: res.billNo ?? "",
        totalAmount: res.totalAmount ?? summary.billTotal,
      });
    }

    // Clear cart & reset for next patient (or exit amend mode)
    if (amendSeed) {
      router.push(
        res.saleId ? `/dashboard/bills/${res.saleId}` : "/dashboard/bills"
      );
      router.refresh();
      return;
    }

    setCustomerId("");
    setDoctorId("");
    setPaymentMode("Cash");
    setDiscountPercent(0);
    setNotes("");
    setCart([]);
    setCashEditedManually(false);
    setCashReceivedInput(0);
    setSearchTerm("");
    router.refresh();
    setTimeout(() => {
      searchInputRef.current?.focus();
    }, 0);
  }, [
    amendReason,
    amendSeed,
    cart,
    customerId,
    discountPercent,
    doctorId,
    effectiveCashReceived,
    notes,
    paymentMode,
    router,
    saving,
    summary.billTotal,
  ]);

  const handlePrint = useCallback(
    (format: "80mm" | "a4") => {
      const targetId =
        lastSaved?.saleId ??
        recentBills.find((b) => b.status === "completed")?.id;
      if (!targetId) {
        setError("Save a bill first before printing.");
        return;
      }
      window.open(
        `/dashboard/bills/${targetId}/print?format=${format}&autoprint=1`,
        "_blank",
        "noopener,noreferrer"
      );
    },
    [lastSaved, recentBills]
  );

  // Global F-keys: F2 Save, F4 Same-Salt Alternatives, F6 New Bill, F8 Print 80mm, F9 Print A4
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (altPanelOpen) {
        if (e.key === "ArrowDown") {
          e.preventDefault();
          e.stopPropagation();
          setSelectedAltIdx((prev) =>
            alternatives.length === 0 ? 0 : (prev + 1) % alternatives.length
          );
          return;
        }
        if (e.key === "ArrowUp") {
          e.preventDefault();
          e.stopPropagation();
          setSelectedAltIdx((prev) =>
            alternatives.length === 0
              ? 0
              : (prev - 1 + alternatives.length) % alternatives.length
          );
          return;
        }
        if (e.key === "Enter") {
          e.preventDefault();
          e.stopPropagation();
          const chosen = alternatives[selectedAltIdx];
          if (chosen) {
            handleReplaceWithAlternative(chosen);
          }
          return;
        }
        if (e.key === "Escape" || e.key === "F4") {
          e.preventDefault();
          e.stopPropagation();
          closeAlternativesPanel();
          return;
        }
      }

      if (e.key === "F2") {
        e.preventDefault();
        void handleSaveBill();
      } else if (e.key === "F4") {
        e.preventDefault();
        void openAlternativesForRow();
      } else if (e.key === "F6") {
        e.preventDefault();
        handleNewBill();
      } else if (e.key === "F8") {
        e.preventDefault();
        handlePrint("80mm");
      } else if (e.key === "F9") {
        e.preventDefault();
        handlePrint("a4");
      }
    }
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [
    altPanelOpen,
    alternatives,
    closeAlternativesPanel,
    handleNewBill,
    handlePrint,
    handleReplaceWithAlternative,
    handleSaveBill,
    openAlternativesForRow,
    selectedAltIdx,
  ]);

  function handleSearchKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setDropdownOpen(true);
      setHighlightedIdx((prev) =>
        searchMatches.length === 0 ? 0 : (prev + 1) % searchMatches.length
      );
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setDropdownOpen(true);
      setHighlightedIdx((prev) =>
        searchMatches.length === 0
          ? 0
          : (prev - 1 + searchMatches.length) % searchMatches.length
      );
    } else if (e.key === "Enter") {
      e.preventDefault();
      const chosen =
        searchMatches[highlightedIdx] ?? searchMatches[0] ?? undefined;
      if (chosen) {
        addProductToCart(chosen);
      }
    } else if (e.key === "Escape") {
      setDropdownOpen(false);
    }
  }

  function handleQuantityKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") {
      e.preventDefault();
      searchInputRef.current?.focus();
    }
  }

  const selectClassName =
    "h-8 w-full rounded-lg border border-input bg-background px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

  return (
    <div className="space-y-5">
      {/* Shortcut Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-background px-3 py-2 text-xs text-muted-foreground">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span>
            <kbd className="rounded border bg-muted px-1.5 py-0.5 font-mono text-[11px] text-foreground">
              Enter
            </kbd>{" "}
            Add / Next Item
          </span>
          <span>
            <kbd className="rounded border bg-muted px-1.5 py-0.5 font-mono text-[11px] text-foreground">
              Tab
            </kbd>{" "}
            Move Fields
          </span>
          <span>
            <kbd className="rounded border bg-muted px-1.5 py-0.5 font-mono text-[11px] text-foreground">
              F2
            </kbd>{" "}
            Save Bill
          </span>
          <span>
            <kbd className="rounded border bg-muted px-1.5 py-0.5 font-mono text-[11px] text-foreground">
              F4
            </kbd>{" "}
            Alternatives
          </span>
          <span>
            <kbd className="rounded border bg-muted px-1.5 py-0.5 font-mono text-[11px] text-foreground">
              F6
            </kbd>{" "}
            New Bill
          </span>
          <span>
            <kbd className="rounded border bg-muted px-1.5 py-0.5 font-mono text-[11px] text-foreground">
              F8
            </kbd>{" "}
            Print 80mm
          </span>
          <span>
            <kbd className="rounded border bg-muted px-1.5 py-0.5 font-mono text-[11px] text-foreground">
              F9
            </kbd>{" "}
            Print A4
          </span>
        </div>

        <Link
          href="/dashboard/bills"
          className="font-medium text-emerald-700 hover:underline"
        >
          View All Bills →
        </Link>
      </div>

      {/* Amend mode banner */}
      {amendSeed && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm text-amber-950">
          <div className="space-y-0.5">
            <p className="font-semibold">
              Amending Bill <span className="font-mono">{amendSeed.billNo}</span>
            </p>
            <p className="text-xs text-amber-800">
              Saving will reverse stock from {amendSeed.billNo} and issue a
              replacement bill atomically.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Input
              value={amendReason}
              onChange={(e) => setAmendReason(e.target.value)}
              placeholder="Amendment reason"
              className="h-8 w-48 bg-white text-xs"
            />
            <Link
              href="/dashboard/billing"
              className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
            >
              Cancel Amend
            </Link>
          </div>
        </div>
      )}

      {/* Alerts */}
      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-2.5 text-sm text-destructive"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {lastSaved && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-950">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="size-4 shrink-0 text-emerald-600" />
            <span>
              Bill <strong className="font-mono">{lastSaved.billNo}</strong>{" "}
              saved ({formatInr(lastSaved.totalAmount)})
            </span>
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 gap-1 bg-white text-xs"
              onClick={() => handlePrint("80mm")}
            >
              <Printer className="size-3.5" />
              Print 80mm (F8)
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 gap-1 bg-white text-xs"
              onClick={() => handlePrint("a4")}
            >
              <FileText className="size-3.5" />
              Print A4 (F9)
            </Button>
            <Link
              href={`/dashboard/bills/${lastSaved.saleId}`}
              className={cn(
                buttonVariants({ variant: "ghost", size: "sm" }),
                "h-7 text-xs"
              )}
            >
              View Bill
            </Link>
          </div>
        </div>
      )}

      {/* Patient, Doctor, Payment Mode */}
      <div className="grid gap-3 rounded-lg border bg-background p-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="space-y-1">
          <Label htmlFor="pos_customer" className="text-xs">
            Patient / Customer
          </Label>
          <select
            id="pos_customer"
            className={selectClassName}
            value={customerId}
            onChange={(e) => setCustomerId(e.target.value)}
          >
            <option value="">Walk-in Customer</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
                {c.mobile ? ` (${c.mobile})` : ""}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <Label htmlFor="pos_doctor" className="text-xs">
            Prescribing Doctor
          </Label>
          <select
            id="pos_doctor"
            className={selectClassName}
            value={doctorId}
            onChange={(e) => setDoctorId(e.target.value)}
          >
            <option value="">Self / None</option>
            {doctors.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
                {d.registration_no ? ` (${d.registration_no})` : ""}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <Label htmlFor="pos_payment_mode" className="text-xs">
            Payment Mode
          </Label>
          <select
            id="pos_payment_mode"
            className={selectClassName}
            value={paymentMode}
            onChange={(e) => {
              const mode = e.target.value as SalePaymentMode;
              setPaymentMode(mode);
              setCashEditedManually(false);
            }}
          >
            {BILL_PAYMENT_MODES.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Product Search (Enter adds a row) */}
      <div className="relative">
        <div className="relative">
          <Search className="absolute top-2.5 left-3 size-4 text-muted-foreground" />
          <Input
            ref={searchInputRef}
            value={searchTerm}
            onFocus={() => setDropdownOpen(true)}
            onBlur={() => setTimeout(() => setDropdownOpen(false), 150)}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setDropdownOpen(true);
              setHighlightedIdx(0);
            }}
            onKeyDown={handleSearchKeyDown}
            placeholder="Search medicine by name, company, salt composition, or rack… (Press Enter to add)"
            className="h-10 bg-background pl-9 pr-24 text-sm shadow-sm"
            aria-label="Search medicine to bill"
          />
          <span className="pointer-events-none absolute top-2.5 right-3 text-xs text-muted-foreground">
            Enter to add
          </span>
        </div>

        {dropdownOpen && (
          <div className="absolute z-30 mt-1 max-h-72 w-full overflow-y-auto rounded-lg border bg-popover shadow-lg">
            {searchMatches.length === 0 ? (
              <div className="p-4 text-center text-xs text-muted-foreground">
                No medicines match &quot;{searchTerm}&quot;.
              </div>
            ) : (
              searchMatches.map((prod, idx) => {
                const isSelected = idx === highlightedIdx;
                const firstMrp = prod.batches[0]?.mrp ?? 0;
                return (
                  <button
                    key={prod.id}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      addProductToCart(prod);
                    }}
                    className={cn(
                      "flex w-full items-center justify-between gap-3 border-b border-border/50 px-3.5 py-2 text-left text-xs last:border-b-0",
                      isSelected ? "bg-emerald-50" : "hover:bg-accent"
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate font-semibold text-foreground">
                          {prod.name}
                        </span>
                        <Badge
                          variant="secondary"
                          className={cn(
                            "text-[10px] px-1.5 py-0",
                            SCHEDULE_BADGE[prod.schedule] ?? ""
                          )}
                        >
                          {prod.schedule}
                        </Badge>
                        {prod.rack && (
                          <span className="font-mono text-[10px] text-muted-foreground">
                            Rack {prod.rack}
                          </span>
                        )}
                      </div>
                      <p className="truncate text-[11px] text-muted-foreground">
                        {prod.composition || prod.company || "—"}
                      </p>
                    </div>

                    <div className="shrink-0 text-right tabular-nums">
                      <div className="font-semibold text-foreground">
                        {firstMrp > 0 ? `${formatInr(firstMrp)}` : "No batch"}
                        <span className="ml-1 font-normal text-muted-foreground">
                          / {prod.pack_size} {prod.unit}
                        </span>
                      </div>
                      <div
                        className={cn(
                          "text-[11px]",
                          prod.available_units > 0
                            ? "text-emerald-700"
                            : "text-destructive"
                        )}
                      >
                        {prod.available_units > 0
                          ? `Stock: ${prod.available_units} units`
                          : prod.expired_units > 0
                            ? `Expired only (${prod.expired_units})`
                            : "Out of stock"}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* Cart Table: Product | Pack | Strip | Tab | MRP | Amount */}
      <div className="rounded-lg border bg-background">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Product</TableHead>
              <TableHead>Pack</TableHead>
              <TableHead className="w-24">Strip</TableHead>
              <TableHead className="w-24">Tab</TableHead>
              <TableHead className="text-right">MRP</TableHead>
              <TableHead className="text-right">Amount</TableHead>
              <TableHead className="w-10" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {cart.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={7}
                  className="py-10 text-center text-sm text-muted-foreground"
                >
                  Search a medicine above and press <strong>Enter</strong> to
                  add a billing row.
                </TableCell>
              </TableRow>
            ) : (
              cart.map((line, index) => {
                const prod = productMap.get(line.productId);
                const prev = linePreviews[index];
                if (!prod || !prev) return null;
                const isRowActive = line.rowId === activeRowId;

                return (
                  <TableRow
                    key={line.rowId}
                    onClick={() => setHighlightedRowId(line.rowId)}
                    className={cn(
                      "cursor-pointer transition-colors",
                      isRowActive &&
                        "bg-emerald-50/50 ring-1 ring-inset ring-emerald-200"
                    )}
                  >
                    <TableCell>
                      <div className="flex items-center gap-1.5">
                        <span className="font-medium text-foreground">
                          {prod.name}
                        </span>
                        <Badge
                          variant="secondary"
                          className={cn(
                            "text-[10px] px-1.5 py-0",
                            SCHEDULE_BADGE[prod.schedule] ?? ""
                          )}
                        >
                          {prod.schedule}
                        </Badge>
                      </div>
                      <div className="mt-0.5 text-[11px] text-muted-foreground">
                        {prev.splits.length > 0 ? (
                          <span>
                            FEFO:{" "}
                            {prev.splits
                              .map(
                                (s) =>
                                  `${s.batch_no} (${s.qty}u · Exp ${s.expiry_date.slice(0, 7)})`
                              )
                              .join(" + ")}
                          </span>
                        ) : (
                          <span>GST {prod.gst_percent}%</span>
                        )}
                        {prev.shortfallUnits > 0 && (
                          <span className="ml-2 font-medium text-destructive">
                            Short by {prev.shortfallUnits} units
                            {prod.expired_units > 0
                              ? ` (${prod.expired_units} expired blocked)`
                              : ""}
                          </span>
                        )}
                      </div>
                    </TableCell>

                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                      {prod.pack_size} {prod.unit}
                    </TableCell>

                    <TableCell>
                      <Input
                        ref={(el) => {
                          stripInputRefs.current[line.rowId] = el;
                        }}
                        type="number"
                        min={0}
                        value={line.strips}
                        onFocus={(e) => {
                          setHighlightedRowId(line.rowId);
                          e.currentTarget.select();
                        }}
                        onKeyDown={handleQuantityKeyDown}
                        onChange={(e) => {
                          const val = Math.max(
                            0,
                            Math.floor(Number(e.target.value) || 0)
                          );
                          setCart((rows) =>
                            rows.map((r) =>
                              r.rowId === line.rowId ? { ...r, strips: val } : r
                            )
                          );
                        }}
                        className="h-8 w-20 text-right tabular-nums"
                        aria-label={`${prod.name} strips`}
                      />
                    </TableCell>

                    <TableCell>
                      <Input
                        type="number"
                        min={0}
                        value={line.tabs}
                        onFocus={(e) => {
                          setHighlightedRowId(line.rowId);
                          e.currentTarget.select();
                        }}
                        onKeyDown={handleQuantityKeyDown}
                        onChange={(e) => {
                          const val = Math.max(
                            0,
                            Math.floor(Number(e.target.value) || 0)
                          );
                          setCart((rows) =>
                            rows.map((r) =>
                              r.rowId === line.rowId ? { ...r, tabs: val } : r
                            )
                          );
                        }}
                        className="h-8 w-20 text-right tabular-nums"
                        aria-label={`${prod.name} tablets`}
                      />
                    </TableCell>

                    <TableCell className="text-right text-xs tabular-nums">
                      {prev.displayMrp > 0 ? formatInr(prev.displayMrp) : "—"}
                    </TableCell>

                    <TableCell className="text-right text-sm font-semibold tabular-nums">
                      {formatInr(prev.lineTotal)}
                    </TableCell>

                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="xs"
                          tabIndex={-1}
                          className="h-7 gap-1 px-1.5 text-[11px] text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800"
                          onClick={(e) => {
                            e.stopPropagation();
                            void openAlternativesForRow(line.rowId);
                          }}
                          title="Same-salt alternatives (F4)"
                        >
                          <ArrowRightLeft className="size-3" />
                          <span className="hidden sm:inline">Alt</span>
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          tabIndex={-1}
                          className="text-destructive hover:text-destructive"
                          onClick={(e) => {
                            e.stopPropagation();
                            setCart((rows) =>
                              rows.filter((r) => r.rowId !== line.rowId)
                            );
                          }}
                          title="Remove row"
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      {/* Totals & Actions */}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="flex flex-col justify-between gap-4 rounded-lg border bg-background p-4 lg:col-span-2">
          <div className="space-y-1.5">
            <Label htmlFor="pos_notes" className="text-xs">
              Bill Notes (Optional)
            </Label>
            <Input
              id="pos_notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional prescription / counter remarks"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              disabled={saving || cart.length === 0}
              onClick={() => void handleSaveBill()}
              className="gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700"
            >
              {saving ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Save className="size-4" />
              )}
              {amendSeed ? "Save Amendment (F2)" : "Save Bill (F2)"}
            </Button>

            <Button
              type="button"
              variant="outline"
              onClick={() => handlePrint("80mm")}
              className="gap-1.5"
            >
              <Printer className="size-4" />
              Print 80mm (F8)
            </Button>

            <Button
              type="button"
              variant="outline"
              onClick={() => handlePrint("a4")}
              className="gap-1.5"
            >
              <FileText className="size-4" />
              Print A4 (F9)
            </Button>

            <Button
              type="button"
              variant="outline"
              disabled={cart.length === 0}
              onClick={() => void openAlternativesForRow()}
              className="gap-1.5"
            >
              <ArrowRightLeft className="size-4" />
              Alternatives (F4)
            </Button>

            <Button
              type="button"
              variant="ghost"
              onClick={handleNewBill}
              className="gap-1.5"
            >
              <RotateCcw className="size-4" />
              New Bill (F6)
            </Button>
          </div>
        </div>

        {/* Summary panel: Value of Goods, Discount %, GST, Bill Total, Cash Received, Balance */}
        <div className="space-y-2.5 rounded-lg border bg-background p-4 text-sm">
          <div className="flex items-center justify-between text-muted-foreground">
            <span>Value of Goods</span>
            <span className="font-medium tabular-nums text-foreground">
              {formatInr(summary.subtotal)}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="pos_discount" className="text-muted-foreground">
              Discount %
            </Label>
            <div className="flex items-center gap-2">
              <Input
                id="pos_discount"
                type="number"
                step="0.5"
                min={0}
                max={100}
                value={discountPercent}
                onFocus={(e) => e.currentTarget.select()}
                onChange={(e) =>
                  setDiscountPercent(
                    Math.min(100, Math.max(0, Number(e.target.value) || 0))
                  )
                }
                className="h-7 w-20 text-right text-xs tabular-nums"
              />
              <span className="w-20 text-right text-xs text-muted-foreground tabular-nums">
                -{formatInr(summary.discountAmount)}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>GST (Incl. · Taxable {formatInr(summary.taxableAmount)})</span>
            <span className="tabular-nums">{formatInr(summary.gstAmount)}</span>
          </div>

          <div className="flex items-center justify-between border-t pt-2 text-lg font-bold">
            <span>Bill Total</span>
            <span className="tabular-nums text-emerald-700">
              {formatInr(summary.billTotal)}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <Label htmlFor="pos_cash" className="text-muted-foreground">
              Cash Received (₹)
            </Label>
            <Input
              id="pos_cash"
              type="number"
              step="0.01"
              min={0}
              value={effectiveCashReceived}
              onFocus={(e) => e.currentTarget.select()}
              onChange={(e) => {
                setCashEditedManually(true);
                setCashReceivedInput(Math.max(0, Number(e.target.value) || 0));
              }}
              className="h-8 w-28 text-right font-semibold tabular-nums"
            />
          </div>

          <div className="flex items-center justify-between border-t pt-2 text-sm">
            <span className="text-muted-foreground">Balance</span>
            {balanceDiff > 0 ? (
              <span className="font-semibold text-emerald-700 tabular-nums">
                Return {formatInr(balanceDiff)}
              </span>
            ) : balanceDiff < 0 ? (
              <span className="font-semibold text-amber-700 tabular-nums">
                Due {formatInr(Math.abs(balanceDiff))}
              </span>
            ) : (
              <span className="font-medium text-muted-foreground tabular-nums">
                {formatInr(0)}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Last 5 Bills */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-foreground">
            Last 5 Bills
          </h2>
          <Link
            href="/dashboard/bills"
            className="text-xs text-emerald-700 hover:underline"
          >
            All Bills →
          </Link>
        </div>
        <BillsTable bills={recentBills} compact />
      </div>

      {/* Same-Salt Alternatives Side Panel (F4) */}
      <AlternativesPanel
        open={altPanelOpen}
        sourceProduct={altSourceContext.product}
        sourcePricePerTablet={altSourceContext.pricePerTablet}
        sourceNeededUnits={altSourceContext.neededUnits}
        alternatives={alternatives}
        loading={altLoading}
        error={altError}
        selectedIndex={selectedAltIdx}
        onSelectIndex={setSelectedAltIdx}
        onReplace={handleReplaceWithAlternative}
        onClose={closeAlternativesPanel}
      />
    </div>
  );
}
