"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Boxes,
  Clock,
  History,
  Package,
  Plus,
  Search,
  Skull,
  SlidersHorizontal,
} from "lucide-react";
import {
  type AdjustBatchTarget,
  StockAdjustmentDialog,
} from "@/components/dashboard/stock/stock-adjustment-dialog";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type {
  BatchStockRow,
  ExpiryBucket,
  InventorySummary,
  ProductStockRow,
  StockAdjustmentWithProduct,
} from "@/lib/dashboard/inventory-queries";
import { formatInr } from "@/lib/dashboard/ledger-utils";
import { cn } from "@/lib/utils";
import { ADJUSTMENT_REASON_LABELS } from "@/lib/validations/inventory";

export type StockTabKey =
  | "products"
  | "batches"
  | "low-stock"
  | "expiry"
  | "adjustments";

export type ExpiryWindowKey = "all" | "expired" | "30" | "60" | "90";

function formatUnitsBreakdown(units: number, packSize: number, unit: string) {
  if (packSize <= 1) return `${units} ${unit}`;
  const strips = Math.floor(units / packSize);
  const loose = units % packSize;
  return `${units} ${unit} (${strips} str${loose > 0 ? ` + ${loose}` : ""})`;
}

const EXPIRY_BADGE: Record<ExpiryBucket, { label: string; cls: string }> = {
  expired: { label: "Expired", cls: "bg-red-100 text-red-800" },
  "30": { label: "≤ 30 days", cls: "bg-orange-100 text-orange-800" },
  "60": { label: "31–60 days", cls: "bg-amber-100 text-amber-800" },
  "90": { label: "61–90 days", cls: "bg-blue-100 text-blue-800" },
  ok: { label: "Valid", cls: "bg-emerald-100 text-emerald-800" },
};

