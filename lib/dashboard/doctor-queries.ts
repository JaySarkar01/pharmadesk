import "server-only";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { Doctor } from "@/types";

export async function getDoctors(
  search?: string,
  limit = 100
): Promise<Doctor[]> {
  await connection();
  const supabase = await createClient();

  let query = supabase
    .from("doctors")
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

  const { data, error } = await query;
  if (error) {
    console.error("getDoctors error:", error.message);
    return [];
  }

  return (data ?? []) as Doctor[];
}

export async function getDoctorById(id: string): Promise<Doctor | null> {
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("doctors")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (error) {
    console.error("getDoctorById error:", error.message);
    return null;
  }

  return data as Doctor | null;
}
