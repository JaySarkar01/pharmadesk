import "server-only";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { todayIstIso } from "@/lib/utils";
import type {
  Product,
  ProductAlternative,
  ProductSaltItem,
  Salt,
} from "@/types";

export interface SaltWithCount extends Salt {
  product_count: number;
}

export interface SaltSearchProductRow {
  id: string;
  name: string;
  company: string;
  composition: string;
  pack_size: number;
  unit: Product["unit"];
  hsn_code: string;
  gst_percent: number;
  rack: string;
  schedule: Product["schedule"];
  is_active: boolean;
  salts: ProductSaltItem[];
  total_available_stock: number;
  nearest_expiry: string | null;
  mrp: number | null;
  price_per_tablet: number | null;
  margin_percent: number | null;
}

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

export async function getProductSalts(
  productId: string
): Promise<ProductSaltItem[]> {
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("product_salts")
    .select("id, salt_id, strength, normalized_strength, sort_order, salts(name)")
    .eq("product_id", productId)
    .order("sort_order", { ascending: true });

  if (error) {
    console.error("getProductSalts error:", error.message);
    return [];
  }

  return (data ?? []).map((row) => {
    const saltRel = row.salts as unknown as { name: string } | null;
    return {
      id: row.id as string,
      salt_id: row.salt_id as string,
      name: saltRel?.name ?? "",
      strength: (row.strength as string) ?? "",
      normalized_strength: (row.normalized_strength as string) ?? "",
      sort_order: Number(row.sort_order ?? 0),
    };
  });
}

export async function getAllSalts(limit = 500): Promise<Salt[]> {
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("salts")
    .select("*")
    .order("name", { ascending: true })
    .limit(limit);

  if (error) {
    console.error("getAllSalts error:", error.message);
    return [];
  }

  return (data ?? []) as Salt[];
}

export async function getProductAlternatives(
  productId: string
): Promise<ProductAlternative[]> {
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_alternatives", {
    p_product_id: productId,
  });

  if (error) {
    console.error("getProductAlternatives error:", error.message);
    return [];
  }

  return (data ?? []).map((row: Record<string, unknown>) => ({
    id: String(row.id),
    name: String(row.name ?? ""),
    company: String(row.company ?? ""),
    composition: String(row.composition ?? ""),
    pack_size: Number(row.pack_size ?? 1),
    unit: String(row.unit ?? "TAB") as Product["unit"],
    hsn_code: String(row.hsn_code ?? ""),
    gst_percent: Number(row.gst_percent ?? 12),
    rack: String(row.rack ?? ""),
    schedule: String(row.schedule ?? "OTC") as Product["schedule"],
    mrp: row.mrp !== null && row.mrp !== undefined ? Number(row.mrp) : null,
    purchase_rate:
      row.purchase_rate !== null && row.purchase_rate !== undefined
        ? Number(row.purchase_rate)
        : null,
    price_per_tablet:
      row.price_per_tablet !== null && row.price_per_tablet !== undefined
        ? Number(row.price_per_tablet)
        : null,
    total_available_stock: Number(row.total_available_stock ?? 0),
    nearest_expiry: row.nearest_expiry ? String(row.nearest_expiry) : null,
    margin_percent:
      row.margin_percent !== null && row.margin_percent !== undefined
        ? Number(row.margin_percent)
        : null,
    is_in_stock: Boolean(row.is_in_stock),
  }));
}

