"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, Loader2, Save } from "lucide-react";
import { useForm } from "react-hook-form";
import {
  createDoctorAction,
  updateDoctorAction,
} from "@/app/dashboard/doctors/actions";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { type DoctorInput, doctorSchema } from "@/lib/validations/party";
import type { Doctor } from "@/types";

export function DoctorForm({ doctor }: { doctor?: Doctor }) {
  const router = useRouter();
  const isEditing = Boolean(doctor);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<DoctorInput>({
    resolver: zodResolver(doctorSchema),
    defaultValues: {
      name: doctor?.name ?? "",
      mobile: doctor?.mobile ?? "",
      registration_no: doctor?.registration_no ?? "",
      specialization: doctor?.specialization ?? "",
      clinic_name: doctor?.clinic_name ?? "",
      address: doctor?.address ?? "",
      is_active: doctor?.is_active ?? true,
    },
  });

  async function onSubmit(values: DoctorInput) {
    setServerError(null);
    const res =
      isEditing && doctor
        ? await updateDoctorAction(doctor.id, values)
        : await createDoctorAction(values);

    if (!res.ok) {
      setServerError(res.error ?? "Unable to save doctor.");
      return;
    }

    router.push("/dashboard/doctors");
    router.refresh();
  }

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
            Doctor Name <span className="text-destructive">*</span>
          </Label>
          <Input
            id="name"
            placeholder="e.g., Dr. Rajesh Sharma"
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
          <Label htmlFor="registration_no">
            Medical Registration No (MCI / State)
          </Label>
          <Input
            id="registration_no"
            placeholder="e.g., MH-45821"
            {...register("registration_no")}
          />
          {errors.registration_no && (
            <p className="text-xs text-destructive">
              {errors.registration_no.message}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="specialization">Specialization</Label>
          <Input
            id="specialization"
            placeholder="e.g., General Physician, Pediatrician"
            {...register("specialization")}
          />
          {errors.specialization && (
            <p className="text-xs text-destructive">
              {errors.specialization.message}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="clinic_name">Clinic / Hospital Name</Label>
          <Input
            id="clinic_name"
            placeholder="e.g., City Care Clinic"
            {...register("clinic_name")}
          />
          {errors.clinic_name && (
            <p className="text-xs text-destructive">
              {errors.clinic_name.message}
            </p>
          )}
        </div>

        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="address">Address</Label>
          <Textarea
            id="address"
            rows={3}
            placeholder="Clinic address & city"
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
            Active prescribing doctor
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
          {isEditing ? "Save Changes" : "Create Doctor"}
        </Button>
        <Link
          href="/dashboard/doctors"
          className={cn(buttonVariants({ variant: "outline" }))}
        >
          Cancel
        </Link>
      </div>
    </form>
  );
}
