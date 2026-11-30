"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, Loader2, Save } from "lucide-react";
import { useForm } from "react-hook-form";
import {
  createProductAction,
  updateProductAction,
} from "@/app/dashboard/products/actions";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import {
  GST_RATES,
  PRODUCT_SCHEDULES,
  PRODUCT_UNITS,
  type ProductInput,
  productSchema,
  SCHEDULE_LABELS,
  UNIT_LABELS,
} from "@/lib/validations/product";
import type { Product } from "@/types";

export function ProductForm({ product }: { product?: Product }) {
  const router = useRouter();
  const isEditing = Boolean(product);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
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

  async function onSubmit(values: ProductInput) {
    setServerError(null);
    const res = isEditing && product
      ? await updateProductAction(product.id, values)
      : await createProductAction(values);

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
          <Label htmlFor="composition">Salt / Composition</Label>
          <Input
            id="composition"
            placeholder="e.g., Paracetamol IP 650mg"
            {...register("composition")}
          />
          {errors.composition && (
            <p className="text-xs text-destructive">
              {errors.composition.message}
            </p>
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
