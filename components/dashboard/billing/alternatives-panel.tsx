"use client";

import { useEffect, useRef } from "react";
import {
  AlertCircle,
  ArrowRightLeft,
  Check,
  Loader2,
  PackageOpen,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatInr } from "@/lib/dashboard/ledger-utils";
import { cn } from "@/lib/utils";
import type { BillingProductOption } from "@/lib/validations/billing";
import { round2 } from "@/lib/validations/purchase";
import type { ProductAlternative } from "@/types";

const SCHEDULE_BADGE: Record<string, string> = {
  OTC: "bg-emerald-100 text-emerald-800",
  H: "bg-amber-100 text-amber-800",
  H1: "bg-orange-100 text-orange-800",
  X: "bg-red-100 text-red-800",
};

export function AlternativesPanel({
  open,
  sourceProduct,
  sourcePricePerTablet,
  sourceNeededUnits,
  alternatives,
  loading,
  error,
  selectedIndex,
  onSelectIndex,
  onReplace,
  onClose,
}: {
  open: boolean;
  sourceProduct: BillingProductOption | null;
  sourcePricePerTablet: number | null;
  sourceNeededUnits: number;
  alternatives: ProductAlternative[];
  loading: boolean;
  error: string | null;
  selectedIndex: number;
  onSelectIndex: (idx: number) => void;
  onReplace: (alt: ProductAlternative) => void;
  onClose: () => void;
}) {
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    if (!open) return;
    const el = itemRefs.current[selectedIndex];
    if (el) {
      el.scrollIntoView({ block: "nearest" });
    }
  }, [open, selectedIndex]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/25 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Side Panel */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Same salt alternatives"
        className="relative z-10 flex h-full w-full max-w-md flex-col border-l bg-background shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b px-4 py-3.5">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center gap-2">
              <ArrowRightLeft className="size-4 shrink-0 text-emerald-700" />
              <h2 className="text-sm font-semibold text-foreground">
                Same Salt Alternatives
              </h2>
            </div>
            {sourceProduct && (
              <div className="space-y-0.5 text-xs">
                <p className="truncate font-medium text-foreground">
                  Replacing: {sourceProduct.name}
                  {sourcePricePerTablet !== null && (
                    <span className="ml-1.5 font-mono text-muted-foreground">
                      ({formatInr(sourcePricePerTablet)}/tab)
                    </span>
                  )}
                </p>
                <p className="truncate text-[11px] text-muted-foreground">
                  {sourceProduct.composition || "No salt composition linked"}
                </p>
              </div>
            )}
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={onClose}
            aria-label="Close alternatives panel"
          >
            <X className="size-4" />
          </Button>
        </div>

        {/* Keyboard navigation hint */}
        <div className="flex items-center justify-between border-b bg-muted/40 px-4 py-1.5 text-[11px] text-muted-foreground">
          <span>
            <kbd className="rounded border bg-background px-1 py-0.5 font-mono text-[10px]">
              ↑
            </kbd>{" "}
            <kbd className="rounded border bg-background px-1 py-0.5 font-mono text-[10px]">
              ↓
            </kbd>{" "}
            Select ·{" "}
            <kbd className="rounded border bg-background px-1 py-0.5 font-mono text-[10px]">
              Enter
            </kbd>{" "}
            Replace ·{" "}
            <kbd className="rounded border bg-background px-1 py-0.5 font-mono text-[10px]">
              Esc
            </kbd>{" "}
            Close
          </span>
          {alternatives.length > 0 && (
            <span className="tabular-nums">
              {alternatives.length} option{alternatives.length === 1 ? "" : "s"}
            </span>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-3">
          {error && (
            <div
              role="alert"
              className="mb-3 flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            >
              <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {loading ? (
            <div className="flex flex-col items-center justify-center gap-2 py-12 text-xs text-muted-foreground">
              <Loader2 className="size-5 animate-spin text-emerald-600" />
              <span>Checking matching salt brands &amp; batches…</span>
            </div>
          ) : alternatives.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed p-8 text-center">
              <PackageOpen className="size-6 text-muted-foreground/70" />
              <p className="text-sm font-medium text-foreground">
                No alternatives found
              </p>
              <p className="text-xs text-muted-foreground">
                No other active medicine in your catalog has the identical salt
                set and strength.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {alternatives.map((alt, idx) => {
                const isSelected = idx === selectedIndex;
                const diffPerTab =
                  sourcePricePerTablet !== null && alt.price_per_tablet !== null
                    ? round2(sourcePricePerTablet - alt.price_per_tablet)
                    : null;
                const isCheaper = diffPerTab !== null && diffPerTab > 0;
                const rowSavings =
                  isCheaper && sourceNeededUnits > 0
                    ? round2(diffPerTab * sourceNeededUnits)
                    : null;

                return (
                  <button
                    key={alt.id}
                    ref={(el) => {
                      itemRefs.current[idx] = el;
                    }}
                    type="button"
                    onMouseEnter={() => onSelectIndex(idx)}
                    onClick={() => onReplace(alt)}
                    className={cn(
                      "w-full rounded-lg border p-3 text-left transition-colors",
                      isSelected
                        ? "border-emerald-500 bg-emerald-50/70 ring-1 ring-emerald-400"
                        : "bg-background hover:bg-muted/40",
                      !alt.is_in_stock && "opacity-75"
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-sm text-foreground">
                            {alt.name}
                          </span>
                          <Badge
                            variant="secondary"
                            className={cn(
                              "px-1.5 py-0 text-[10px]",
                              SCHEDULE_BADGE[alt.schedule] ?? ""
                            )}
                          >
                            {alt.schedule}
                          </Badge>
                        </div>
                        <p className="truncate text-xs text-muted-foreground">
                          {alt.company || "—"} · {alt.pack_size} {alt.unit}
                          {alt.rack ? ` · Rack ${alt.rack}` : ""}
                        </p>
                      </div>

                      <div className="shrink-0 text-right tabular-nums">
                        <p className="text-sm font-bold text-foreground">
                          {alt.price_per_tablet !== null
                            ? `${formatInr(alt.price_per_tablet)}/tab`
                            : "No MRP"}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          MRP {alt.mrp !== null ? formatInr(alt.mrp) : "—"}
                        </p>
                      </div>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2 text-[11px]">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {isCheaper && diffPerTab !== null && (
                          <Badge className="bg-emerald-600 px-1.5 py-0 text-[10px] font-semibold text-white hover:bg-emerald-600">
                            Cheaper by {formatInr(diffPerTab)}/tab
                            {rowSavings !== null && rowSavings > 0
                              ? ` (Saves ${formatInr(rowSavings)})`
                              : ""}
                          </Badge>
                        )}
                        <Badge
                          variant="secondary"
                          className={cn(
                            "px-1.5 py-0 text-[10px]",
                            alt.is_in_stock
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-red-100 text-red-800"
                          )}
                        >
                          {alt.is_in_stock
                            ? `Stock: ${alt.total_available_stock}u`
                            : "Out of stock"}
                        </Badge>
                      </div>

                      <div className="flex items-center gap-2 text-muted-foreground tabular-nums">
                        <span>
                          Exp:{" "}
                          {alt.nearest_expiry
                            ? alt.nearest_expiry.slice(0, 7)
                            : "—"}
                        </span>
                        <span>
                          Margin:{" "}
                          {alt.margin_percent !== null
                            ? `${alt.margin_percent.toFixed(1)}%`
                            : "—"}
                        </span>
                        {isSelected && alt.is_in_stock && (
                          <Check className="size-3.5 text-emerald-700" />
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
