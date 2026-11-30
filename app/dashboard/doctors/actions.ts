"use server";

import { revalidatePath } from "next/cache";
import { getCurrentProfile } from "@/lib/supabase/profile";
import { createClient } from "@/lib/supabase/server";
import { type DoctorInput, doctorSchema } from "@/lib/validations/party";

export interface DoctorActionResult {
  ok: boolean;
  error?: string;
  message?: string;
}

export async function createDoctorAction(
  rawInput: DoctorInput
): Promise<DoctorActionResult> {
  const profile = await getCurrentProfile();
  if (!profile) {
    return { ok: false, error: "Session expired. Please sign in again." };
  }

  const parsed = doctorSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid doctor details.",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("doctors").insert({
    store_id: profile.store_id,
    ...parsed.data,
  });

  if (error) {
    return { ok: false, error: `Failed to save doctor: ${error.message}` };
  }

  revalidatePath("/dashboard/doctors");
  revalidatePath("/dashboard");
  return { ok: true, message: `"${parsed.data.name}" saved.` };
}

export async function updateDoctorAction(
  id: string,
  rawInput: DoctorInput
): Promise<DoctorActionResult> {
  const profile = await getCurrentProfile();
  if (!profile) {
    return { ok: false, error: "Session expired. Please sign in again." };
  }

  const parsed = doctorSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid doctor details.",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("doctors")
    .update(parsed.data)
    .eq("id", id)
    .eq("store_id", profile.store_id);

  if (error) {
    return { ok: false, error: `Failed to update doctor: ${error.message}` };
  }

  revalidatePath("/dashboard/doctors");
  revalidatePath(`/dashboard/doctors/${id}/edit`);
  return { ok: true, message: `"${parsed.data.name}" updated.` };
}

export async function deleteDoctorAction(
  id: string
): Promise<DoctorActionResult> {
  const profile = await getCurrentProfile();
  if (!profile) {
    return { ok: false, error: "Session expired. Please sign in again." };
  }
  if (profile.role !== "owner") {
    return { ok: false, error: "Only the store owner can delete doctors." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("doctors")
    .delete()
    .eq("id", id)
    .eq("store_id", profile.store_id);

  if (error) {
    return { ok: false, error: `Failed to delete doctor: ${error.message}` };
  }

  revalidatePath("/dashboard/doctors");
  revalidatePath("/dashboard");
  return { ok: true, message: "Doctor deleted." };
}
