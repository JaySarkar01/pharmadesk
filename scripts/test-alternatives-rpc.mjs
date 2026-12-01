import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

function loadEnv() {
  for (const filename of [".env.local", ".env"]) {
    const filePath = path.resolve(process.cwd(), filename);
    if (!fs.existsSync(filePath)) continue;
    const raw = fs.readFileSync(filePath, "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      let val = trimmed.slice(eq + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (!process.env[key]) {
        process.env[key] = val;
      }
    }
  }
}

loadEnv();

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const ANON_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !ANON_KEY || !SERVICE_KEY) {
  console.error("Missing Supabase env variables.");
  process.exit(1);
}

const admin = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

function createUserClient() {
  return createClient(SUPABASE_URL, ANON_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

function todayIstIso() {
  const istMs = Date.now() + 330 * 60 * 1000;
  return new Date(istMs).toISOString().slice(0, 10);
}

function addDaysIso(iso, days) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

async function createAuthedUser(email, password, fullName) {
  const { data: created, error: createErr } =
    await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    });
  if (createErr || !created.user) {
    throw new Error(`Failed creating user ${email}: ${createErr?.message}`);
  }

  const client = createUserClient();
  const { error: signInErr } = await client.auth.signInWithPassword({
    email,
    password,
  });
  if (signInErr) {
    throw new Error(`Failed signing in ${email}: ${signInErr.message}`);
  }
  return { userId: created.user.id, client };
}

async function insertProductWithBatch(storeId, productData, batches = []) {
  const { data: prod, error: prodErr } = await admin
    .from("products")
    .insert({ store_id: storeId, ...productData })
    .select("id")
    .single();
  if (prodErr || !prod) {
    throw new Error(`Product insert failed: ${prodErr?.message}`);
  }

  for (const b of batches) {
    const { error: batchErr } = await admin.from("batches").insert({
      store_id: storeId,
      product_id: prod.id,
      ...b,
    });
    if (batchErr) {
      throw new Error(`Batch insert failed: ${batchErr.message}`);
    }
  }
  return prod.id;
}

