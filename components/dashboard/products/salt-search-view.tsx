"use client";

import { Fragment, useState } from "react";
import Link from "next/link";
import {
  ArrowRightLeft,
  ChevronDown,
  ChevronUp,
  FlaskConical,
  Loader2,
  Pencil,
  Search,
} from "lucide-react";
import { getAlternativesForBillingAction } from "@/app/dashboard/billing/actions";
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
import { formatInr } from "@/lib/dashboard/ledger-utils";
import type {
  SaltSearchProductRow,
  SaltWithCount,
} from "@/lib/dashboard/product-queries";
import { cn } from "@/lib/utils";
import type { ProductAlternative, UserRole } from "@/types";

const SCHEDULE_BADGE: Record<string, string> = {
  OTC: "bg-emerald-100 text-emerald-800",
  H: "bg-amber-100 text-amber-800",
  H1: "bg-orange-100 text-orange-800",
  X: "bg-red-100 text-red-800",
};

export function SaltSearchView({
  query,
  salts,
  products,
  role,
}: {
  query: string;
  salts: SaltWithCount[];
  products: SaltSearchProductRow[];
  role: UserRole;
}) {
  const canEdit = role === "owner" || role === "pharmacist";
  const queryTerms = query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);

  const [expandedProductId, setExpandedProductId] = useState<string | null>(
    null
  );
  const [altLoadingId, setAltLoadingId] = useState<string | null>(null);
  const [altCache, setAltCache] = useState<Record<string, ProductAlternative[]>>(
    {}
  );
  const [altErrors, setAltErrors] = useState<Record<string, string>>({});

  async function toggleAlternatives(productId: string) {
    if (expandedProductId === productId) {
      setExpandedProductId(null);
      return;
    }

    setExpandedProductId(productId);
    if (altCache[productId]) return;

    setAltLoadingId(productId);
    const res = await getAlternativesForBillingAction(productId);
    setAltLoadingId(null);

    if (!res.ok) {
      setAltErrors((prev) => ({
        ...prev,
        [productId]: res.error ?? "Failed loading alternatives.",
      }));
      return;
    }

    setAltCache((prev) => ({
      ...prev,
      [productId]: res.alternatives,
    }));
  }

  return (
    <div className="space-y-5">
      {/* Search Bar */}
      <form
        action="/dashboard/salt-search"
        method="get"
        className="flex flex-wrap items-center gap-2"
      >
        <div className="relative min-w-64 max-w-lg flex-1">
          <Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
          <Input
            name="q"
            defaultValue={query}
            placeholder="Search by salt name (e.g., Paracetamol, Metformin, Glimepiride)…"
            className="bg-background pl-9"
            aria-label="Search by salt name"
          />
        </div>
        <Button type="submit" size="sm" className="bg-emerald-600 text-white hover:bg-emerald-700">
          Search Salt
        </Button>
        {query && (
          <Link
            href="/dashboard/salt-search"
            className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}
          >
            Reset
          </Link>
        )}
      </form>

      {/* Salt Chips */}
      <div className="space-y-2 rounded-lg border bg-background p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            <FlaskConical className="size-3.5 text-emerald-700" />
            {query ? "Matching Salts" : "Common Salts in Catalog"}
          </span>
          <span className="text-xs text-muted-foreground tabular-nums">
            {salts.length} salt{salts.length === 1 ? "" : "s"}
          </span>
        </div>

        {salts.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            No normalized salts found matching &quot;{query}&quot;.
          </p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {salts.map((s) => {
              const isExact =
                query.trim().toLowerCase() === s.normalized_name;
              return (
                <Link
                  key={s.id}
                  href={`/dashboard/salt-search?q=${encodeURIComponent(s.name)}`}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
                    isExact
                      ? "border-emerald-600 bg-emerald-600 text-white"
                      : "bg-muted/40 text-foreground hover:border-emerald-400 hover:bg-emerald-50"
                  )}
                >
                  <span>{s.name}</span>
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-0 text-[10px] tabular-nums",
                      isExact
                        ? "bg-emerald-700 text-white"
                        : "bg-background text-muted-foreground"
                    )}
                  >
                    {s.product_count}
                  </span>
                </Link>
              );
            })}
          </div>
        )}
      </div>

      {/* Results Table */}
      {!query ? (
        <div className="rounded-lg border border-dashed bg-background p-8 text-center text-sm text-muted-foreground">
          Enter a salt name above or click any salt chip to view every medicine
          containing it, sorted by stock availability and lowest price per
          tablet.
        </div>
      ) : products.length === 0 ? (
        <div className="rounded-lg border border-dashed bg-background p-8 text-center text-sm text-muted-foreground">
          No medicines found containing &quot;{query}&quot;.
        </div>
      ) : (
        <div className="space-y-2">
          <p className="text-xs text-muted-foreground">
            Showing <strong>{products.length}</strong> medicine
            {products.length === 1 ? "" : "s"} containing &quot;{query}&quot;
            (in-stock first, lowest price/tablet)
          </p>

          <div className="rounded-lg border bg-background">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Medicine</TableHead>
                  <TableHead>Normalized Salts</TableHead>
                  <TableHead>Pack</TableHead>
                  <TableHead className="text-right">MRP</TableHead>
                  <TableHead className="text-right">Price / Tab</TableHead>
                  <TableHead className="text-right">Stock (Non-Exp)</TableHead>
                  <TableHead>Nearest Exp</TableHead>
                  <TableHead className="text-right">Margin %</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {products.map((p) => {
                  const isExpanded = expandedProductId === p.id;
                  const alts = altCache[p.id];
                  const isLoadingAlts = altLoadingId === p.id;
                  const altErr = altErrors[p.id];

                  return (
                    <Fragment key={p.id}>
                      <TableRow
                        className={!p.is_active ? "opacity-55" : ""}
                      >
                        <TableCell>
                          <div className="flex items-center gap-1.5">
                            <span className="font-medium text-foreground">
                              {p.name}
                            </span>
                            <Badge
                              variant="secondary"
                              className={cn(
                                "px-1.5 py-0 text-[10px]",
                                SCHEDULE_BADGE[p.schedule] ?? ""
                              )}
                            >
                              {p.schedule}
                            </Badge>
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {p.company || "—"}
                            {p.rack ? ` · Rack ${p.rack}` : ""}
                          </div>
                        </TableCell>

                        <TableCell>
                          <div className="flex flex-wrap gap-1">
                            {p.salts.map((ps) => {
                              const isMatch =
                                queryTerms.length > 0 &&
                                queryTerms.every((t) =>
                                  ps.name.toLowerCase().includes(t)
                                );
                              return (
                                <Badge
                                  key={`${p.id}-${ps.salt_id ?? ps.name}`}
                                  variant="secondary"
                                  className={cn(
                                    "text-[11px]",
                                    isMatch
                                      ? "bg-emerald-100 font-semibold text-emerald-900"
                                      : "bg-muted text-muted-foreground"
                                  )}
                                >
                                  {ps.name}
                                  {ps.strength ? ` ${ps.strength}` : ""}
                                </Badge>
                              );
                            })}
                          </div>
                        </TableCell>

                        <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                          {p.pack_size} {p.unit}
                        </TableCell>

                        <TableCell className="text-right text-xs tabular-nums">
                          {p.mrp !== null ? formatInr(p.mrp) : "—"}
                        </TableCell>

                        <TableCell className="text-right text-xs font-semibold tabular-nums">
                          {p.price_per_tablet !== null
                            ? `${formatInr(p.price_per_tablet)}`
                            : "—"}
                        </TableCell>

                        <TableCell className="text-right tabular-nums">
                          <Badge
                            variant="secondary"
                            className={cn(
                              "text-xs",
                              p.total_available_stock > 0
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-red-100 text-red-800"
                            )}
                          >
                            {p.total_available_stock} u
                          </Badge>
                        </TableCell>

                        <TableCell className="whitespace-nowrap text-xs text-muted-foreground tabular-nums">
                          {p.nearest_expiry
                            ? p.nearest_expiry.slice(0, 7)
                            : "—"}
                        </TableCell>

                        <TableCell className="text-right text-xs tabular-nums">
                          {p.margin_percent !== null
                            ? `${p.margin_percent.toFixed(1)}%`
                            : "—"}
                        </TableCell>

                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              type="button"
                              variant="outline"
                              size="xs"
                              className="h-7 gap-1 text-[11px]"
                              onClick={() => void toggleAlternatives(p.id)}
                            >
                              <ArrowRightLeft className="size-3" />
                              Alts
                              {isExpanded ? (
                                <ChevronUp className="size-3" />
                              ) : (
                                <ChevronDown className="size-3" />
                              )}
                            </Button>
                            {canEdit && (
                              <Link
                                href={`/dashboard/products/${p.id}/edit`}
                                className={cn(
                                  buttonVariants({
                                    variant: "ghost",
                                    size: "icon-sm",
                                  })
                                )}
                                title="Edit product & salts"
                              >
                                <Pencil className="size-3.5" />
                              </Link>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>

                      {isExpanded && (
                        <TableRow
                          className="bg-muted/25 hover:bg-muted/25"
                        >
                          <TableCell colSpan={9} className="p-3">
                            {isLoadingAlts ? (
                              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                <Loader2 className="size-3.5 animate-spin" />
                                Loading exact same-salt &amp; strength
                                alternatives…
                              </div>
                            ) : altErr ? (
                              <p className="text-xs text-destructive">
                                {altErr}
                              </p>
                            ) : !alts || alts.length === 0 ? (
                              <p className="text-xs text-muted-foreground">
                                No identical salt &amp; strength alternatives
                                found for <strong>{p.name}</strong>.
                              </p>
                            ) : (
                              <div className="space-y-1.5">
                                <p className="text-[11px] font-semibold text-foreground">
                                  Exact Same-Salt &amp; Strength Alternatives
                                  for {p.name} ({alts.length}):
                                </p>
                                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                                  {alts.map((alt) => (
                                    <div
                                      key={alt.id}
                                      className="rounded-md border bg-background p-2.5 text-xs"
                                    >
                                      <div className="flex items-start justify-between gap-2">
                                        <div>
                                          <p className="font-semibold text-foreground">
                                            {alt.name}
                                          </p>
                                          <p className="text-[11px] text-muted-foreground">
                                            {alt.company || "—"} ·{" "}
                                            {alt.pack_size} {alt.unit}
                                          </p>
                                        </div>
                                        <span className="font-semibold tabular-nums">
                                          {alt.price_per_tablet !== null
                                            ? `${formatInr(alt.price_per_tablet)}/tab`
                                            : "—"}
                                        </span>
                                      </div>
                                      <div className="mt-1.5 flex items-center justify-between text-[11px] text-muted-foreground tabular-nums">
                                        <span
                                          className={
                                            alt.is_in_stock
                                              ? "font-medium text-emerald-700"
                                              : "text-destructive"
                                          }
                                        >
                                          Stock: {alt.total_available_stock}u
                                        </span>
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
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </TableCell>
                        </TableRow>
                      )}
                    </Fragment>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </div>
      )}
    </div>
  );
}
