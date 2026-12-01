export type UserRole = "owner" | "pharmacist" | "cashier";

export interface NavItem {
  label: string;
  href: string;
}

export type ProductUnit =
  | "TAB"
  | "CAP"
  | "SYP"
  | "INJ"
  | "TUBE"
  | "DROPS"
  | "SACHET"
  | "OINT"
  | "OTHER";

export type ProductSchedule = "H" | "H1" | "X" | "OTC";

export interface Product {
  id: string;
  store_id: string;
  name: string;
  company: string;
  composition: string;
  hsn_code: string;
  gst_percent: number;
  pack_size: number;
  unit: ProductUnit;
  rack: string;
  schedule: ProductSchedule;
  reorder_level: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Salt {
  id: string;
  name: string;
  normalized_name: string;
  created_at: string;
  updated_at: string;
}

export interface ProductSaltItem {
  id?: string;
  salt_id?: string;
  name: string;
  strength: string;
  normalized_strength?: string;
  sort_order: number;
}

export interface ProductAlternative {
  id: string;
  name: string;
  company: string;
  composition: string;
  pack_size: number;
  unit: ProductUnit;
  hsn_code: string;
  gst_percent: number;
  rack: string;
  schedule: ProductSchedule;
  mrp: number | null;
  purchase_rate: number | null;
  price_per_tablet: number | null;
  total_available_stock: number;
  nearest_expiry: string | null;
  margin_percent: number | null;
  is_in_stock: boolean;
}

export type BalanceType = "credit" | "debit";
export type PartyType = "supplier" | "customer";

export interface Supplier {
  id: string;
  store_id: string;
  name: string;
  mobile: string;
  address: string;
  gstin: string;
  opening_balance: number;
  opening_balance_type: BalanceType;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Customer {
  id: string;
  store_id: string;
  name: string;
  mobile: string;
  address: string;
  gstin: string;
  opening_balance: number;
  opening_balance_type: BalanceType;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export type LedgerReferenceType =
  | "purchase"
  | "sale"
  | "payment"
  | "receipt"
  | "return"
  | "adjustment"
  | "manual";

export interface PartyLedgerEntry {
  id: string;
  store_id: string;
  party_type: PartyType;
  supplier_id: string | null;
  customer_id: string | null;
  entry_date: string;
  entry_type: BalanceType;
  amount: number;
  reference_type: LedgerReferenceType;
  reference_no: string;
  payment_mode: string;
  notes: string;
  created_by: string | null;
  created_at: string;
}

export interface Doctor {
  id: string;
  store_id: string;
  name: string;
  mobile: string;
  registration_no: string;
  specialization: string;
  clinic_name: string;
  address: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export type PurchasePaymentStatus = "unpaid" | "partial" | "paid";

export interface Batch {
  id: string;
  store_id: string;
  product_id: string;
  batch_no: string;
  expiry_date: string;
  mrp: number;
  purchase_rate: number;
  qty_available: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Purchase {
  id: string;
  store_id: string;
  supplier_id: string;
  invoice_no: string;
  invoice_date: string;
  subtotal: number;
  discount_amount: number;
  taxable_amount: number;
  gst_amount: number;
  round_off: number;
  total_amount: number;
  paid_amount: number;
  payment_status: PurchasePaymentStatus;
  notes: string;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface PurchaseItem {
  id: string;
  store_id: string;
  purchase_id: string;
  product_id: string;
  batch_id: string;
  batch_no: string;
  expiry_date: string;
  pack_size: number;
  qty: number;
  free_qty: number;
  total_base_units: number;
  mrp: number;
  purchase_rate: number;
  discount_percent: number;
  discount_amount: number;
  gst_percent: number;
  taxable_amount: number;
  gst_amount: number;
  line_total: number;
  created_at: string;
}

export type SalePaymentMode =
  | "Cash"
  | "UPI"
  | "Card"
  | "Bank Transfer"
  | "Credit"
  | "Mixed";

export type SaleStatus = "completed" | "cancelled" | "amended";

export interface Sale {
  id: string;
  store_id: string;
  bill_no: string;
  bill_date: string;
  customer_id: string | null;
  doctor_id: string | null;
  payment_mode: SalePaymentMode;
  discount_percent: number;
  subtotal: number;
  discount_amount: number;
  taxable_amount: number;
  gst_amount: number;
  round_off: number;
  total_amount: number;
  paid_amount: number;
  payment_status: PurchasePaymentStatus;
  status: SaleStatus;
  cancelled_at: string | null;
  cancelled_by: string | null;
  cancel_reason: string;
  amended_from_sale_id: string | null;
  notes: string;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface SaleItem {
  id: string;
  store_id: string;
  sale_id: string;
  product_id: string;
  batch_id: string;
  batch_no: string;
  expiry_date: string;
  pack_size: number;
  requested_strips: number;
  requested_tabs: number;
  qty_base_units: number;
  mrp: number;
  unit_price: number;
  gross_amount: number;
  discount_percent: number;
  discount_amount: number;
  gst_percent: number;
  taxable_amount: number;
  gst_amount: number;
  line_total: number;
  created_at: string;
}

export interface SalePayment {
  id: string;
  store_id: string;
  sale_id: string;
  payment_date: string;
  payment_mode: Exclude<SalePaymentMode, "Mixed"> | "Adjustment";
  amount: number;
  reference_no: string;
  notes: string;
  created_by: string | null;
  created_at: string;
}

export type StockAdjustmentReasonType =
  | "damage"
  | "expired_writeoff"
  | "shrinkage"
  | "opening_correction"
  | "count_surplus"
  | "manual";

export interface StockAdjustment {
  id: string;
  store_id: string;
  product_id: string;
  batch_id: string;
  batch_no: string;
  qty_before: number;
  qty_delta: number;
  qty_after: number;
  reason_type: StockAdjustmentReasonType;
  reason: string;
  adjusted_by: string | null;
  created_at: string;
}

export type SalesReturnRefundMode =
  | "Cash"
  | "UPI"
  | "Card"
  | "Bank Transfer"
  | "Ledger Credit";

export type PurchaseReturnSettlementMode =
  | "Ledger Debit"
  | "Cash"
  | "UPI"
  | "Bank Transfer";

export interface SalesReturn {
  id: string;
  store_id: string;
  return_no: string;
  return_date: string;
  sale_id: string;
  customer_id: string | null;
  refund_mode: SalesReturnRefundMode;
  taxable_amount: number;
  gst_amount: number;
  total_amount: number;
  refunded_amount: number;
  reason: string;
  created_by: string | null;
  created_at: string;
}

export interface PurchaseReturn {
  id: string;
  store_id: string;
  return_no: string;
  return_date: string;
  purchase_id: string;
  supplier_id: string;
  settlement_mode: PurchaseReturnSettlementMode;
  taxable_amount: number;
  gst_amount: number;
  total_amount: number;
  reason: string;
  created_by: string | null;
  created_at: string;
}

export type ExpenseCategory =
  | "Rent"
  | "Salary"
  | "Electricity & Utilities"
  | "Transport & Courier"
  | "Packaging & Stationery"
  | "Maintenance & Repairs"
  | "Tea & Refreshments"
  | "License & Compliance"
  | "Miscellaneous";

export type ExpensePaymentMode = "Cash" | "UPI" | "Card" | "Bank Transfer";

export interface Expense {
  id: string;
  store_id: string;
  expense_date: string;
  category: ExpenseCategory;
  payment_mode: ExpensePaymentMode;
  amount: number;
  paid_to: string;
  reference_no: string;
  notes: string;
  created_by: string | null;
  created_at: string;
}

export type ExpiryAlertTier = "expired" | "30d" | "60d" | "90d";

export interface ExpiryAlert {
  id: string;
  store_id: string;
  batch_id: string;
  product_id: string;
  alert_tier: ExpiryAlertTier;
  expiry_date: string;
  qty_available: number;
  value_cost: number;
  is_read: boolean;
  read_at: string | null;
  resolved_at: string | null;
  alert_date: string;
  created_at: string;
  updated_at: string;
}

export type ExpiryReturnStatus = "draft" | "sent" | "credited" | "cancelled";

export interface ExpiryReturn {
  id: string;
  store_id: string;
  return_note_no: string;
  supplier_id: string;
  status: ExpiryReturnStatus;
  sent_date: string;
  credited_date: string | null;
  settlement_mode: string;
  purchase_return_ids: string[];
  purchase_return_nos: string[];
  total_value_at_risk: number;
  notes: string;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface DayClosing {
  id: string;
  store_id: string;
  closing_date: string;
  opening_cash: number;
  cash_sales: number;
  upi_sales: number;
  card_sales: number;
  bank_sales: number;
  credit_bills: number;
  customer_receipts_cash: number;
  customer_receipts_digital: number;
  purchase_return_cash: number;
  sales_refunds_cash: number;
  sales_refunds_digital: number;
  supplier_payments_cash: number;
  supplier_payments_digital: number;
  cash_expenses: number;
  digital_expenses: number;
  expected_closing_cash: number;
  physical_cash_counted: number;
  cash_variance: number;
  notes: string;
  closed_by: string | null;
  closed_at: string;
  updated_at: string;
}

