import { z } from "zod";
import type {
  PurchaseReturnSettlementMode,
  SalesReturnRefundMode,
} from "@/types";

export const SALES_REFUND_MODES = [
  "Cash",
  "UPI",
  "Card",
  "Bank Transfer",
  "Ledger Credit",
] as const satisfies readonly SalesReturnRefundMode[];

export const PURCHASE_RETURN_MODES = [
  "Ledger Debit",
  "Cash",
  "UPI",
  "Bank Transfer",
] as const satisfies readonly PurchaseReturnSettlementMode[];

export const salesReturnItemSchema = z.object({
  sale_item_id: z.string().uuid("Invalid sale line"),
  qty_base_units: z
    .number({ message: "Enter return qty" })
    .int("Quantity must be a whole number")
    .positive("Return quantity must be greater than 0"),
});

export const createSalesReturnSchema = z.object({
  sale_id: z.string().uuid("Select a bill"),
  refund_mode: z.enum(SALES_REFUND_MODES),
  reason: z.string().trim().max(300, "Reason must be under 300 characters"),
  items: z
    .array(salesReturnItemSchema)
    .min(1, "Select at least one item to return"),
});

export type CreateSalesReturnInput = z.input<typeof createSalesReturnSchema>;

export const purchaseReturnItemSchema = z.object({
  purchase_item_id: z.string().uuid("Invalid purchase line"),
  qty_base_units: z
    .number({ message: "Enter return qty" })
    .int("Quantity must be a whole number")
    .positive("Return quantity must be greater than 0"),
});

export const createPurchaseReturnSchema = z.object({
  purchase_id: z.string().uuid("Select a purchase invoice"),
  return_date: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Select a valid date"),
  settlement_mode: z.enum(PURCHASE_RETURN_MODES),
  reason: z.string().trim().max(300, "Reason must be under 300 characters"),
  items: z
    .array(purchaseReturnItemSchema)
    .min(1, "Select at least one item to return"),
});

export type CreatePurchaseReturnInput = z.input<
  typeof createPurchaseReturnSchema
>;
