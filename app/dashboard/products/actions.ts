"use server";

import { revalidatePath } from "next/cache";
import { getCurrentProfile } from "@/lib/supabase/profile";
import { createClient } from "@/lib/supabase/server";
import { type ProductInput, productSchema } from "@/lib/validations/product";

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

  const supabase = await createClient();
  const { error } = await supabase.from("products").insert({
    store_id: profile.store_id,
    ...parsed.data,
  });

  if (error) {
    return { ok: false, error: `Failed to add product: ${error.message}` };
  }

  revalidatePath("/dashboard/products");
  revalidatePath("/dashboard");
  return { ok: true, message: `"${parsed.data.name}" added.` };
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

  const supabase = await createClient();
  const { error } = await supabase
    .from("products")
    .update(parsed.data)
    .eq("id", id)
    .eq("store_id", profile.store_id);

  if (error) {
    return { ok: false, error: `Failed to update product: ${error.message}` };
  }

  revalidatePath("/dashboard/products");
  revalidatePath(`/dashboard/products/${id}/edit`);
  return { ok: true, message: `"${parsed.data.name}" updated.` };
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

  const validRows: Array<ProductInput & { store_id: string }> = [];
  let skippedCount = 0;

  for (const row of rows) {
    const parsed = productSchema.safeParse(row);
    if (parsed.success) {
      validRows.push({
        store_id: profile.store_id,
        ...parsed.data,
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
  revalidatePath("/dashboard");
  return {
    ok: true,
    message: `Imported ${insertedCount} product${insertedCount === 1 ? "" : "s"}${skippedCount > 0 ? ` (${skippedCount} invalid rows skipped)` : ""}.`,
    insertedCount,
    skippedCount,
  };
}
