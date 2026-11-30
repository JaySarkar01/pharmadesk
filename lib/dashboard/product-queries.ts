import "server-only";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { Product } from "@/types";

export async function getProducts(
  search?: string,
  schedule?: string,
  limit = 100
): Promise<Product[]> {
  await connection();
  const supabase = await createClient();

  let query = supabase
    .from("products")
    .select("*")
    .order("name", { ascending: true })
    .limit(limit);

  if (schedule && ["OTC", "H", "H1", "X"].includes(schedule)) {
    query = query.eq("schedule", schedule);
  }

  const trimmed = search?.trim();
  if (trimmed) {
    // Split multi-word searches so "dolo 650" or "azithro cipla" hits the trigram index
    const terms = trimmed.split(/\s+/).filter(Boolean).slice(0, 5);
    for (const term of terms) {
      const safeTerm = term.replace(/[%_\\]/g, "\\$&");
      query = query.ilike("search_text", `%${safeTerm}%`);
    }
  }

  const { data, error } = await query;
  if (error) {
    console.error("getProducts error:", error.message);
    return [];
  }

  return (data ?? []) as Product[];
}

export async function getProductById(id: string): Promise<Product | null> {
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("products")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (error) {
    console.error("getProductById error:", error.message);
    return null;
  }

  return data as Product | null;
}

export async function getProductsForExport(): Promise<Product[]> {
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("products")
    .select("*")
    .order("name", { ascending: true })
    .limit(5000);

  if (error) {
    console.error("getProductsForExport error:", error.message);
    return [];
  }

  return (data ?? []) as Product[];
}
