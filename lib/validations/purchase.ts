import { z } from "zod";
import { PAYMENT_MODES } from "@/lib/validations/party";

export const purchaseLineItemSchema = z
  .object({
    product_id: z.string().uuid("Select a medicine"),
    batch_no: z
      .string()
      .trim()
      .min(1, "Batch no. is required")
      .max(60, "Batch no. must be under 60 characters"),
    expiry_date: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid expiry date"),
    mrp: z
      .number({ message: "Enter MRP" })
      .min(0, "MRP cannot be negative")
      .max(9999999, "MRP too large"),
    purchase_rate: z
      .number({ message: "Enter rate" })
      .min(0, "Rate cannot be negative")
      .max(9999999, "Rate too large"),
    qty: z
      .number({ message: "Enter qty" })
      .int("Qty must be a whole number")
      .min(0, "Qty cannot be negative")
      .max(1000000, "Qty too large"),
    free_qty: z
      .number({ message: "Enter free qty" })
      .int("Free qty must be a whole number")
      .min(0, "Free qty cannot be negative")
      .max(1000000, "Free qty too large"),
    discount_percent: z
      .number({ message: "Enter discount %" })
      .min(0, "Discount % cannot be negative")
      .max(100, "Discount % cannot exceed 100"),
    gst_percent: z
      .number({ message: "Enter GST %" })
      .min(0, "GST % cannot be negative")
      .max(100, "GST % cannot exceed 100"),
  })
  .refine((line) => line.qty + line.free_qty > 0, {
    message: "Qty + Free Qty must be greater than 0",
    path: ["qty"],
  });

export const purchaseSchema = z.object({
  supplier_id: z.string().uuid("Select a supplier"),
  invoice_no: z
    .string()
    .trim()
    .min(1, "Supplier invoice number is required")
    .max(80, "Invoice number must be under 80 characters"),
  invoice_date: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Select a valid invoice date"),
  notes: z.string().trim().max(400, "Notes must be under 400 characters"),
  paid_amount: z
    .number({ message: "Enter paid amount" })
    .min(0, "Paid amount cannot be negative")
    .max(999999999, "Amount too large"),
  payment_mode: z.string().trim().max(40),
  items: z
    .array(purchaseLineItemSchema)
    .min(1, "Add at least one medicine line item"),
});

export type PurchaseLineItemInput = z.input<typeof purchaseLineItemSchema>;
export type PurchaseInput = z.input<typeof purchaseSchema>;
export type PurchaseValues = z.output<typeof purchaseSchema>;

export const supplierPaymentSchema = z.object({
  supplier_id: z.string().uuid("Select a supplier"),
  purchase_id: z.string().optional(),
  payment_date: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Select a valid payment date"),
  amount: z
    .number({ message: "Enter payment amount" })
    .positive("Payment amount must be greater than 0")
    .max(999999999, "Amount too large"),
  payment_mode: z.enum(PAYMENT_MODES),
  reference_no: z
    .string()
    .trim()
    .max(60, "Reference number must be under 60 characters"),
  notes: z.string().trim().max(300, "Notes must be under 300 characters"),
});

export type SupplierPaymentInput = z.input<typeof supplierPaymentSchema>;

export function round2(val: number): number {
  return Math.round(((Number(val) || 0) + Number.EPSILON) * 100) / 100;
}

export function calculateLineAmounts(line: {
  qty: number;
  purchase_rate: number;
  discount_percent: number;
  gst_percent: number;
}) {
  const qty = Math.max(0, Number(line.qty) || 0);
  const rate = Math.max(0, Number(line.purchase_rate) || 0);
  const discPct = Math.min(100, Math.max(0, Number(line.discount_percent) || 0));
  const gstPct = Math.min(100, Math.max(0, Number(line.gst_percent) || 0));

  const gross = round2(qty * rate);
  const discount = round2((gross * discPct) / 100);
  const taxable = round2(gross - discount);
  const gst = round2((taxable * gstPct) / 100);
  const total = round2(taxable + gst);

  return { gross, discount, taxable, gst, total };
}

export function calculatePurchaseTotals(
  items: Array<{
    qty: number;
    purchase_rate: number;
    discount_percent: number;
    gst_percent: number;
  }>
) {
  let subtotal = 0;
  let discountAmount = 0;
  let taxableAmount = 0;
  let gstAmount = 0;

  for (const item of items) {
    const calc = calculateLineAmounts(item);
    subtotal += calc.gross;
    discountAmount += calc.discount;
    taxableAmount += calc.taxable;
    gstAmount += calc.gst;
  }

  subtotal = round2(subtotal);
  discountAmount = round2(discountAmount);
  taxableAmount = round2(taxableAmount);
  gstAmount = round2(gstAmount);
  const totalAmount = round2(taxableAmount + gstAmount);

  return { subtotal, discountAmount, taxableAmount, gstAmount, totalAmount };
}
