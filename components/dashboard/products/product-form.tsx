"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircle,
  AlertTriangle,
  FlaskConical,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Trash2,
} from "lucide-react";
import { useForm, useWatch } from "react-hook-form";
import {
  createProductAction,
  updateProductAction,
} from "@/app/dashboard/products/actions";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import {
  formatSaltsToComposition,
  GST_RATES,
  normalizeSaltName,
  normalizeStrengthKey,
  parseCompositionToSalts,
  PRODUCT_SCHEDULES,
  PRODUCT_UNITS,
  type ProductInput,
  productSchema,
  SCHEDULE_LABELS,
  UNIT_LABELS,
} from "@/lib/validations/product";
import type { Product, ProductSaltItem, Salt } from "@/types";

interface SaltRowDraft {
  key: string;
  name: string;
  strength: string;
}

export function ProductForm({
  product,
  initialSalts = [],
  availableSalts = [],
}: {
  product?: Product;
  initialSalts?: ProductSaltItem[];
  availableSalts?: Salt[];
}) {
  const router = useRouter();
  const isEditing = Boolean(product);
  const [serverError, setServerError] = useState<string | null>(null);
  const [saltRowCounter, setSaltRowCounter] = useState(
    Math.max(initialSalts.length, 1)
  );
  const [saltsList, setSaltsList] = useState<SaltRowDraft[]>(() =>
    initialSalts.map((s, idx) => ({
      key: `salt-${idx}`,
      name: s.name,
      strength: s.strength,
    }))
  );
  const [saltsEditedManually, setSaltsEditedManually] = useState(
    initialSalts.length > 0 || isEditing
  );
  const [focusedSaltKey, setFocusedSaltKey] = useState<string | null>(null);

  const {
    register,
    control,
    setValue,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ProductInput>({
    resolver: zodResolver(productSchema),
    defaultValues: {
      name: product?.name ?? "",
      company: product?.company ?? "",
      composition: product?.composition ?? "",
      hsn_code: product?.hsn_code ?? "30049099",
      gst_percent: product ? Number(product.gst_percent) : 12,
      pack_size: product?.pack_size ?? 10,
      unit: product?.unit ?? "TAB",
      rack: product?.rack ?? "",
      schedule: product?.schedule ?? "OTC",
      reorder_level: product?.reorder_level ?? 20,
      is_active: product?.is_active ?? true,
    },
  });

  const watchedComposition = useWatch({ control, name: "composition" }) ?? "";

  const knownSaltNorms = useMemo(
    () => new Set(availableSalts.map((s) => s.normalized_name)),
    [availableSalts]
  );

  // Detect mismatch between composition text and structured salts
  const mismatchStatus = useMemo(() => {
    const compTrimmed = watchedComposition.trim();
    const validRows = saltsList.filter((r) => r.name.trim().length > 0);
    if (compTrimmed && validRows.length === 0) {
      return {
        type: "unlinked" as const,
        message:
          "Composition text has not been mapped to normalized salts yet. Parse from text or add salts below.",
      };
    }
    if (!compTrimmed && validRows.length > 0) {
      return {
        type: "no-text" as const,
        message:
          "Structured salts are defined while the display composition text is empty.",
      };
    }
    if (!compTrimmed && validRows.length === 0) {
      return null;
    }

    const fromText = parseCompositionToSalts(compTrimmed);
    const sigA = validRows
      .map(
        (r) =>
          `${normalizeSaltName(r.name)}:${normalizeStrengthKey(r.strength)}`
      )
      .sort()
      .join("|");
    const sigB = fromText
      .map(
        (r) =>
          `${normalizeSaltName(r.name)}:${normalizeStrengthKey(r.strength)}`
      )
      .sort()
      .join("|");

    if (sigA !== sigB) {
      return {
        type: "diff" as const,
        message:
          "Normalized salts differ from the raw composition text (OK if you intentionally standardized a salt name, or sync below).",
      };
    }
    return null;
  }, [saltsList, watchedComposition]);

  function handleAddSaltRow() {
    const next = saltRowCounter + 1;
    setSaltRowCounter(next);
    setSaltsEditedManually(true);
    setSaltsList((prev) => [
      ...prev,
      { key: `salt-${next}`, name: "", strength: "" },
    ]);
  }

  function handleParseFromText(textOverride?: string) {
    const parsed = parseCompositionToSalts(
      textOverride ?? watchedComposition
    );
    const startIdx = saltRowCounter + 1;
    setSaltRowCounter(startIdx + parsed.length);
    setSaltsList(
      parsed.map((p, idx) => ({
        key: `salt-${startIdx + idx}`,
        name: p.name,
        strength: p.strength,
      }))
    );
  }

  function handleSyncTextFromSalts() {
    const formatted = formatSaltsToComposition(saltsList);
    setValue("composition", formatted, { shouldDirty: true, shouldValidate: true });
  }

  const compositionField = register("composition");

  async function onSubmit(values: ProductInput) {
    setServerError(null);
    const cleanedSalts = saltsList
      .map((s) => ({
        name: s.name.trim(),
        strength: s.strength.trim(),
      }))
      .filter((s) => s.name.length > 0);

    const seen = new Set<string>();
    for (const s of cleanedSalts) {
      const norm = normalizeSaltName(s.name);
      if (seen.has(norm)) {
        setServerError(
          `Duplicate salt "${s.name}" in normalized composition.`
        );
        return;
      }
      seen.add(norm);
    }

    const payload: ProductInput = {
      ...values,
      salts: cleanedSalts,
    };

    const res =
      isEditing && product
        ? await updateProductAction(product.id, payload)
        : await createProductAction(payload);

    if (!res.ok) {
      setServerError(res.error ?? "Unable to save product.");
      return;
    }

    router.push("/dashboard/products");
    router.refresh();
  }

  const selectClassName =
    "h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
      {serverError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span>{serverError}</span>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="name">
            Medicine Name <span className="text-destructive">*</span>
          </Label>
          <Input
            id="name"
            placeholder="e.g., Dolo 650 Tablet"
            {...register("name")}
          />
          {errors.name && (
            <p className="text-xs text-destructive">{errors.name.message}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="company">Company / Manufacturer</Label>
          <Input
            id="company"
            placeholder="e.g., Micro Labs Ltd"
            {...register("company")}
          />
          {errors.company && (
            <p className="text-xs text-destructive">{errors.company.message}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="composition">Salt / Composition (Display Text)</Label>
          <Input
            id="composition"
            placeholder="e.g., Paracetamol IP 650mg"
            {...compositionField}
            onChange={(e) => {
              compositionField.onChange(e);
              if (!saltsEditedManually) {
                handleParseFromText(e.target.value);
              }
            }}
          />
          {errors.composition && (
            <p className="text-xs text-destructive">
              {errors.composition.message}
            </p>
          )}
        </div>

        {/* Admin-friendly Normalized Salts Editor */}
        <div className="space-y-3 rounded-lg border border-border bg-muted/20 p-4 sm:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FlaskConical className="size-4 text-emerald-700" />
              <div>
                <p className="text-sm font-medium text-foreground">
                  Normalized Salts &amp; Strengths
                </p>
                <p className="text-xs text-muted-foreground">
                  Used for exact same-salt alternatives matching and Salt Search.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 gap-1 text-xs"
                onClick={() => {
                  setSaltsEditedManually(true);
                  handleParseFromText();
                }}
                disabled={!watchedComposition.trim()}
              >
                <RefreshCw className="size-3" />
                Parse from Text
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 text-xs"
                onClick={handleSyncTextFromSalts}
                disabled={saltsList.every((r) => !r.name.trim())}
              >
                Update Text
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="h-7 gap-1 text-xs"
                onClick={handleAddSaltRow}
              >
                <Plus className="size-3" />
                Add Salt
              </Button>
            </div>
          </div>

          {mismatchStatus && (
            <div
              className={cn(
                "flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-xs",
                mismatchStatus.type === "unlinked"
                  ? "border-amber-300 bg-amber-50 text-amber-900"
                  : "border-blue-200 bg-blue-50/70 text-blue-900"
              )}
            >
              <span className="flex items-center gap-1.5">
                <AlertTriangle className="size-3.5 shrink-0" />
                {mismatchStatus.message}
              </span>
              {mismatchStatus.type === "unlinked" && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-6 bg-white text-[11px]"
                  onClick={() => {
                    setSaltsEditedManually(true);
                    handleParseFromText();
                  }}
                >
                  Auto-Parse Now
                </Button>
              )}
            </div>
          )}

          {saltsList.length === 0 ? (
            <p className="rounded-md border border-dashed bg-background px-3 py-4 text-center text-xs text-muted-foreground">
              No normalized salts linked. Click <strong>Add Salt</strong> or{" "}
              <strong>Parse from Text</strong> above.
            </p>
          ) : (
            <div className="space-y-2">
              {saltsList.map((row) => {
                const norm = normalizeSaltName(row.name);
                const isKnown = norm.length > 0 && knownSaltNorms.has(norm);
                const suggestions =
                  focusedSaltKey === row.key
                    ? availableSalts
                        .filter((s) =>
                          norm ? s.normalized_name.includes(norm) : true
                        )
                        .slice(0, 8)
                    : [];

                return (
                  <div
                    key={row.key}
                    className="grid items-start gap-2 sm:grid-cols-12"
                  >
                    <div className="relative sm:col-span-7">
                      <div className="flex items-center gap-1.5">
                        <Input
                          value={row.name}
                          onFocus={() => setFocusedSaltKey(row.key)}
                          onBlur={() =>
                            setTimeout(
                              () =>
                                setFocusedSaltKey((cur) =>
                                  cur === row.key ? null : cur
                                ),
                              150
                            )
                          }
                          onChange={(e) => {
                            const val = e.target.value;
                            setSaltsEditedManually(true);
                            setSaltsList((prev) =>
                              prev.map((item) =>
                                item.key === row.key
                                  ? { ...item, name: val }
                                  : item
                              )
                            );
                          }}
                          placeholder="Salt name (e.g., Paracetamol, Metformin)"
                          className="h-8 bg-background text-sm"
                          aria-label="Normalized salt name"
                        />
                        {norm && (
                          <Badge
                            variant="secondary"
                            className={cn(
                              "shrink-0 text-[10px]",
                              isKnown
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-amber-100 text-amber-800"
                            )}
                          >
                            {isKnown ? "Linked" : "New salt"}
                          </Badge>
                        )}
                      </div>

                      {suggestions.length > 0 && (
                        <div className="absolute z-30 mt-1 max-h-44 w-full overflow-y-auto rounded-md border bg-popover shadow-md">
                          {suggestions.map((s) => (
                            <button
                              key={s.id}
                              type="button"
                              onMouseDown={(e) => {
                                e.preventDefault();
                                setSaltsEditedManually(true);
                                setSaltsList((prev) =>
                                  prev.map((item) =>
                                    item.key === row.key
                                      ? { ...item, name: s.name }
                                      : item
                                  )
                                );
                                setFocusedSaltKey(null);
                              }}
                              className="flex w-full items-center justify-between px-3 py-1.5 text-left text-xs hover:bg-accent"
                            >
                              <span className="font-medium">{s.name}</span>
                              <span className="text-[10px] text-muted-foreground">
                                Existing salt
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="sm:col-span-4">
                      <Input
                        value={row.strength}
                        onChange={(e) => {
                          const val = e.target.value;
                          setSaltsEditedManually(true);
                          setSaltsList((prev) =>
                            prev.map((item) =>
                              item.key === row.key
                                ? { ...item, strength: val }
                                : item
                            )
                          );
                        }}
                        placeholder="Strength (e.g., 500mg, 1mg, 1%)"
                        className="h-8 bg-background text-sm"
                        aria-label="Salt strength"
                      />
                    </div>

                    <div className="flex justify-end sm:col-span-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        className="text-destructive hover:text-destructive"
                        onClick={() => {
                          setSaltsEditedManually(true);
                          setSaltsList((prev) =>
                            prev.filter((item) => item.key !== row.key)
                          );
                        }}
                        title="Remove salt"
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="hsn_code">HSN Code</Label>
          <Input
            id="hsn_code"
            placeholder="e.g., 30049099"
            {...register("hsn_code")}
          />
          {errors.hsn_code && (
            <p className="text-xs text-destructive">{errors.hsn_code.message}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="gst_percent">GST %</Label>
          <select
            id="gst_percent"
            className={selectClassName}
            {...register("gst_percent", { valueAsNumber: true })}
          >
            {GST_RATES.map((rate) => (
              <option key={rate} value={rate}>
                {rate}% GST
              </option>
            ))}
          </select>
          {errors.gst_percent && (
            <p className="text-xs text-destructive">
              {errors.gst_percent.message}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="pack_size">
            Pack Size (Units per Strip/Pack){" "}
            <span className="text-destructive">*</span>
          </Label>
          <Input
            id="pack_size"
            type="number"
            min={1}
            {...register("pack_size", { valueAsNumber: true })}
          />
          {errors.pack_size && (
            <p className="text-xs text-destructive">
              {errors.pack_size.message}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="unit">Unit</Label>
          <select
            id="unit"
            className={selectClassName}
            {...register("unit")}
          >
            {PRODUCT_UNITS.map((u) => (
              <option key={u} value={u}>
                {UNIT_LABELS[u]}
              </option>
            ))}
          </select>
          {errors.unit && (
            <p className="text-xs text-destructive">{errors.unit.message}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="schedule">Schedule</Label>
          <select
            id="schedule"
            className={selectClassName}
            {...register("schedule")}
          >
            {PRODUCT_SCHEDULES.map((s) => (
              <option key={s} value={s}>
                {SCHEDULE_LABELS[s]}
              </option>
            ))}
          </select>
          {errors.schedule && (
            <p className="text-xs text-destructive">{errors.schedule.message}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="rack">Rack / Shelf Location</Label>
          <Input
            id="rack"
            placeholder="e.g., A-12"
            {...register("rack")}
          />
          {errors.rack && (
            <p className="text-xs text-destructive">{errors.rack.message}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="reorder_level">Reorder Level (Base Units)</Label>
          <Input
            id="reorder_level"
            type="number"
            min={0}
            {...register("reorder_level", { valueAsNumber: true })}
          />
          {errors.reorder_level && (
            <p className="text-xs text-destructive">
              {errors.reorder_level.message}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2 pt-6">
          <input
            id="is_active"
            type="checkbox"
            className="size-4 rounded border-input accent-emerald-600"
            {...register("is_active")}
          />
          <Label htmlFor="is_active" className="cursor-pointer font-normal">
            Active (available for purchase & billing)
          </Label>
        </div>
      </div>

      <div className="flex items-center gap-3 border-t border-border pt-4">
        <Button
          type="submit"
          disabled={isSubmitting}
          className="gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700"
        >
          {isSubmitting ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Save className="size-4" />
          )}
          {isEditing ? "Save Changes" : "Create Medicine"}
        </Button>
        <Link
          href="/dashboard/products"
          className={cn(buttonVariants({ variant: "outline" }))}
        >
          Cancel
        </Link>
      </div>
    </form>
  );
}
