"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, Loader2, Save } from "lucide-react";
import { useForm } from "react-hook-form";
import {
  createPartyAction,
  updatePartyAction,
} from "@/app/dashboard/parties/actions";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { PartyRecord } from "@/lib/dashboard/party-queries";
import { cn } from "@/lib/utils";
import { type PartyInput, partySchema } from "@/lib/validations/party";
import type { PartyType } from "@/types";

export function PartyForm({
  partyType,
  party,
}: {
  partyType: PartyType;
  party?: PartyRecord;
}) {
  const router = useRouter();
  const isEditing = Boolean(party);
  const label = partyType === "supplier" ? "Supplier" : "Customer";
  const basePath =
    partyType === "supplier" ? "/dashboard/suppliers" : "/dashboard/customers";

  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<PartyInput>({
    resolver: zodResolver(partySchema),
    defaultValues: {
      name: party?.name ?? "",
      mobile: party?.mobile ?? "",
      address: party?.address ?? "",
      gstin: party?.gstin ?? "",
      opening_balance: party ? Number(party.opening_balance) : 0,
      opening_balance_type:
        party?.opening_balance_type ??
        (partyType === "supplier" ? "credit" : "debit"),
      is_active: party?.is_active ?? true,
    },
  });

  async function onSubmit(values: PartyInput) {
    setServerError(null);
    const res =
      isEditing && party
        ? await updatePartyAction(partyType, party.id, values)
        : await createPartyAction(partyType, values);

    if (!res.ok) {
      setServerError(res.error ?? `Unable to save ${label.toLowerCase()}.`);
      return;
    }

    router.push(res.id ? `${basePath}/${res.id}` : basePath);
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
            {label} Name <span className="text-destructive">*</span>
          </Label>
          <Input
            id="name"
            placeholder={
              partyType === "supplier"
                ? "e.g., Apollo Distributors Pvt Ltd"
                : "e.g., Ramesh Kumar"
            }
            {...register("name")}
          />
          {errors.name && (
            <p className="text-xs text-destructive">{errors.name.message}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="mobile">Mobile Number</Label>
          <Input
            id="mobile"
            placeholder="10-digit mobile number"
            {...register("mobile")}
          />
          {errors.mobile && (
            <p className="text-xs text-destructive">{errors.mobile.message}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="gstin">GSTIN</Label>
          <Input
            id="gstin"
            placeholder="15-character GSTIN (optional)"
            className="uppercase"
            {...register("gstin")}
          />
          {errors.gstin && (
            <p className="text-xs text-destructive">{errors.gstin.message}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="opening_balance">Opening Balance (₹)</Label>
          <Input
            id="opening_balance"
            type="number"
            step="0.01"
            min={0}
            {...register("opening_balance", { valueAsNumber: true })}
          />
          {errors.opening_balance && (
            <p className="text-xs text-destructive">
              {errors.opening_balance.message}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="opening_balance_type">Balance Type</Label>
          <select
            id="opening_balance_type"
            className={selectClassName}
            {...register("opening_balance_type")}
          >
            {partyType === "supplier" ? (
              <>
                <option value="credit">Credit (Payable to Supplier)</option>
                <option value="debit">Debit (Advance with Supplier)</option>
              </>
            ) : (
              <>
                <option value="debit">Debit (Receivable from Customer)</option>
                <option value="credit">Credit (Advance from Customer)</option>
              </>
            )}
          </select>
        </div>

        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="address">Address</Label>
          <Textarea
            id="address"
            rows={3}
            placeholder="Shop / street address, city, PIN"
            {...register("address")}
          />
          {errors.address && (
            <p className="text-xs text-destructive">{errors.address.message}</p>
          )}
        </div>

        <div className="flex items-center gap-2 sm:col-span-2">
          <input
            id="is_active"
            type="checkbox"
            className="size-4 rounded border-input accent-emerald-600"
            {...register("is_active")}
          />
          <Label htmlFor="is_active" className="cursor-pointer font-normal">
            Active {label.toLowerCase()}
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
          {isEditing ? "Save Changes" : `Create ${label}`}
        </Button>
        <Link
          href={basePath}
          className={cn(buttonVariants({ variant: "outline" }))}
        >
          Cancel
        </Link>
      </div>
    </form>
  );
}