export async function searchProductsBySalt(rawQuery?: string): Promise<{
  query: string;
  salts: SaltWithCount[];
  products: SaltSearchProductRow[];
}> {
  await connection();
  const supabase = await createClient();
  const today = todayIstIso();
  const query = rawQuery?.trim() ?? "";

  // Fetch all store product_salts with salt details so salt counts & multi-salt badges are exact
  const { data: linkRows, error: linkErr } = await supabase
    .from("product_salts")
    .select(
      "id, product_id, salt_id, strength, normalized_strength, sort_order, salts(id, name, normalized_name, created_at, updated_at)"
    )
    .order("sort_order", { ascending: true })
    .limit(5000);

  if (linkErr) {
    console.error("searchProductsBySalt links error:", linkErr.message);
    return { query, salts: [], products: [] };
  }

  const saltsById = new Map<string, Salt & { productIds: Set<string> }>();
  const saltsByProduct = new Map<string, ProductSaltItem[]>();

  for (const row of linkRows ?? []) {
    const saltObj = row.salts as unknown as Salt | null;
    if (!saltObj) continue;

    const existingSalt = saltsById.get(saltObj.id);
    if (existingSalt) {
      existingSalt.productIds.add(String(row.product_id));
    } else {
      saltsById.set(saltObj.id, {
        ...saltObj,
        productIds: new Set([String(row.product_id)]),
      });
    }

    const list = saltsByProduct.get(String(row.product_id)) ?? [];
    list.push({
      id: String(row.id),
      salt_id: saltObj.id,
      name: saltObj.name,
      strength: String(row.strength ?? ""),
      normalized_strength: String(row.normalized_strength ?? ""),
      sort_order: Number(row.sort_order ?? 0),
    });
    saltsByProduct.set(String(row.product_id), list);
  }

  const allSalts: SaltWithCount[] = Array.from(saltsById.values())
    .map((s) => ({
      id: s.id,
      name: s.name,
      normalized_name: s.normalized_name,
      created_at: s.created_at,
      updated_at: s.updated_at,
      product_count: s.productIds.size,
    }))
    .sort((a, b) => b.product_count - a.product_count || a.name.localeCompare(b.name));

  const qLower = query.toLowerCase();
  const terms = qLower.split(/\s+/).filter(Boolean);

  const matchedSalts = query
    ? allSalts.filter((s) => terms.every((t) => s.normalized_name.includes(t)))
    : allSalts.slice(0, 24);

  const matchedProductIds = new Set<string>();
  if (query) {
    for (const ms of matchedSalts) {
      const saltEntry = saltsById.get(ms.id);
      if (!saltEntry) continue;
      for (const pid of saltEntry.productIds) {
        matchedProductIds.add(pid);
      }
    }
    if (matchedProductIds.size === 0) {
      return { query, salts: matchedSalts, products: [] };
    }
  } else {
    return { query, salts: matchedSalts, products: [] };
  }

  const targetIds = Array.from(matchedProductIds).slice(0, 300);

  const [prodRes, batchRes] = await Promise.all([
    supabase
      .from("products")
      .select("*")
      .in("id", targetIds)
      .order("name", { ascending: true }),
    supabase
      .from("batches")
      .select(
        "product_id, expiry_date, mrp, purchase_rate, qty_available, is_active, created_at"
      )
      .in("product_id", targetIds)
      .eq("is_active", true)
      .order("expiry_date", { ascending: true }),
  ]);

  const batchSummary = new Map<
    string,
    {
      stock: number;
      nearestExpiry: string | null;
      mrp: number | null;
      purchaseRate: number | null;
      hasValid: boolean;
    }
  >();

  for (const b of batchRes.data ?? []) {
    const pid = String(b.product_id);
    const qty = Number(b.qty_available ?? 0);
    const exp = String(b.expiry_date);
    const isValid = qty > 0 && exp >= today;

    const current = batchSummary.get(pid) ?? {
      stock: 0,
      nearestExpiry: null,
      mrp: null,
      purchaseRate: null,
      hasValid: false,
    };

    if (isValid) {
      current.stock += qty;
      if (!current.nearestExpiry || exp < current.nearestExpiry) {
        current.nearestExpiry = exp;
        current.mrp = Number(b.mrp);
        current.purchaseRate = Number(b.purchase_rate);
      }
      current.hasValid = true;
    } else if (!current.hasValid && current.mrp === null) {
      current.mrp = Number(b.mrp);
      current.purchaseRate = Number(b.purchase_rate);
    }

    batchSummary.set(pid, current);
  }

  const products: SaltSearchProductRow[] = (prodRes.data ?? []).map((p) => {
    const pid = String(p.id);
    const bs = batchSummary.get(pid);
    const packSize = Number(p.pack_size ?? 1);
    const mrp = bs?.mrp ?? null;
    const purchaseRate = bs?.purchaseRate ?? null;

    return {
      id: pid,
      name: String(p.name),
      company: String(p.company ?? ""),
      composition: String(p.composition ?? ""),
      pack_size: packSize,
      unit: String(p.unit ?? "TAB") as Product["unit"],
      hsn_code: String(p.hsn_code ?? ""),
      gst_percent: Number(p.gst_percent ?? 12),
      rack: String(p.rack ?? ""),
      schedule: String(p.schedule ?? "OTC") as Product["schedule"],
      is_active: Boolean(p.is_active),
      salts: (saltsByProduct.get(pid) ?? []).sort(
        (a, b) => a.sort_order - b.sort_order
      ),
      total_available_stock: bs?.stock ?? 0,
      nearest_expiry: bs?.nearestExpiry ?? null,
      mrp,
      price_per_tablet:
        mrp !== null && packSize > 0
          ? Math.round((mrp / packSize) * 100) / 100
          : null,
      margin_percent:
        mrp !== null && mrp > 0 && purchaseRate !== null
          ? Math.round(((mrp - purchaseRate) / mrp) * 10000) / 100
          : null,
    };
  });

  // Sort in-stock items first, then lowest price per tablet, then name
  products.sort((a, b) => {
    const aStock = a.total_available_stock > 0 ? 1 : 0;
    const bStock = b.total_available_stock > 0 ? 1 : 0;
    if (aStock !== bStock) return bStock - aStock;
    const aPrice = a.price_per_tablet ?? Number.MAX_SAFE_INTEGER;
    const bPrice = b.price_per_tablet ?? Number.MAX_SAFE_INTEGER;
    if (aPrice !== bPrice) return aPrice - bPrice;
    return a.name.localeCompare(b.name);
  });

  return {
    query,
    salts: matchedSalts,
    products,
  };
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
