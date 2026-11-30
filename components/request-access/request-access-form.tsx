"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, Loader2, Send } from "lucide-react";
import { useForm } from "react-hook-form";
import { submitShopRequestAction } from "@/app/request-access/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  INDIAN_STATES,
  type ShopRequestInput,
  shopRequestSchema,
} from "@/lib/validations/shop-request";

export function RequestAccessForm() {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ShopRequestInput>({
    resolver: zodResolver(shopRequestSchema),
    defaultValues: {
      owner_name: "",
      shop_name: "",
      mobile: "",
      email: "",
      city: "",
      state: "",
      gstin: "",
      drug_license_no: "",
      message: "",
      website: "",
    },
  });

  async function onSubmit(values: ShopRequestInput) {
    setServerError(null);
    const result = await submitShopRequestAction(values);

    if (!result.ok) {
      if (result.fieldErrors) {
        for (const [field, message] of Object.entries(result.fieldErrors)) {
          if (message) {
            setError(field as keyof ShopRequestInput, {
              type: "server",
              message,
            });
          }
        }
      }
      setServerError(
        result.error ?? "Unable to submit your request. Please try again."
      );
      return;
    }

    router.push("/request-access/thank-you");
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
      {serverError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span>{serverError}</span>
        </div>
      )}

      {/* Honeypot field: hidden from human users */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-[9999px] h-0 w-0 overflow-hidden opacity-0"
      >
        <Label htmlFor="website">Website</Label>
        <Input
          id="website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          {...register("website")}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="owner_name">
            Owner Full Name <span className="text-destructive">*</span>
          </Label>
          <Input
            id="owner_name"
            placeholder="e.g. Rajesh Sharma"
            aria-invalid={!!errors.owner_name}
            {...register("owner_name")}
          />
          {errors.owner_name && (
            <p className="text-xs text-destructive">
              {errors.owner_name.message}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="shop_name">
            Medical Store / Pharmacy Name{" "}
            <span className="text-destructive">*</span>
          </Label>
          <Input
            id="shop_name"
            placeholder="e.g. Shree Ganesh Medicals"
            aria-invalid={!!errors.shop_name}
            {...register("shop_name")}
          />
          {errors.shop_name && (
            <p className="text-xs text-destructive">
              {errors.shop_name.message}
            </p>
          )}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="mobile">
            Mobile Number <span className="text-destructive">*</span>
          </Label>
          <Input
            id="mobile"
            type="tel"
            inputMode="numeric"
            placeholder="10-digit mobile (e.g. 9876543210)"
            aria-invalid={!!errors.mobile}
            {...register("mobile")}
          />
          {errors.mobile && (
            <p className="text-xs text-destructive">{errors.mobile.message}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="email">
            Email Address <span className="text-destructive">*</span>
          </Label>
          <Input
            id="email"
            type="email"
            placeholder="owner@pharmacy.in"
            aria-invalid={!!errors.email}
            {...register("email")}
          />
          {errors.email && (
            <p className="text-xs text-destructive">{errors.email.message}</p>
          )}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="city">
            City <span className="text-destructive">*</span>
          </Label>
          <Input
            id="city"
            placeholder="e.g. Pune"
            aria-invalid={!!errors.city}
            {...register("city")}
          />
          {errors.city && (
            <p className="text-xs text-destructive">{errors.city.message}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="state">
            State <span className="text-destructive">*</span>
          </Label>
          <select
            id="state"
            aria-invalid={!!errors.state}
            className="flex h-8 w-full rounded-lg border border-input bg-transparent px-2.5 py-1 text-sm transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive"
            {...register("state")}
          >
            <option value="">Select state</option>
            {INDIAN_STATES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
          {errors.state && (
            <p className="text-xs text-destructive">{errors.state.message}</p>
          )}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="drug_license_no">
            Drug License Number <span className="text-destructive">*</span>
          </Label>
          <Input
            id="drug_license_no"
            placeholder="e.g. MH-PZ4-123456"
            aria-invalid={!!errors.drug_license_no}
            {...register("drug_license_no")}
          />
          {errors.drug_license_no && (
            <p className="text-xs text-destructive">
              {errors.drug_license_no.message}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="gstin">GSTIN (Optional)</Label>
          <Input
            id="gstin"
            placeholder="15-character GSTIN (if registered)"
            maxLength={15}
            className="uppercase"
            aria-invalid={!!errors.gstin}
            {...register("gstin")}
          />
          {errors.gstin && (
            <p className="text-xs text-destructive">{errors.gstin.message}</p>
          )}
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="message">Notes / Store Requirements (Optional)</Label>
        <Textarea
          id="message"
          rows={3}
          placeholder="Tell us about your daily bill volume, number of counters, or migration needs..."
          aria-invalid={!!errors.message}
          {...register("message")}
        />
        {errors.message && (
          <p className="text-xs text-destructive">{errors.message.message}</p>
        )}
      </div>

      <Button
        type="submit"
        size="lg"
        disabled={isSubmitting}
        className="h-11 w-full gap-2 bg-emerald-600 text-base text-white hover:bg-emerald-700"
      >
        {isSubmitting ? (
          <>
            <Loader2 className="size-4 animate-spin" />
            Submitting Request...
          </>
        ) : (
          <>
            <Send className="size-4" />
            Submit Access Request
          </>
        )}
      </Button>
    </form>
  );
}