export function InventoryView({
  tab,
  expiryWindow,
  searchQuery,
  productRows,
  batchRows,
  lowStockRows,
  expiryRows,
  adjustments,
  summary,
}: {
  tab: StockTabKey;
  expiryWindow: ExpiryWindowKey;
  searchQuery: string;
  productRows: ProductStockRow[];
  batchRows: BatchStockRow[];
  lowStockRows: ProductStockRow[];
  expiryRows: BatchStockRow[];
  adjustments: StockAdjustmentWithProduct[];
  summary: InventorySummary;
}) {
  const [adjustTarget, setAdjustTarget] = useState<AdjustBatchTarget | null>(
    null
  );

  const filteredExpiryRows = expiryRows.filter((b) => {
    if (expiryWindow === "expired") return b.expiry_bucket === "expired";
    if (expiryWindow === "30") return b.expiry_bucket === "30";
    if (expiryWindow === "60") {
      return b.expiry_bucket === "30" || b.expiry_bucket === "60";
    }
    if (expiryWindow === "90") return b.expiry_bucket !== "expired";
    return true;
  });

  const tabHref = (nextTab: StockTabKey, extra = "") => {
    const params = new URLSearchParams();
    params.set("tab", nextTab);
    if (searchQuery) params.set("search", searchQuery);
    if (extra) params.set("window", extra);
    return `/dashboard/stock?${params.toString()}`;
  };

  const tabs: Array<{
    key: StockTabKey;
    label: string;
    count?: number;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { key: "products", label: "By Product", icon: Package },
    { key: "batches", label: "By Batch", count: batchRows.length, icon: Boxes },
    {
      key: "low-stock",
      label: "Low Stock",
      count: summary.lowStockCount,
      icon: AlertTriangle,
    },
    {
      key: "expiry",
      label: "Expiry List",
      count: summary.expiredBatchCount + summary.expiringTotal90Count,
      icon: Clock,
    },
    { key: "adjustments", label: "Adjustments", icon: History },
  ];

  return (
    <div className="space-y-5">
      {/* Summary Cards */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border bg-background p-3.5">
          <p className="text-xs text-muted-foreground">
            Unexpired Stock ({summary.inStockProducts} SKUs)
          </p>
          <p className="mt-1 text-xl font-bold tabular-nums">
            {summary.totalUnexpiredUnits} units
          </p>
          <p className="text-[11px] text-muted-foreground">
            Cost {formatInr(summary.totalStockCost)} · MRP{" "}
            {formatInr(summary.totalStockMrp)}
          </p>
        </div>

        <div className="rounded-lg border bg-background p-3.5">
          <p className="text-xs text-muted-foreground">Low Stock Items</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-amber-700">
            {summary.lowStockCount}
          </p>
          <p className="text-[11px] text-muted-foreground">
            Products at/below reorder level
          </p>
        </div>

        <div className="rounded-lg border bg-background p-3.5">
          <p className="text-xs text-muted-foreground">Expired Batches</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-red-700">
            {summary.expiredBatchCount}
          </p>
          <p className="text-[11px] text-muted-foreground">
            {summary.expiredUnits} units blocked from billing
          </p>
        </div>

        <div className="rounded-lg border bg-background p-3.5">
          <p className="text-xs text-muted-foreground">Near Expiry (≤ 90d)</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-orange-700">
            {summary.expiringTotal90Count}
          </p>
          <p className="text-[11px] text-muted-foreground">
            ≤30d: {summary.expiring30Count} · ≤60d: {summary.expiring60Count} ·
            ≤90d: {summary.expiring90Count}
          </p>
        </div>
      </div>

      {/* Tabs + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 rounded-lg border bg-background p-1">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = tab === t.key;
            return (
              <Link
                key={t.key}
                href={tabHref(t.key)}
                className={cn(
                  "flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                  active
                    ? "bg-emerald-600 text-white"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground"
                )}
              >
                <Icon className="size-3.5" />
                <span>{t.label}</span>
                {t.count !== undefined && (
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-0 text-[10px]",
                      active
                        ? "bg-white/20 text-white"
                        : "bg-muted text-foreground"
                    )}
                  >
                    {t.count}
                  </span>
                )}
              </Link>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <form className="flex items-center gap-2">
            <input type="hidden" name="tab" value={tab} />
            {tab === "expiry" && (
              <input type="hidden" name="window" value={expiryWindow} />
            )}
            <div className="relative w-64">
              <Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
              <Input
                name="search"
                defaultValue={searchQuery}
                placeholder="Search medicine, batch, rack…"
                className="pl-9"
              />
            </div>
            <Button type="submit" size="sm" variant="secondary">
              Filter
            </Button>
          </form>

          <Link
            href="/dashboard/purchases/new"
            className={cn(
              buttonVariants({ variant: "default", size: "sm" }),
              "gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700"
            )}
          >
            <Plus className="size-3.5" />
            Add Stock (Purchase)
          </Link>
        </div>
      </div>

      {/* Tab 1: Live Stock by Product */}
      {tab === "products" && (
        <div className="rounded-lg border bg-background">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Medicine</TableHead>
                <TableHead className="hidden md:table-cell">Rack</TableHead>
                <TableHead>Unexpired Stock</TableHead>
                <TableHead className="hidden sm:table-cell">Batches</TableHead>
                <TableHead className="hidden lg:table-cell">
                  Nearest Exp
                </TableHead>
                <TableHead className="text-right">Reorder</TableHead>
                <TableHead className="hidden md:table-cell text-right">
                  Value (Cost)
                </TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {productRows.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={8}
                    className="py-8 text-center text-sm text-muted-foreground"
                  >
                    No products match your filter.
                  </TableCell>
                </TableRow>
              ) : (
                productRows.map((p) => (
                  <TableRow key={p.product_id}>
                    <TableCell>
                      <div className="font-medium text-foreground">
                        {p.name}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {p.composition || p.company || "—"}
                      </div>
                    </TableCell>
                    <TableCell className="hidden font-mono text-xs md:table-cell">
                      {p.rack || "—"}
                    </TableCell>
                    <TableCell className="text-xs">
                      <div className="font-semibold tabular-nums">
                        {formatUnitsBreakdown(
                          p.unexpired_units,
                          p.pack_size,
                          p.unit
                        )}
                      </div>
                      {p.expired_units > 0 && (
                        <div className="text-[11px] text-red-600">
                          +{p.expired_units} {p.unit} expired
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="hidden text-xs sm:table-cell tabular-nums">
                      {p.active_batch_count}
                    </TableCell>
                    <TableCell className="hidden text-xs lg:table-cell whitespace-nowrap">
                      {p.nearest_expiry
                        ? new Date(p.nearest_expiry).toLocaleDateString(
                            "en-IN",
                            { month: "short", year: "numeric" }
                          )
                        : "—"}
                    </TableCell>
                    <TableCell className="text-right text-xs tabular-nums">
                      {p.reorder_level} {p.unit}
                    </TableCell>
                    <TableCell className="hidden text-right text-xs tabular-nums md:table-cell">
                      {formatInr(p.stock_value_cost)}
                    </TableCell>
                    <TableCell>
                      {p.unexpired_units === 0 ? (
                        <Badge variant="destructive" className="text-[11px]">
                          Out of Stock
                        </Badge>
                      ) : p.is_low_stock ? (
                        <Badge
                          variant="secondary"
                          className="bg-amber-100 text-amber-800 text-[11px]"
                        >
                          Low Stock
                        </Badge>
                      ) : (
                        <Badge
                          variant="secondary"
                          className="bg-emerald-100 text-emerald-800 text-[11px]"
                        >
                          In Stock
                        </Badge>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      )}

      {/* Tab 2: Live Stock by Batch */}
      {tab === "batches" && (
        <div className="rounded-lg border bg-background">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Medicine</TableHead>
                <TableHead>Batch No</TableHead>
                <TableHead>Expiry</TableHead>
                <TableHead>Available Qty</TableHead>
                <TableHead className="hidden sm:table-cell text-right">
                  MRP
                </TableHead>
                <TableHead className="hidden md:table-cell text-right">
                  Pur. Rate
                </TableHead>
                <TableHead className="hidden lg:table-cell text-right">
                  Stock Value
                </TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {batchRows.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={8}
                    className="py-8 text-center text-sm text-muted-foreground"
                  >
                    No active batches in stock. Record a purchase to add batch
                    inventory.
                  </TableCell>
                </TableRow>
              ) : (
                batchRows.map((b) => {
                  const badge = EXPIRY_BADGE[b.expiry_bucket];
                  return (
                    <TableRow key={b.batch_id}>
                      <TableCell>
                        <div className="font-medium">{b.product_name}</div>
                        {b.rack && (
                          <div className="font-mono text-[11px] text-muted-foreground">
                            Rack {b.rack}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="font-mono text-xs font-semibold">
                        {b.batch_no}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1.5">
                          <span className="whitespace-nowrap text-xs">
                            {new Date(b.expiry_date).toLocaleDateString(
                              "en-IN",
                              { month: "short", year: "numeric" }
                            )}
                          </span>
                          <Badge
                            variant="secondary"
                            className={cn("text-[10px]", badge.cls)}
                          >
                            {badge.label}
                          </Badge>
                        </div>
                      </TableCell>
                      <TableCell className="text-xs font-semibold tabular-nums">
                        {formatUnitsBreakdown(
                          b.qty_available,
                          b.pack_size,
                          b.unit
                        )}
                      </TableCell>
                      <TableCell className="hidden text-right text-xs tabular-nums sm:table-cell">
                        {formatInr(b.mrp)}
                      </TableCell>
                      <TableCell className="hidden text-right text-xs tabular-nums md:table-cell">
                        {formatInr(b.purchase_rate)}
                      </TableCell>
                      <TableCell className="hidden text-right text-xs tabular-nums lg:table-cell">
                        {formatInr(b.value_cost)}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-7 gap-1 px-2 text-xs"
                          onClick={() => setAdjustTarget({ batch: b })}
                        >
                          <SlidersHorizontal className="size-3" />
                          Adjust
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
      )}

      {/* Tab 3: Low Stock List (by reorder level) */}
      {tab === "low-stock" && (
        <div className="rounded-lg border bg-background">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Medicine</TableHead>
                <TableHead className="hidden sm:table-cell">Pack</TableHead>
                <TableHead className="text-right">Current Stock</TableHead>
                <TableHead className="text-right">Reorder Level</TableHead>
                <TableHead className="text-right">Shortfall</TableHead>
                <TableHead className="hidden md:table-cell text-right">
                  Suggested Order
                </TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {lowStockRows.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={7}
                    className="py-8 text-center text-sm text-muted-foreground"
                  >
                    All products are above their reorder levels.
                  </TableCell>
                </TableRow>
              ) : (
                lowStockRows.map((p) => {
                  const deficit = Math.max(
                    0,
                    p.reorder_level - p.unexpired_units
                  );
                  const packsToOrder = Math.max(
                    1,
                    Math.ceil((deficit || p.pack_size) / p.pack_size)
                  );
                  return (
                    <TableRow key={p.product_id}>
                      <TableCell>
                        <div className="font-medium">{p.name}</div>
                        <div className="text-xs text-muted-foreground">
                          {p.company || "—"}
                        </div>
                      </TableCell>
                      <TableCell className="hidden text-xs sm:table-cell">
                        {p.pack_size} {p.unit}
                      </TableCell>
                      <TableCell className="text-right text-xs font-semibold tabular-nums">
                        <span
                          className={
                            p.unexpired_units === 0
                              ? "text-destructive"
                              : "text-amber-700"
                          }
                        >
                          {p.unexpired_units} {p.unit}
                        </span>
                      </TableCell>
                      <TableCell className="text-right text-xs tabular-nums">
                        {p.reorder_level} {p.unit}
                      </TableCell>
                      <TableCell className="text-right text-xs font-medium text-destructive tabular-nums">
                        -{deficit} {p.unit}
                      </TableCell>
                      <TableCell className="hidden text-right text-xs text-muted-foreground md:table-cell tabular-nums">
                        {packsToOrder} pack{packsToOrder === 1 ? "" : "s"}
                      </TableCell>
                      <TableCell className="text-right">
                        <Link
                          href="/dashboard/purchases/new"
                          className={cn(
                            buttonVariants({ variant: "outline", size: "sm" }),
                            "h-7 px-2 text-xs"
                          )}
                        >
                          Purchase
                        </Link>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
      )}

      {/* Tab 4: Expiry List (Expired, 30 / 60 / 90 days) */}
      {tab === "expiry" && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                {
                  k: "all",
                  label: `All Alerts (${summary.expiredBatchCount + summary.expiringTotal90Count})`,
                },
                {
                  k: "expired",
                  label: `Expired (${summary.expiredBatchCount})`,
                },
                { k: "30", label: `≤ 30 Days (${summary.expiring30Count})` },
                {
                  k: "60",
                  label: `≤ 60 Days (${summary.expiring30Count + summary.expiring60Count})`,
                },
                {
                  k: "90",
                  label: `≤ 90 Days (${summary.expiringTotal90Count})`,
                },
              ] as Array<{ k: ExpiryWindowKey; label: string }>
            ).map((opt) => (
              <Link
                key={opt.k}
                href={tabHref("expiry", opt.k)}
                className={cn(
                  "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                  expiryWindow === opt.k
                    ? "border-emerald-600 bg-emerald-50 text-emerald-800"
                    : "bg-background text-muted-foreground hover:text-foreground"
                )}
              >
                {opt.label}
              </Link>
            ))}
          </div>

          <div className="rounded-lg border bg-background">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Medicine</TableHead>
                  <TableHead>Batch No</TableHead>
                  <TableHead>Expiry Date</TableHead>
                  <TableHead>Window</TableHead>
                  <TableHead className="text-right">Stock Qty</TableHead>
                  <TableHead className="hidden sm:table-cell text-right">
                    Cost Value
                  </TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredExpiryRows.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={7}
                      className="py-8 text-center text-sm text-muted-foreground"
                    >
                      No batches in this expiry window.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredExpiryRows.map((b) => {
                    const badge = EXPIRY_BADGE[b.expiry_bucket];
                    return (
                      <TableRow key={b.batch_id}>
                        <TableCell>
                          <div className="font-medium">{b.product_name}</div>
                          {b.rack && (
                            <div className="font-mono text-[11px] text-muted-foreground">
                              Rack {b.rack}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="font-mono text-xs font-semibold">
                          {b.batch_no}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-xs">
                          {new Date(b.expiry_date).toLocaleDateString("en-IN", {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                          })}
                          <span className="ml-1.5 text-[11px] text-muted-foreground">
                            (
                            {b.days_to_expiry < 0
                              ? `${Math.abs(b.days_to_expiry)}d ago`
                              : `in ${b.days_to_expiry}d`}
                            )
                          </span>
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="secondary"
                            className={cn("text-[11px]", badge.cls)}
                          >
                            {badge.label}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right text-xs font-semibold tabular-nums">
                          {b.qty_available} {b.unit}
                        </TableCell>
                        <TableCell className="hidden text-right text-xs tabular-nums sm:table-cell">
                          {formatInr(b.value_cost)}
                        </TableCell>
                        <TableCell className="text-right">
                          {b.expiry_bucket === "expired" ? (
                            <Button
                              type="button"
                              variant="destructive"
                              size="sm"
                              className="h-7 gap-1 px-2 text-xs"
                              onClick={() =>
                                setAdjustTarget({
                                  batch: b,
                                  presetDirection: "decrease",
                                  presetQty: b.qty_available,
                                  presetReasonType: "expired_writeoff",
                                  presetReason: "Expired batch write-off",
                                })
                              }
                            >
                              <Skull className="size-3" />
                              Write Off
                            </Button>
                          ) : (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-7 gap-1 px-2 text-xs"
                              onClick={() => setAdjustTarget({ batch: b })}
                            >
                              <SlidersHorizontal className="size-3" />
                              Adjust
                            </Button>
                          )}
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

      {/* Tab 5: Stock Adjustments Log */}
      {tab === "adjustments" && (
        <div className="rounded-lg border bg-background">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Time</TableHead>
                <TableHead>Medicine</TableHead>
                <TableHead>Batch</TableHead>
                <TableHead className="text-right">Before</TableHead>
                <TableHead className="text-right">Delta</TableHead>
                <TableHead className="text-right">After</TableHead>
                <TableHead>Category</TableHead>
                <TableHead className="hidden md:table-cell">Reason</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {adjustments.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={8}
                    className="py-8 text-center text-sm text-muted-foreground"
                  >
                    No stock adjustments recorded yet. Use{" "}
                    <strong>Adjust</strong> on any batch row to log damage,
                    write-offs, or physical count variances.
                  </TableCell>
                </TableRow>
              ) : (
                adjustments.map((adj) => (
                  <TableRow key={adj.id}>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                      {new Date(adj.created_at).toLocaleString("en-IN", {
                        day: "2-digit",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                        hour12: true,
                      })}
                    </TableCell>
                    <TableCell className="font-medium text-xs">
                      {adj.product_name}
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {adj.batch_no}
                    </TableCell>
                    <TableCell className="text-right text-xs tabular-nums">
                      {adj.qty_before}
                    </TableCell>
                    <TableCell
                      className={cn(
                        "text-right text-xs font-semibold tabular-nums",
                        adj.qty_delta > 0
                          ? "text-emerald-700"
                          : "text-destructive"
                      )}
                    >
                      {adj.qty_delta > 0 ? `+${adj.qty_delta}` : adj.qty_delta}{" "}
                      {adj.product_unit}
                    </TableCell>
                    <TableCell className="text-right text-xs font-semibold tabular-nums">
                      {adj.qty_after}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="text-[11px]">
                        {ADJUSTMENT_REASON_LABELS[adj.reason_type] ??
                          adj.reason_type}
                      </Badge>
                    </TableCell>
                    <TableCell className="hidden max-w-xs truncate text-xs text-muted-foreground md:table-cell">
                      {adj.reason}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      )}

      <StockAdjustmentDialog
        target={adjustTarget}
        onClose={() => setAdjustTarget(null)}
      />
    </div>
  );
}
