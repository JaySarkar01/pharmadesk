"use server";

import { revalidatePath } from "next/cache";
import { getCurrentProfile } from "@/lib/supabase/profile";
import { createClient } from "@/lib/supabase/server";
import {
  normalizeSaltName,
  normalizeSaltStrength,
  parseCompositionToSalts,
  type ProductInput,
  productSchema,
} from "@/lib/validations/product";

export interface ProductActionResult {
  ok: boolean;
  error?: string;
  message?: string;
  insertedCount?: number;
  skippedCount?: number;
}

function canManageCatalog(role: string): boolean {
  return role === "owner" || role === "pharmacist";
}

async function saveProductSalts(
  supabase: Awaited<ReturnType<typeof createClient>>,
  storeId: string,
  productId: string,
  rawSalts: Array<{ name: string; strength?: string }>
): Promise<string | null> {
  const cleaned: Array<{ name: string; norm: string; strength: string }> = [];
  const seen = new Set<string>();

  for (const item of rawSalts) {
    const name = item.name.trim().replace(/\s+/g, " ");
    if (!name) continue;
    const norm = normalizeSaltName(name);
    if (seen.has(norm)) {
      return `Duplicate salt "${name}" in composition.`;
    }
    seen.add(norm);
    cleaned.push({
      name,
      norm,
      strength: normalizeSaltStrength(item.strength ?? ""),
    });
  }

  // Delete existing mappings first (RLS ensures owner/pharmacist in active store)
  const { error: delErr } = await supabase
    .from("product_salts")
    .delete()
    .eq("product_id", productId)
    .eq("store_id", storeId);

  if (delErr) {
    return `Failed clearing previous salts: ${delErr.message}`;
  }

  if (cleaned.length === 0) {
    return null;
  }

  const norms = cleaned.map((c) => c.norm);
  const { data: existingSalts, error: selectErr } = await supabase
    .from("salts")
    .select("id, normalized_name")
    .in("normalized_name", norms);

  if (selectErr) {
    return `Failed loading salts catalog: ${selectErr.message}`;
  }

  const saltIdByNorm = new Map<string, string>(
    (existingSalts ?? []).map((s) => [String(s.normalized_name), String(s.id)])
  );

  const missing = cleaned.filter((c) => !saltIdByNorm.has(c.norm));
  if (missing.length > 0) {
    const { data: insertedSalts, error: insErr } = await supabase
      .from("salts")
      .insert(missing.map((m) => ({ name: m.name })))
      .select("id, normalized_name");

    if (insErr) {
      // Handle race condition if another user inserted the same salt concurrently
      if (insErr.code === "23505") {
        const { data: refetch, error: refetchErr } = await supabase
          .from("salts")
          .select("id, normalized_name")
          .in("normalized_name", norms);
        if (refetchErr) {
          return `Failed resolving salt names: ${refetchErr.message}`;
        }
        for (const s of refetch ?? []) {
          saltIdByNorm.set(String(s.normalized_name), String(s.id));
        }
      } else {
        return `Failed saving salt definitions: ${insErr.message}`;
      }
    } else {
      for (const s of insertedSalts ?? []) {
        saltIdByNorm.set(String(s.normalized_name), String(s.id));
      }
    }
  }

  const rowsToInsert = cleaned.map((c, idx) => {
    const saltId = saltIdByNorm.get(c.norm);
    if (!saltId) {
      throw new Error(`Unable to resolve salt ID for "${c.name}"`);
    }
    return {
      store_id: storeId,
      product_id: productId,
      salt_id: saltId,
      strength: c.strength,
      sort_order: idx,
    };
  });

  const { error: linkErr } = await supabase
    .from("product_salts")
    .insert(rowsToInsert);

  if (linkErr) {
    return `Failed saving product salt composition: ${linkErr.message}`;
  }

  return null;
}

export async function createProductAction(
  rawInput: ProductInput
): Promise<ProductActionResult> {
  const profile = await getCurrentProfile();
  if (!profile) {
    return { ok: false, error: "Session expired. Please sign in again." };
  }
  if (!canManageCatalog(profile.role)) {
    return {
      ok: false,
      error: "Only owners and pharmacists can add products.",
    };
  }

  const parsed = productSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid product details.",
    };
  }

  const { salts, ...productFields } = parsed.data;
  const supabase = await createClient();
  const { data: created, error } = await supabase
    .from("products")
    .insert({
      store_id: profile.store_id,
      ...productFields,
    })
    .select("id")
    .single();

  if (error || !created) {
    return {
      ok: false,
      error: `Failed to add product: ${error?.message ?? "Unknown error"}`,
    };
  }

  if (salts !== undefined) {
    const saltErr = await saveProductSalts(
      supabase,
      profile.store_id,
      String(created.id),
      salts
    );
    if (saltErr) {
      return { ok: false, error: saltErr };
    }
  }

  revalidatePath("/dashboard/products");
  revalidatePath("/dashboard/salt-search");
  revalidatePath("/dashboard/billing");
  revalidatePath("/dashboard");
  return { ok: true, message: `"${productFields.name}" added.` };
}

