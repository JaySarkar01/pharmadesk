import { z } from "zod";
import {
  GSTIN_REGEX,
  normalizeIndianMobile,
} from "@/lib/validations/shop-request";

export const BALANCE_TYPES = ["credit", "debit"] as const;

export const LEDGER_REFERENCE_TYPES = [
  "purchase",
  "sale",
  "payment",
  "receipt",
  "return",
  "adjustment",
  "manual",
] as const;

export const PAYMENT_MODES = [
  "Cash",
  "UPI",
  "Bank Transfer",
  "Cheque",
  "Card",
  "Adjustment",
] as const;

export const partySchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Name must be at least 2 characters")
    .max(150, "Name must be under 150 characters"),
  mobile: z
    .string()
    .trim()
    .transform((val) => (val === "" ? "" : normalizeIndianMobile(val)))
    .refine((val) => val === "" || /^[6-9]\d{9}$/.test(val), {
      message: "Enter a valid 10-digit Indian mobile number or leave blank",
    }),
  address: z
    .string()
    .trim()
    .max(400, "Address must be under 400 characters"),
  gstin: z
    .string()
    .trim()
    .transform((val) => val.toUpperCase())
    .refine((val) => val === "" || GSTIN_REGEX.test(val), {
      message: "Enter a valid 15-character GSTIN or leave blank",
    }),
  opening_balance: z
    .number({ message: "Enter a valid opening balance" })
    .min(0, "Opening balance cannot be negative")
    .max(999999999, "Amount is too large"),
  opening_balance_type: z.enum(BALANCE_TYPES),
  is_active: z.boolean(),
});

export type PartyInput = z.input<typeof partySchema>;
export type PartyValues = z.output<typeof partySchema>;

export const ledgerEntrySchema = z.object({
  entry_date: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Select a valid date"),
  entry_type: z.enum(BALANCE_TYPES),
  amount: z
    .number({ message: "Enter a valid amount" })
    .positive("Amount must be greater than 0")
    .max(999999999, "Amount is too large"),
  reference_type: z.enum(LEDGER_REFERENCE_TYPES),
  reference_no: z
    .string()
    .trim()
    .max(60, "Reference number must be under 60 characters"),
  payment_mode: z
    .string()
    .trim()
    .max(40, "Payment mode must be under 40 characters"),
  notes: z.string().trim().max(300, "Notes must be under 300 characters"),
});

export type LedgerEntryInput = z.input<typeof ledgerEntrySchema>;
export type LedgerEntryValues = z.output<typeof ledgerEntrySchema>;

export const doctorSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Doctor name must be at least 2 characters")
    .max(150, "Doctor name must be under 150 characters"),
  mobile: z
    .string()
    .trim()
    .transform((val) => (val === "" ? "" : normalizeIndianMobile(val)))
    .refine((val) => val === "" || /^[6-9]\d{9}$/.test(val), {
      message: "Enter a valid 10-digit Indian mobile number or leave blank",
    }),
  registration_no: z
    .string()
    .trim()
    .max(80, "Registration number must be under 80 characters"),
  specialization: z
    .string()
    .trim()
    .max(100, "Specialization must be under 100 characters"),
  clinic_name: z
    .string()
    .trim()
    .max(150, "Clinic / hospital name must be under 150 characters"),
  address: z
    .string()
    .trim()
    .max(400, "Address must be under 400 characters"),
  is_active: z.boolean(),
});

export type DoctorInput = z.input<typeof doctorSchema>;
export type DoctorValues = z.output<typeof doctorSchema>;
