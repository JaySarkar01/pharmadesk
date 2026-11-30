import { z } from "zod";
import type { StockAdjustmentReasonType } from "@/types";

export const ADJUSTMENT_REASON_TYPES = [
  "damage",
  "expired_writeoff",
  "shrinkage",
  "opening_correction",
  "count_surplus",
  "manual",
] as const satisfies readonly StockAdjustmentReasonType[];

export const ADJUSTMENT_REASON_LABELS: Record<
  StockAdjustmentReasonType,
  string
> = {
  damage: "Damaged / Broken",
  expired_writeoff: "Expired Write-Off",
  shrinkage: "Shortage / Shrinkage",
  opening_correction: "Opening Stock Correction",
  count_surplus: "Physical Count Surplus",
  manual: "Manual Adjustment",
};

export const stockAdjustmentSchema = z.object({
  batch_id: z.string().uuid("Select a valid batch"),
  qty_delta: z
    .number({ message: "Enter adjustment quantity" })
    .int("Quantity must be a whole number (base units)")
    .refine((n) => n !== 0, {
      message: "Adjustment quantity cannot be 0",
    }),
  reason_type: z.enum(ADJUSTMENT_REASON_TYPES),
  reason: z
    .string()
    .trim()
    .min(2, "Please provide a reason (at least 2 characters)")
    .max(300, "Reason must be under 300 characters"),
});

export type StockAdjustmentInput = z.input<typeof stockAdjustmentSchema>;
