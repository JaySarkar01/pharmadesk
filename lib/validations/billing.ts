import { z } from "zod";
import { round2 } from "@/lib/validations/purchase";
import type { ProductUnit, SalePaymentMode } from "@/types";

export const BILL_PAYMENT_MODES = [
  "Cash",
  "UPI",
  "Card",
  "Credit",
  "Bank Transfer",
] as const satisfies readonly SalePaymentMode[];

export const billItemSchema = z
  .object({
    product_id: z.string().uuid("Select a valid medicine"),
    strips: z
      .number({ message: "Enter strips" })
      .int("Strips must be a whole number")
      .min(0, "Strips cannot be negative")
      .max(100000, "Too large"),
    tabs: z
      .number({ message: "Enter tabs" })
      .int("Tabs must be a whole number")
      .min(0, "Tabs cannot be negative")
      .max(100000, "Too large"),
  })
  .refine((item) => item.strips + item.tabs > 0, {
    message: "Quantity must be at least 1 strip or tablet",
    path: ["strips"],
  });

export const createBillSchema = z.object({
  customer_id: z.string().uuid().nullable(),
  doctor_id: z.string().uuid().nullable(),
  payment_mode: z.enum([
    "Cash",
    "UPI",
    "Card",
    "Bank Transfer",
    "Credit",
    "Mixed",
  ]),
  discount_percent: z
    .number({ message: "Enter discount %" })
    .min(0, "Discount % cannot be negative")
    .max(100, "Discount % cannot exceed 100"),
  paid_amount: z
    .number({ message: "Enter received amount" })
    .min(0, "Received amount cannot be negative")
    .max(999999999, "Amount too large"),
  notes: z.string().trim().max(400, "Notes must be under 400 characters"),
  items: z.array(billItemSchema).min(1, "Add at least one medicine to bill"),
});

export type CreateBillInput = z.input<typeof createBillSchema>;

export interface BillingBatchOption {
  id: string;
  batch_no: string;
  expiry_date: string;
  mrp: number;
  qty_available: number;
}

export interface BillingProductOption {
  id: string;
  name: string;
  company: string;
  composition: string;
  hsn_code: string;
  gst_percent: number;
  pack_size: number;
  unit: ProductUnit;
  rack: string;
  schedule: string;
  available_units: number;
  expired_units: number;
  batches: BillingBatchOption[];
}

export interface LineFefoPreview {
  neededUnits: number;
  shortfallUnits: number;
  displayMrp: number;
  grossAmount: number;
  discountAmount: number;
  lineTotal: number;
  taxableAmount: number;
  gstAmount: number;
  splits: Array<{
    batch_no: string;
    expiry_date: string;
    qty: number;
    mrp: number;
  }>;
}

/**
 * Mirrors private.create_bill_core() math in Postgres for exact live FEFO preview.
 */
export function previewLineFefo(
  product: BillingProductOption,
  strips: number,
  tabs: number,
  discountPercent: number
): LineFefoPreview {
  const safeStrips = Math.max(0, Math.floor(Number(strips) || 0));
  const safeTabs = Math.max(0, Math.floor(Number(tabs) || 0));
  const discPct = Math.min(100, Math.max(0, round2(discountPercent)));
  const neededUnits = safeStrips * product.pack_size + safeTabs;

  if (neededUnits <= 0) {
    return {
      neededUnits: 0,
      shortfallUnits: 0,
      displayMrp: product.batches[0]?.mrp ?? 0,
      grossAmount: 0,
      discountAmount: 0,
      lineTotal: 0,
      taxableAmount: 0,
      gstAmount: 0,
      splits: [],
    };
  }

  let remaining = neededUnits;
  let grossAmount = 0;
  let discountAmount = 0;
  let taxableAmount = 0;
  let gstAmount = 0;
  const splits: LineFefoPreview["splits"] = [];

  for (const batch of product.batches) {
    if (remaining <= 0) break;
    if (batch.qty_available <= 0) continue;
    const take = Math.min(remaining, batch.qty_available);
    const lineGross = round2((take * batch.mrp) / product.pack_size);
    const lineDisc = round2((lineGross * discPct) / 100);
    const lineTotal = round2(lineGross - lineDisc);
    const lineTaxable = round2(lineTotal / (1 + product.gst_percent / 100));
    const lineGst = round2(lineTotal - lineTaxable);

    grossAmount = round2(grossAmount + lineGross);
    discountAmount = round2(discountAmount + lineDisc);
    taxableAmount = round2(taxableAmount + lineTaxable);
    gstAmount = round2(gstAmount + lineGst);
    splits.push({
      batch_no: batch.batch_no,
      expiry_date: batch.expiry_date,
      qty: take,
      mrp: batch.mrp,
    });
    remaining -= take;
  }

  // If stock is short, still show estimated MRP from latest/first batch for clarity
  const fallbackMrp = product.batches[0]?.mrp ?? 0;

  return {
    neededUnits,
    shortfallUnits: remaining,
    displayMrp: splits[0]?.mrp ?? fallbackMrp,
    grossAmount,
    discountAmount,
    lineTotal: round2(taxableAmount + gstAmount),
    taxableAmount,
    gstAmount,
    splits,
  };
}