async function main() {
  const runId = Date.now();
  const today = todayIstIso();
  const exp90 = addDaysIso(today, 90);
  const exp120 = addDaysIso(today, 120);
  const exp150 = addDaysIso(today, 150);
  const exp180 = addDaysIso(today, 180);
  const exp200 = addDaysIso(today, 200);
  const exp300 = addDaysIso(today, 300);
  const expiredDate = addDaysIso(today, -10);

  let storeAId = null;
  let storeBId = null;
  let ownerAId = null;
  let cashierAId = null;
  let ownerBId = null;

  try {
    console.log("1. Setting up isolated Store A, Store B, owner, and cashier...");
    const { data: stores, error: storeErr } = await admin
      .from("stores")
      .insert([
        { name: `Alt Pharmacy A ${runId}`, status: "active" },
        { name: `Alt Pharmacy B ${runId}`, status: "active" },
      ])
      .select("id, name");
    if (storeErr || !stores || stores.length < 2) {
      throw new Error(`Store insert failed: ${storeErr?.message}`);
    }
    storeAId = stores[0].id;
    storeBId = stores[1].id;

    const ownerA = await createAuthedUser(
      `alt-owner-a-${runId}@pharmadesk.test`,
      "TestPass#1234",
      "Owner A"
    );
    const cashierA = await createAuthedUser(
      `alt-cashier-a-${runId}@pharmadesk.test`,
      "TestPass#1234",
      "Cashier A"
    );
    const ownerB = await createAuthedUser(
      `alt-owner-b-${runId}@pharmadesk.test`,
      "TestPass#1234",
      "Owner B"
    );
    ownerAId = ownerA.userId;
    cashierAId = cashierA.userId;
    ownerBId = ownerB.userId;

    const { error: profErr } = await admin.from("profiles").upsert([
      {
        id: ownerAId,
        store_id: storeAId,
        role: "owner",
        full_name: "Owner A",
      },
      {
        id: cashierAId,
        store_id: storeAId,
        role: "cashier",
        full_name: "Cashier A",
      },
      {
        id: ownerBId,
        store_id: storeBId,
        role: "owner",
        full_name: "Owner B",
      },
    ]);
    if (profErr) throw new Error(`Profile insert failed: ${profErr.message}`);

    console.log("2. Seeding Paracetamol, Metformin + Glimepiride combos, and solo products...");
    // Paracetamol family
    const crocin500Id = await insertProductWithBatch(
      storeAId,
      {
        name: "Crocin Advance 500 Tablet",
        company: "Haleon India",
        composition: "Paracetamol IP 500mg",
        pack_size: 20,
        unit: "TAB",
        schedule: "OTC",
      },
      [
        {
          batch_no: "CR-1",
          expiry_date: exp90,
          mrp: 30.0, // 1.50/tab
          purchase_rate: 24.0, // 20% margin
          qty_available: 40,
        },
        {
          batch_no: "CR-2",
          expiry_date: exp300,
          mrp: 32.0,
          purchase_rate: 25.0,
          qty_available: 20,
        },
      ]
    );

    const calpol500Id = await insertProductWithBatch(
      storeAId,
      {
        name: "Calpol 500 Tablet",
        company: "GSK",
        composition: "Paracetamol 500mg",
        pack_size: 15,
        unit: "TAB",
        schedule: "OTC",
      },
      [
        {
          batch_no: "CP-VALID",
          expiry_date: exp180,
          mrp: 15.0, // 1.00/tab
          purchase_rate: 10.0, // 33.33% margin
          qty_available: 30,
        },
        {
          batch_no: "CP-EXPIRED",
          expiry_date: expiredDate,
          mrp: 10.0,
          purchase_rate: 7.0,
          qty_available: 100,
        },
      ]
    );

    const paracip500Id = await insertProductWithBatch(
      storeAId,
      {
        name: "Paracip 500 Tablet",
        company: "Cipla",
        composition: "Paracetamol IP 500mg",
        pack_size: 10,
        unit: "TAB",
        schedule: "OTC",
      },
      [
        {
          batch_no: "PC-ZERO",
          expiry_date: exp120,
          mrp: 9.0, // 0.90/tab (cheaper, but 0 stock!)
          purchase_rate: 6.0,
          qty_available: 0,
        },
      ]
    );

    const dolo650Id = await insertProductWithBatch(
      storeAId,
      {
        name: "Dolo 650 Tablet",
        company: "Micro Labs",
        composition: "Paracetamol IP 650mg",
        pack_size: 15,
        unit: "TAB",
        schedule: "OTC",
      },
      [
        {
          batch_no: "DL-1",
          expiry_date: exp180,
          mrp: 33.0,
          purchase_rate: 25.0,
          qty_available: 45,
        },
      ]
    );

    const combiflamId = await insertProductWithBatch(
      storeAId,
      {
        name: "Combiflam Tablet",
        company: "Sanofi",
        composition: "Ibuprofen 400mg + Paracetamol 325mg",
        pack_size: 20,
        unit: "TAB",
        schedule: "OTC",
      },
      [
        {
          batch_no: "CF-1",
          expiry_date: exp180,
          mrp: 45.0,
          purchase_rate: 36.0,
          qty_available: 40,
        },
      ]
    );

    // Metformin + Glimepiride family
    const glycometGp1Id = await insertProductWithBatch(
      storeAId,
      {
        name: "Glycomet-GP 1 Tablet",
        company: "USV",
        composition: "Glimepiride 1mg + Metformin 500mg SR",
        pack_size: 15,
        unit: "TAB",
        schedule: "H",
      },
      [
        {
          batch_no: "GP1-1",
          expiry_date: exp200,
          mrp: 150.0, // 10.00/tab
          purchase_rate: 112.5,
          qty_available: 15,
        },
      ]
    );

    const gemer1Id = await insertProductWithBatch(
      storeAId,
      {
        name: "Gemer 1 Tablet",
        company: "Sun Pharma",
        composition: "Metformin 500mg + Glimepiride 1mg", // Reversed order!
        pack_size: 10,
        unit: "TAB",
        schedule: "H",
      },
      [
        {
          batch_no: "GM1-1",
          expiry_date: exp120,
          mrp: 75.0, // 7.50/tab
          purchase_rate: 52.5, // 30% margin
          qty_available: 50,
        },
      ]
    );

    const amarylM1Id = await insertProductWithBatch(
      storeAId,
      {
        name: "Amaryl M1 Tablet",
        company: "Sanofi",
        composition: "Glimepiride 1mg + Metformin 500mg",
        pack_size: 15,
        unit: "TAB",
        schedule: "H",
      },
      [
        {
          batch_no: "AM1-1",
          expiry_date: exp150,
          mrp: 135.0, // 9.00/tab
          purchase_rate: 108.0, // 20% margin
          qty_available: 30,
        },
      ]
    );

    // Non-matching strengths/sets for Metformin + Glimepiride
    await insertProductWithBatch(
      storeAId,
      {
        name: "Glycomet-GP 2 Tablet",
        company: "USV",
        composition: "Glimepiride 2mg + Metformin 500mg SR", // 2mg != 1mg
        pack_size: 15,
        unit: "TAB",
        schedule: "H",
      },
      [
        {
          batch_no: "GP2-1",
          expiry_date: exp200,
          mrp: 180.0,
          purchase_rate: 140.0,
          qty_available: 30,
        },
      ]
    );

    await insertProductWithBatch(
      storeAId,
      {
        name: "Gluconorm-PG 1 Tablet",
        company: "Lupin",
        composition: "Glimepiride 1mg + Metformin 500mg + Pioglitazone 15mg", // 3 salts != 2 salts
        pack_size: 15,
        unit: "TAB",
        schedule: "H",
      },
      [
        {
          batch_no: "GPG1-1",
          expiry_date: exp200,
          mrp: 165.0,
          purchase_rate: 120.0,
          qty_available: 30,
        },
      ]
    );

    await insertProductWithBatch(
      storeAId,
      {
        name: "Glycomet 500 Tablet",
        company: "USV",
        composition: "Metformin 500mg SR", // 1 salt != 2 salts
        pack_size: 20,
        unit: "TAB",
        schedule: "H",
      },
      [
        {
          batch_no: "GLY-1",
          expiry_date: exp200,
          mrp: 40.0,
          purchase_rate: 30.0,
          qty_available: 40,
        },
      ]
    );

    // Products with NO alternatives (including typo mismatch product fixed below)
    const thyronormId = await insertProductWithBatch(storeAId, {
      name: "Thyronorm 50mcg Tablet",
      company: "Abbott",
      composition: "Thyroxine Sodium IP 50mcg",
      pack_size: 120,
      unit: "TAB",
      schedule: "H",
    });

    const blankCompId = await insertProductWithBatch(storeAId, {
      name: "Unmapped Herbal Tonic",
      company: "Local",
      composition: "",
      pack_size: 1,
      unit: "SYP",
      schedule: "OTC",
    });

    // Store B product (same salt, different tenant)
    const storeBParacetamolId = await insertProductWithBatch(
      storeBId,
      {
        name: "Store B Paracetamol 500",
        company: "Other Co",
        composition: "Paracetamol IP 500mg",
        pack_size: 10,
        unit: "TAB",
        schedule: "OTC",
      },
      [
        {
          batch_no: "SB-1",
          expiry_date: exp180,
          mrp: 5.0,
          purchase_rate: 3.0,
          qty_available: 100,
        },
      ]
    );

    console.log("3. Testing get_alternatives for Paracetamol 500mg (with cashier role too)...");
    const { data: paraAlts, error: paraErr } = await cashierA.client.rpc(
      "get_alternatives",
      { p_product_id: crocin500Id }
    );
    assert.equal(paraErr, null, `Cashier RPC should succeed: ${paraErr?.message}`);
    assert.equal(paraAlts.length, 2, "Should match Calpol 500 and Paracip 500 only");

    // In-stock item (Calpol 500) must come BEFORE cheaper out-of-stock Paracip 500
    assert.equal(paraAlts[0].id, calpol500Id);
    assert.equal(paraAlts[0].name, "Calpol 500 Tablet");
    assert.equal(paraAlts[0].company, "GSK");
    assert.equal(paraAlts[0].pack_size, 15);
    assert.equal(Number(paraAlts[0].mrp), 15);
    assert.equal(Number(paraAlts[0].price_per_tablet), 1);
    assert.equal(paraAlts[0].total_available_stock, 30, "Expired 100u batch must be excluded");
    assert.equal(paraAlts[0].nearest_expiry, exp180);
    assert.equal(Number(paraAlts[0].margin_percent), 33.33);
    assert.equal(paraAlts[0].is_in_stock, true);

    assert.equal(paraAlts[1].id, paracip500Id);
    assert.equal(paraAlts[1].total_available_stock, 0);
    assert.equal(paraAlts[1].is_in_stock, false);
    assert.equal(paraAlts[1].nearest_expiry, null);

    // Ensure 650mg and Ibuprofen+Paracetamol did not appear
    const returnedIds = new Set(paraAlts.map((a) => a.id));
    assert.equal(returnedIds.has(dolo650Id), false);
    assert.equal(returnedIds.has(combiflamId), false);
    assert.equal(returnedIds.has(storeBParacetamolId), false);

    console.log("4. Testing get_alternatives for Metformin + Glimepiride combos...");
    const { data: comboAlts, error: comboErr } = await ownerA.client.rpc(
      "get_alternatives",
      { p_product_id: glycometGp1Id }
    );
    assert.equal(comboErr, null, `Combo RPC failed: ${comboErr?.message}`);
    assert.equal(comboAlts.length, 2, "Should match Gemer 1 and Amaryl M1 regardless of salt order/SR");
    assert.equal(comboAlts[0].id, gemer1Id, "Lowest price/tablet (7.50) should be first");
    assert.equal(Number(comboAlts[0].price_per_tablet), 7.5);
    assert.equal(Number(comboAlts[0].margin_percent), 30);
    assert.equal(comboAlts[0].total_available_stock, 50);

    assert.equal(comboAlts[1].id, amarylM1Id, "Second lowest (9.00) should be second");
    assert.equal(Number(comboAlts[1].price_per_tablet), 9);
    assert.equal(Number(comboAlts[1].margin_percent), 20);
    assert.equal(comboAlts[1].total_available_stock, 30);

    console.log("5. Testing products with no alternatives & blank composition...");
    const { data: soloAlts, error: soloErr } = await ownerA.client.rpc(
      "get_alternatives",
      { p_product_id: thyronormId }
    );
    assert.equal(soloErr, null);
    assert.equal(soloAlts.length, 0, "Product with no alternatives should return []");

    const { data: blankAlts, error: blankErr } = await ownerA.client.rpc(
      "get_alternatives",
      { p_product_id: blankCompId }
    );
    assert.equal(blankErr, null);
    assert.equal(blankAlts.length, 0, "Product with empty salts should return []");

    console.log("6. Testing Salt Search across Store A (Paracetamol) & RLS isolation...");
    const { data: paraSaltRows } = await ownerA.client
      .from("product_salts")
      .select("product_id, salts!inner(normalized_name), products!inner(name, store_id)")
      .ilike("salts.normalized_name", "%paracetamol%");

    const foundParaProductIds = new Set((paraSaltRows ?? []).map((r) => r.product_id));
    assert.equal(foundParaProductIds.size, 5, "All 5 Paracetamol single/combo products found in Store A");
    assert.equal(foundParaProductIds.has(combiflamId), true);
    assert.equal(foundParaProductIds.has(dolo650Id), true);
    assert.equal(foundParaProductIds.has(storeBParacetamolId), false, "Store B must never appear");

    // Cross-tenant RPC check: Store A owner calling get_alternatives(storeBParacetamolId)
    const { data: crossAlts, error: crossErr } = await ownerA.client.rpc(
      "get_alternatives",
      { p_product_id: storeBParacetamolId }
    );
    assert.equal(crossErr, null);
    assert.equal(crossAlts.length, 0, "Cross-tenant get_alternatives must return []");

    // Store B owner sees zero alternatives (only 1 Paracetamol 500 product in Store B)
    const { data: bAlts, error: bErr } = await ownerB.client.rpc(
      "get_alternatives",
      { p_product_id: storeBParacetamolId }
    );
    assert.equal(bErr, null);
    assert.equal(bAlts.length, 0);

    // Cashier cannot delete product_salts (RLS write guard)
    const { data: deletedRows } = await cashierA.client
      .from("product_salts")
      .delete()
      .eq("product_id", crocin500Id)
      .select("id");
    assert.equal((deletedRows ?? []).length, 0, "Cashier cannot delete product_salts");

    console.log(
      "PASS: Normalized salts, Paracetamol & Metformin+Glimepiride alternatives, no-alternatives, expiry/stock/sorting, and RLS verified!"
    );
  } finally {
    console.log("7. Cleaning up temporary test records...");
    if (storeAId || storeBId) {
      await admin
        .from("batches")
        .delete()
        .in("store_id", [storeAId, storeBId].filter(Boolean));
      await admin
        .from("products")
        .delete()
        .in("store_id", [storeAId, storeBId].filter(Boolean));
      await admin
        .from("profiles")
        .delete()
        .in("id", [ownerAId, cashierAId, ownerBId].filter(Boolean));
      await admin
        .from("stores")
        .delete()
        .in("id", [storeAId, storeBId].filter(Boolean));
    }
    for (const uid of [ownerAId, cashierAId, ownerBId]) {
      if (uid) {
        await admin.auth.admin.deleteUser(uid);
      }
    }
  }
}

main().catch((err) => {
  console.error("FAIL:", err);
  process.exit(1);
});
