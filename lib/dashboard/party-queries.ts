import "server-only";
import { connection } from "next/server";
import {
  type BalanceSummary,
  computeBalanceSummary,
} from "@/lib/dashboard/ledger-utils";
import { createClient } from "@/lib/supabase/server";
import type {
  Customer,
  PartyLedgerEntry,
  PartyType,
  Supplier,
} from "@/types";

export type PartyRecord = Supplier | Customer;

export interface PartyWithBalance {
  id: string;
  store_id: string;
  name: string;
  mobile: string;
  address: string;
  gstin: string;
  opening_balance: number;
  opening_balance_type: "credit" | "debit";
  is_active: boolean;
  created_at: string;
  updated_at: string;
  balance: BalanceSummary;
}

function tableForParty(partyType: PartyType): "suppliers" | "customers" {
  return partyType === "supplier" ? "suppliers" : "customers";
}

function fkColumnForParty(
  partyType: PartyType
): "supplier_id" | "customer_id" {
  return partyType === "supplier" ? "supplier_id" : "customer_id";
}

export async function getPartiesWithBalance(
  partyType: PartyType,
  search?: string,
  limit = 100
): Promise<PartyWithBalance[]> {
  await connection();
  const supabase = await createClient();
  const table = tableForParty(partyType);
  const fkCol = fkColumnForParty(partyType);

  let query = supabase
    .from(table)
    .select("*")
    .order("name", { ascending: true })
    .limit(limit);

  const trimmed = search?.trim();
  if (trimmed) {
    const terms = trimmed.split(/\s+/).filter(Boolean).slice(0, 5);
    for (const term of terms) {
      const safeTerm = term.replace(/[%_\\]/g, "\\$&");
      query = query.ilike("search_text", `%${safeTerm}%`);
    }
  }

  const { data: parties, error } = await query;
  if (error || !parties) {
    if (error) console.error(`getPartiesWithBalance(${table}):`, error.message);
    return [];
  }

  if (parties.length === 0) return [];

  const ids = parties.map((p) => p.id);
  const { data: entries, error: ledErr } = await supabase
    .from("party_ledger_entries")
    .select("supplier_id, customer_id, entry_type, amount")
    .eq("party_type", partyType)
    .in(fkCol, ids);

  if (ledErr) {
    console.error("getPartiesWithBalance ledger fetch:", ledErr.message);
  }

  const entriesByParty = new Map<
    string,
    Array<Pick<PartyLedgerEntry, "entry_type" | "amount">>
  >();
  for (const row of entries ?? []) {
    const key =
      partyType === "supplier" ? row.supplier_id : row.customer_id;
    if (!key) continue;
    const list = entriesByParty.get(key) ?? [];
    list.push({
      entry_type: row.entry_type as "credit" | "debit",
      amount: Number(row.amount),
    });
    entriesByParty.set(key, list);
  }

  return (parties as PartyRecord[]).map((p) => ({
    ...p,
    opening_balance: Number(p.opening_balance),
    balance: computeBalanceSummary(
      Number(p.opening_balance),
      p.opening_balance_type,
      entriesByParty.get(p.id) ?? []
    ),
  }));
}

export async function getPartyById(
  partyType: PartyType,
  id: string
): Promise<PartyRecord | null> {
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from(tableForParty(partyType))
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (error) {
    console.error(`getPartyById(${partyType}):`, error.message);
    return null;
  }

  if (!data) return null;
  return {
    ...(data as PartyRecord),
    opening_balance: Number(data.opening_balance),
  };
}

export async function getPartyLedger(
  partyType: PartyType,
  partyId: string
): Promise<{
  party: PartyRecord;
  entries: PartyLedgerEntry[];
  summary: BalanceSummary;
} | null> {
  await connection();
  const party = await getPartyById(partyType, partyId);
  if (!party) return null;

  const supabase = await createClient();
  const fkCol = fkColumnForParty(partyType);

  const { data, error } = await supabase
    .from("party_ledger_entries")
    .select("*")
    .eq("party_type", partyType)
    .eq(fkCol, partyId)
    .order("entry_date", { ascending: true })
    .order("created_at", { ascending: true })
    .limit(1000);

  if (error) {
    console.error("getPartyLedger error:", error.message);
  }

  const entries = ((data ?? []) as PartyLedgerEntry[]).map((e) => ({
    ...e,
    amount: Number(e.amount),
  }));

  const summary = computeBalanceSummary(
    party.opening_balance,
    party.opening_balance_type,
    entries
  );

  return { party, entries, summary };
}