export async function updateProductAction(
  id: string,
  rawInput: ProductInput
): Promise<ProductActionResult> {
  const profile = await getCurrentProfile();
  if (!profile) {
    return { ok: false, error: "Session expired. Please sign in again." };
  }
  if (!canManageCatalog(profile.role)) {
    return {
      ok: false,
      error: "Only owners and pharmacists can edit products.",
    };
  }

  const parsed = productSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid product details.",
    };
  }

  const { salts, ...productFields } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase
    .from("products")
    .update(productFields)
    .eq("id", id)
    .eq("store_id", profile.store_id);

  if (error) {
    return { ok: false, error: `Failed to update product: ${error.message}` };
  }

  const targetSalts =
    salts !== undefined ? salts : parseCompositionToSalts(productFields.composition);
  const saltErr = await saveProductSalts(
    supabase,
    profile.store_id,
    id,
    targetSalts
  );
  if (saltErr) {
    return { ok: false, error: saltErr };
  }

  revalidatePath("/dashboard/products");
  revalidatePath(`/dashboard/products/${id}/edit`);
  revalidatePath("/dashboard/salt-search");
  revalidatePath("/dashboard/billing");
  return { ok: true, message: `"${productFields.name}" updated.` };
}

export async function deleteProductAction(
  id: string
): Promise<ProductActionResult> {
  const profile = await getCurrentProfile();
  if (!profile) {
    return { ok: false, error: "Session expired. Please sign in again." };
  }
  if (profile.role !== "owner") {
    return { ok: false, error: "Only the store owner can delete products." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("products")
    .delete()
    .eq("id", id)
    .eq("store_id", profile.store_id);

  if (error) {
    return { ok: false, error: `Failed to delete product: ${error.message}` };
  }

  revalidatePath("/dashboard/products");
  revalidatePath("/dashboard/salt-search");
  revalidatePath("/dashboard/billing");
  revalidatePath("/dashboard");
  return { ok: true, message: "Product deleted." };
}

export async function importProductsAction(
  rows: ProductInput[]
): Promise<ProductActionResult> {
  const profile = await getCurrentProfile();
  if (!profile) {
    return { ok: false, error: "Session expired. Please sign in again." };
  }
  if (!canManageCatalog(profile.role)) {
    return {
      ok: false,
      error: "Only owners and pharmacists can import products.",
    };
  }

  if (!Array.isArray(rows) || rows.length === 0) {
    return { ok: false, error: "No rows provided for import." };
  }
  if (rows.length > 2000) {
    return { ok: false, error: "Maximum 2,000 products per CSV import." };
  }

  const validRows: Array<
    Omit<ProductInput, "salts"> & { store_id: string }
  > = [];
  let skippedCount = 0;

  for (const row of rows) {
    const parsed = productSchema.safeParse(row);
    if (parsed.success) {
      const { salts: _salts, ...fields } = parsed.data;
      void _salts;
      validRows.push({
        store_id: profile.store_id,
        ...fields,
      });
    } else {
      skippedCount++;
    }
  }

  if (validRows.length === 0) {
    return {
      ok: false,
      error: "No valid product rows found. Check required columns and values.",
      skippedCount,
    };
  }

  const supabase = await createClient();
  const BATCH_SIZE = 100;
  let insertedCount = 0;

  for (let i = 0; i < validRows.length; i += BATCH_SIZE) {
    const chunk = validRows.slice(i, i + BATCH_SIZE);
    const { error } = await supabase.from("products").insert(chunk);
    if (error) {
      return {
        ok: false,
        error: `Import failed at batch starting row ${i + 1}: ${error.message}`,
        insertedCount,
        skippedCount,
      };
    }
    insertedCount += chunk.length;
  }

  revalidatePath("/dashboard/products");
  revalidatePath("/dashboard/salt-search");
  revalidatePath("/dashboard/billing");
  revalidatePath("/dashboard");
  return {
    ok: true,
    message: `Imported ${insertedCount} product${insertedCount === 1 ? "" : "s"}${skippedCount > 0 ? ` (${skippedCount} invalid rows skipped)` : ""}.`,
    insertedCount,
    skippedCount,
  };
}
