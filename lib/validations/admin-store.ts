import { z } from "zod";
import { GSTIN_REGEX } from "@/lib/validations/shop-request";

export const STORE_PLANS = [
  "starter",
  "growth",
  "pro",
  "enterprise",
] as const;

export const updateStoreInfoSchema = z.object({
  storeId: z.string().uuid("Invalid store ID"),
  name: z
    .string()
    .trim()
    .min(2, "Store name must be at least 2 characters")
    .max(120, "Store name must be under 120 characters"),
  plan: z
    .string()
    .trim()
    .min(1, "Plan is required")
    .max(40, "Plan must be under 40 characters"),
  owner_name: z
    .string()
    .trim()
    .max(120, "Owner name must be under 120 characters"),
  mobile: z
    .string()
    .trim()
    .max(20, "Mobile number must be under 20 characters"),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .refine((v) => v === "" || z.string().email().safeParse(v).success, {
      message: "Enter a valid email address",
    }),
  address: z
    .string()
    .trim()
    .max(300, "Address must be under 300 characters"),
  city: z.string().trim().max(80, "City must be under 80 characters"),
  state: z.string().trim().max(80, "State must be under 80 characters"),
  gstin: z
    .string()
    .trim()
    .toUpperCase()
    .refine((v) => v === "" || GSTIN_REGEX.test(v), {
      message: "Enter a valid 15-character GSTIN (or leave blank)",
    }),
  drug_license_no: z
    .string()
    .trim()
    .max(60, "Drug license no. must be under 60 characters"),
});

export type UpdateStoreInfoInput = z.input<typeof updateStoreInfoSchema>;

export const adminResetPasswordSchema = z
  .object({
    storeId: z.string().uuid("Invalid store ID"),
    userId: z.string().uuid("Select a store user"),
    mode: z.enum(["generate", "custom", "recovery_link"]),
    customPassword: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.mode === "custom") {
      const pw = data.customPassword ?? "";
      if (pw.length < 8) {
        ctx.addIssue({
          code: "custom",
          path: ["customPassword"],
          message: "Password must be at least 8 characters",
        });
      } else if (pw.length > 128) {
        ctx.addIssue({
          code: "custom",
          path: ["customPassword"],
          message: "Password must be under 128 characters",
        });
      }
    }
  });

export type AdminResetPasswordInput = z.input<typeof adminResetPasswordSchema>;
