"use server";

import { revalidatePath } from "next/cache";
import { getCurrentProfile } from "@/lib/supabase/profile";
import { createClient } from "@/lib/supabase/server";
import {
  type LedgerEntryInput,
  ledgerEntrySchema,
  type PartyInput,
  partySchema,
} from "@/lib/validations/party";
import type { PartyType } from "@/types";

export interface PartyActionResult {
  ok: boolean;
  error?: string;
  message?: string;
  id?: string;
}

function tableFor(partyType: PartyType): "suppliers" | "customers" {
  return partyType === "supplier" ? "suppliers" : "customers";
}

function basePathFor(partyType: PartyType): string {
  return partyType === "supplier"
    ? "/dashboard/suppliers"
    : "/dashboard/customers";
}

function canMutateParty(partyType: PartyType, role: string): boolean {
  if (partyType === "supplier") {
    return role === "owner" || role === "pharmacist";
  }
  return role === "owner" || role === "pharmacist" || role === "cashier";
}

export async function createPartyAction(
  partyType: PartyType,
  rawInput: PartyInput
): Promise<PartyActionResult> {
  const profile = await getCurrentProfile();
  if (!profile) {
    return { ok: false, error: "Session expired. Please sign in again." };
  }
  if (!canMutateParty(partyType, profile.role)) {
    return { ok: false, error: "You do not have permission for this action." };
  }

  const parsed = partySchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid details.",
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from(tableFor(partyType))
    .insert({
      store_id: profile.store_id,
      ...parsed.data,
    })
    .select("id")
    .single();

  if (error || !data) {
    return {
      ok: false,
      error: `Failed to save ${partyType}: ${error?.message ?? "unknown"}`,
    };
  }

  revalidatePath(basePathFor(partyType));
  revalidatePath("/dashboard");
  return { ok: true, id: data.id, message: `"${parsed.data.name}" saved.` };
}

export async function updatePartyAction(
  partyType: PartyType,
  id: string,
  rawInput: PartyInput
): Promise<PartyActionResult> {
  const profile = await getCurrentProfile();
  if (!profile) {
    return { ok: false, error: "Session expired. Please sign in again." };
  }
  if (!canMutateParty(partyType, profile.role)) {
    return { ok: false, error: "You do not have permission for this action." };
  }

  const parsed = partySchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid details.",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from(tableFor(partyType))
    .update(parsed.data)
    .eq("id", id)
    .eq("store_id", profile.store_id);

  if (error) {
    return {
      ok: false,
      error: `Failed to update ${partyType}: ${error.message}`,
    };
  }

  const base = basePathFor(partyType);
  revalidatePath(base);
  revalidatePath(`${base}/${id}`);
  revalidatePath(`${base}/${id}/edit`);
  return { ok: true, id, message: `"${parsed.data.name}" updated.` };
}

export async function deletePartyAction(
  partyType: PartyType,
  id: string
): Promise<PartyActionResult> {
  const profile = await getCurrentProfile();
  if (!profile) {
    return { ok: false, error: "Session expired. Please sign in again." };
  }
  if (profile.role !== "owner") {
    return {
      ok: false,
      error: `Only the store owner can delete a ${partyType}.`,
    };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from(tableFor(partyType))
    .delete()
    .eq("id", id)
    .eq("store_id", profile.store_id);

  if (error) {
    return {
      ok: false,
      error: `Failed to delete ${partyType}: ${error.message}`,
    };
  }

  revalidatePath(basePathFor(partyType));
  revalidatePath("/dashboard");
  return { ok: true, message: `${partyType} deleted.` };
}

export async function createLedgerEntryAction(
  partyType: PartyType,
  partyId: string,
  rawInput: LedgerEntryInput
): Promise<PartyActionResult> {
  const profile = await getCurrentProfile();
  if (!profile) {
    return { ok: false, error: "Session expired. Please sign in again." };
  }
  if (!canMutateParty(partyType, profile.role)) {
    return {
      ok: false,
      error: "You do not have permission to record ledger entries.",
    };
  }

  const parsed = ledgerEntrySchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid ledger entry.",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("party_ledger_entries").insert({
    store_id: profile.store_id,
    party_type: partyType,
    supplier_id: partyType === "supplier" ? partyId : null,
    customer_id: partyType === "customer" ? partyId : null,
    created_by: profile.id,
    ...parsed.data,
  });

  if (error) {
    return {
      ok: false,
      error: `Failed to record ledger entry: ${error.message}`,
    };
  }

  const base = basePathFor(partyType);
  revalidatePath(base);
  revalidatePath(`${base}/${partyId}`);
  revalidatePath("/dashboard/cashbook");
  revalidatePath("/dashboard/reports");
  return { ok: true, message: "Ledger entry recorded." };
}

export async function deleteLedgerEntryAction(
  partyType: PartyType,
  partyId: string,
  entryId: string
): Promise<PartyActionResult> {
  const profile = await getCurrentProfile();
  if (!profile) {
    return { ok: false, error: "Session expired. Please sign in again." };
  }
  if (profile.role !== "owner") {
    return {
      ok: false,
      error: "Only the store owner can delete ledger entries.",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("party_ledger_entries")
    .delete()
    .eq("id", entryId)
    .eq("store_id", profile.store_id);

  if (error) {
    return {
      ok: false,
      error: `Failed to delete ledger entry: ${error.message}`,
    };
  }

  const base = basePathFor(partyType);
  revalidatePath(base);
  revalidatePath(`${base}/${partyId}`);
  revalidatePath("/dashboard/cashbook");
  revalidatePath("/dashboard/reports");
  return { ok: true, message: "Ledger entry deleted." };
}
