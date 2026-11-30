import { z } from "zod";
import type { ExpenseCategory, ExpensePaymentMode } from "@/types";

export const EXPENSE_CATEGORIES = [
  "Rent",
  "Salary",
  "Electricity & Utilities",
  "Transport & Courier",
  "Packaging & Stationery",
  "Maintenance & Repairs",
  "Tea & Refreshments",
  "License & Compliance",
  "Miscellaneous",
] as const satisfies readonly ExpenseCategory[];

export const CASHBOOK_PAYMENT_MODES = [
  "Cash",
  "UPI",
  "Card",
  "Bank Transfer",
] as const satisfies readonly ExpensePaymentMode[];

export const createExpenseSchema = z.object({
  expense_date: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Select a valid expense date"),
  category: z.enum(EXPENSE_CATEGORIES),
  payment_mode: z.enum(CASHBOOK_PAYMENT_MODES),
  amount: z
    .number({ message: "Enter amount" })
    .positive("Amount must be greater than zero")
    .max(99999999, "Amount too large"),
  paid_to: z.string().trim().max(120, "Paid to must be under 120 characters"),
  reference_no: z
    .string()
    .trim()
    .max(80, "Reference no. must be under 80 characters"),
  notes: z.string().trim().max(300, "Notes must be under 300 characters"),
});

export type CreateExpenseInput = z.input<typeof createExpenseSchema>;

export const closeDaySchema = z.object({
  closing_date: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Select a valid closing date"),
  opening_cash: z
    .number({ message: "Enter opening cash" })
    .min(0, "Opening cash cannot be negative")
    .max(99999999, "Amount too large")
    .nullable(),
  physical_cash_counted: z
    .number({ message: "Enter physical cash counted" })
    .min(0, "Physical cash cannot be negative")
    .max(99999999, "Amount too large"),
  notes: z.string().trim().max(400, "Notes must be under 400 characters"),
});

export type CloseDayInput = z.input<typeof closeDaySchema>;
