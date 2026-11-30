import type { BalanceType, PartyLedgerEntry, PartyType } from "@/types";

export interface BalanceSummary {
  openingSigned: number;
  totalCredit: number;
  totalDebit: number;
  closingSigned: number;
  closingAmount: number;
  closingType: BalanceType | "settled";
}

export interface LedgerRowWithBalance {
  id: string;
  entry_date: string;
  isOpening: boolean;
  reference_type: string;
  reference_no: string;
  payment_mode: string;
  notes: string;
  debit: number;
  credit: number;
  runningSigned: number;
  runningAmount: number;
  runningType: BalanceType | "settled";
}

/**
 * Signed convention:
 *   Credit = +amount, Debit = -amount
 *   Suppliers: +Credit = Payable to supplier, -Debit = Advance with supplier
 *   Customers: -Debit = Receivable from customer, +Credit = Advance from customer
 */
export function signedAmount(amount: number, type: BalanceType): number {
  const num = Number(amount) || 0;
  return type === "credit" ? num : -num;
}

export function describeSignedBalance(
  signed: number,
  partyType: PartyType
): { amount: number; type: BalanceType | "settled"; label: string } {
  const rounded = Math.round(signed * 100) / 100;
  if (rounded === 0) {
    return { amount: 0, type: "settled", label: "Settled" };
  }
  const abs = Math.abs(rounded);
  if (rounded > 0) {
    return {
      amount: abs,
      type: "credit",
      label: partyType === "supplier" ? "Payable (Cr)" : "Advance (Cr)",
    };
  }
  return {
    amount: abs,
    type: "debit",
    label: partyType === "supplier" ? "Advance (Dr)" : "Receivable (Dr)",
  };
}

export function formatInr(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function computeBalanceSummary(
  openingBalance: number,
  openingType: BalanceType,
  entries: Array<Pick<PartyLedgerEntry, "entry_type" | "amount">>
): BalanceSummary {
  const openingSigned = signedAmount(openingBalance, openingType);
  let totalCredit = openingType === "credit" ? Number(openingBalance) || 0 : 0;
  let totalDebit = openingType === "debit" ? Number(openingBalance) || 0 : 0;
  let running = openingSigned;

  for (const e of entries) {
    const amt = Number(e.amount) || 0;
    if (e.entry_type === "credit") {
      totalCredit += amt;
      running += amt;
    } else {
      totalDebit += amt;
      running -= amt;
    }
  }

  const closingSigned = Math.round(running * 100) / 100;
  const closingType: BalanceType | "settled" =
    closingSigned === 0 ? "settled" : closingSigned > 0 ? "credit" : "debit";

  return {
    openingSigned,
    totalCredit: Math.round(totalCredit * 100) / 100,
    totalDebit: Math.round(totalDebit * 100) / 100,
    closingSigned,
    closingAmount: Math.abs(closingSigned),
    closingType,
  };
}

export function buildLedgerTimeline(
  openingBalance: number,
  openingType: BalanceType,
  entries: PartyLedgerEntry[]
): LedgerRowWithBalance[] {
  const rows: LedgerRowWithBalance[] = [];
  let running = 0;

  if (Number(openingBalance) > 0) {
    const amt = Number(openingBalance);
    running = signedAmount(amt, openingType);
    rows.push({
      id: "opening-balance",
      entry_date: "",
      isOpening: true,
      reference_type: "opening",
      reference_no: "OPENING",
      payment_mode: "",
      notes: "Opening Balance",
      debit: openingType === "debit" ? amt : 0,
      credit: openingType === "credit" ? amt : 0,
      runningSigned: running,
      runningAmount: Math.abs(running),
      runningType: openingType,
    });
  }

  for (const e of entries) {
    const amt = Number(e.amount);
    running = Math.round((running + signedAmount(amt, e.entry_type)) * 100) / 100;
    rows.push({
      id: e.id,
      entry_date: e.entry_date,
      isOpening: false,
      reference_type: e.reference_type,
      reference_no: e.reference_no,
      payment_mode: e.payment_mode,
      notes: e.notes,
      debit: e.entry_type === "debit" ? amt : 0,
      credit: e.entry_type === "credit" ? amt : 0,
      runningSigned: running,
      runningAmount: Math.abs(running),
      runningType: running === 0 ? "settled" : running > 0 ? "credit" : "debit",
    });
  }

  return rows;
}
