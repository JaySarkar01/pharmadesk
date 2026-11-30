import { z } from "zod";
import type { ProductSchedule, ProductUnit } from "@/types";

export const PRODUCT_UNITS = [
  "TAB",
  "CAP",
  "SYP",
  "INJ",
  "TUBE",
  "DROPS",
  "SACHET",
  "OINT",
  "OTHER",
] as const satisfies readonly ProductUnit[];

export const PRODUCT_SCHEDULES = [
  "OTC",
  "H",
  "H1",
  "X",
] as const satisfies readonly ProductSchedule[];

export const GST_RATES = [0, 5, 12, 18, 28] as const;

export const UNIT_LABELS: Record<ProductUnit, string> = {
  TAB: "Tablet (Strip)",
  CAP: "Capsule (Strip)",
  SYP: "Syrup (Bottle)",
  INJ: "Injection (Vial/Amp)",
  TUBE: "Tube",
  DROPS: "Drops",
  SACHET: "Sachet",
  OINT: "Ointment",
  OTHER: "Other",
};

export const SCHEDULE_LABELS: Record<ProductSchedule, string> = {
  OTC: "OTC (Over the Counter)",
  H: "Schedule H (Rx)",
  H1: "Schedule H1 (Strict Rx)",
  X: "Schedule X (Narcotic/Psychotropic)",
};

export const productSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Medicine name must be at least 2 characters")
    .max(150, "Medicine name must be under 150 characters"),
  company: z
    .string()
    .trim()
    .max(120, "Company name must be under 120 characters"),
  composition: z
    .string()
    .trim()
    .max(300, "Salt / composition must be under 300 characters"),
  hsn_code: z
    .string()
    .trim()
    .max(20, "HSN code must be under 20 characters")
    .refine((val) => val === "" || /^\d{4,8}$/.test(val), {
      message: "HSN code must be 4 to 8 digits or blank",
    }),
  gst_percent: z
    .number({ message: "Enter a valid GST %" })
    .min(0, "GST % cannot be negative")
    .max(100, "GST % cannot exceed 100"),
  pack_size: z
    .number({ message: "Enter a valid pack size" })
    .int("Pack size must be a whole number")
    .min(1, "Pack size must be at least 1")
    .max(10000, "Pack size is too large"),
  unit: z.enum(PRODUCT_UNITS),
  rack: z.string().trim().max(40, "Rack location must be under 40 characters"),
  schedule: z.enum(PRODUCT_SCHEDULES),
  reorder_level: z
    .number({ message: "Enter a valid reorder level" })
    .int("Reorder level must be a whole number")
    .min(0, "Reorder level cannot be negative")
    .max(1000000, "Reorder level is too large"),
  is_active: z.boolean(),
});

export type ProductInput = z.input<typeof productSchema>;
export type ProductValues = z.output<typeof productSchema>;
