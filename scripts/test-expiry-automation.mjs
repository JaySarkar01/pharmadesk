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

async function main() {
  const runId = Date.now();
  const today = todayIstIso();
  const expExpired = addDaysIso(today, -5);
  const exp15 = addDaysIso(today, 15);
  const exp45 = addDaysIso(today, 45);
  const exp75 = addDaysIso(today, 75);
  const exp150 = addDaysIso(today, 150);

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
        { name: `Expiry Store A ${runId}`, status: "active" },
        { name: `Expiry Store B ${runId}`, status: "active" },
      ])
      .select("id");
    if (storeErr || !stores || stores.length < 2) {
      throw new Error(`Store insert failed: ${storeErr?.message}`);
    }
    storeAId = stores[0].id;
    storeBId = stores[1].id;

    const ownerA = await createAuthedUser(
      `exp-owner-a-${runId}@pharmadesk.test`,
      "TestPass#1234",
      "Expiry Owner A"
    );
    const cashierA = await createAuthedUser(
      `exp-cashier-a-${runId}@pharmadesk.test`,
      "TestPass#1234",
      "Expiry Cashier A"
    );
    const ownerB = await createAuthedUser(
      `exp-owner-b-${runId}@pharmadesk.test`,
      "TestPass#1234",
      "Expiry Owner B"
    );
    ownerAId = ownerA.userId;
    cashierAId = cashierA.userId;
    ownerBId = ownerB.userId;

    const { error: profErr } = await admin.from("profiles").upsert([
      { id: ownerAId, store_id: storeAId, role: "owner", full_name: "Expiry Owner A" },
      { id: cashierAId, store_id: storeAId, role: "cashier", full_name: "Expiry Cashier A" },
      { id: ownerBId, store_id: storeBId, role: "owner", full_name: "Expiry Owner B" },
    ]);
    if (profErr) throw new Error(`Profile upsert failed: ${profErr.message}`);

    console.log("2. Seeding products, supplier, purchase invoices, and batches across all tiers...");
    const { data: supA, error: supErr } = await admin
      .from("suppliers")
      .insert({
        store_id: storeAId,
        name: `MedSupply Distributors ${runId}`,
        mobile: "9876543210",
      })
      .select("id")
      .single();
    if (supErr || !supA) throw new Error(`Supplier insert failed: ${supErr?.message}`);

    const { data: prod1, error: prodErr } = await admin
      .from("products")
      .insert({
        store_id: storeAId,
        name: "Amoxyclav 625 Tablet",
        company: "Test Pharma",
        composition: "Amoxycillin 500mg + Clavulanic Acid 125mg",
        pack_size: 10,
        unit: "TAB",
        gst_percent: 12,
        schedule: "H",
      })
      .select("id")
      .single();
    if (prodErr || !prod1) throw new Error(`Product insert failed: ${prodErr?.message}`);

    // Purchase 3 batches via create_purchase (15d -> 30d, 45d -> 60d, 75d -> 90d)
    const { data: purRes, error: purErr } = await ownerA.client.rpc("create_purchase", {
      p_supplier_id: supA.id,
      p_invoice_no: `INV-EXP-${runId}`,
      p_invoice_date: today,
      p_notes: "Near-expiry supplier batch test",
      p_paid_amount: 0,
      p_payment_mode: "Credit",
      p_items: [
        {
          product_id: prod1.id,
          batch_no: "B-30D",
          expiry_date: exp15,
          qty: 2, // 20 units
          free_qty: 0,
          mrp: 200,
          purchase_rate: 150, // ₹15/unit
          discount_percent: 0,
          gst_percent: 12,
        },
        {
          product_id: prod1.id,
          batch_no: "B-60D",
          expiry_date: exp45,
          qty: 3, // 30 units
          free_qty: 0,
          mrp: 150,
          purchase_rate: 100, // ₹10/unit
          discount_percent: 0,
          gst_percent: 12,
        },
        {
          product_id: prod1.id,
          batch_no: "B-90D",
          expiry_date: exp75,
          qty: 4, // 40 units
          free_qty: 0,
          mrp: 100,
          purchase_rate: 80,
          discount_percent: 0,
          gst_percent: 12,
        },
        {
          product_id: prod1.id,
          batch_no: "B-OK-150D",
          expiry_date: exp150,
          qty: 5, // 50 units (> 90d -> should NOT alert)
          free_qty: 0,
          mrp: 100,
          purchase_rate: 80,
          discount_percent: 0,
          gst_percent: 12,
        },
      ],
    });
    if (purErr || !purRes) throw new Error(`Purchase failed: ${purErr?.message}`);

    // Seed one expired batch directly and one zero-qty near-expiry batch
    const { data: expBatch, error: expBatchErr } = await admin
      .from("batches")
      .insert([
        {
          store_id: storeAId,
          product_id: prod1.id,
          batch_no: "B-DEAD-EXP",
          expiry_date: expExpired,
          mrp: 120,
          purchase_rate: 90,
          qty_available: 10, // 1 strip = ₹90 dead cost
        },
        {
          store_id: storeAId,
          product_id: prod1.id,
          batch_no: "B-ZERO-15D",
          expiry_date: exp15,
          mrp: 100,
          purchase_rate: 70,
          qty_available: 0, // Must NOT alert
        },
      ])
      .select("id, batch_no");
    if (expBatchErr || !expBatch) throw new Error(`Expired batch failed: ${expBatchErr?.message}`);
    const deadBatchId = expBatch.find((b) => b.batch_no === "B-DEAD-EXP").id;

    console.log("3. Testing run_expiry_alerts() idempotency & tier classification...");
    const { data: run1, error: run1Err } = await ownerA.client.rpc("run_expiry_alerts");
    assert.equal(run1Err, null, `run_expiry_alerts #1 failed: ${run1Err?.message}`);
    assert.equal(run1.created_count, 4, "Should create 4 alerts (expired, 30d, 60d, 90d)");
    assert.equal(run1.unread_count, 4, "All 4 new alerts start unread");

    const { data: alertsList } = await ownerA.client
      .from("expiry_alerts")
      .select("id, alert_tier, qty_available, is_read, resolved_at, batches(batch_no)")
      .is("resolved_at", null);
    assert.equal(alertsList.length, 4);
    const tierByBatch = new Map(
      alertsList.map((a) => [a.batches.batch_no, a.alert_tier])
    );
    assert.equal(tierByBatch.get("B-DEAD-EXP"), "expired");
    assert.equal(tierByBatch.get("B-30D"), "30d");
    assert.equal(tierByBatch.get("B-60D"), "60d");
    assert.equal(tierByBatch.get("B-90D"), "90d");
    assert.equal(tierByBatch.has("B-OK-150D"), false, ">90d batch must not alert");
    assert.equal(tierByBatch.has("B-ZERO-15D"), false, "0-qty batch must not alert");

    // Mark 90d alert read, then run again -> must stay idempotent and keep is_read = true
    const alert90Id = alertsList.find((a) => a.alert_tier === "90d").id;
    await ownerA.client
      .from("expiry_alerts")
      .update({ is_read: true })
      .eq("id", alert90Id);

    const { data: run2, error: run2Err } = await ownerA.client.rpc("run_expiry_alerts");
    assert.equal(run2Err, null);
    assert.equal(run2.created_count, 0, "Second run must create 0 duplicate rows");
    assert.equal(run2.updated_count, 4, "Second run updates the 4 existing alerts cleanly");
    assert.equal(run2.unread_count, 3, "Previously read alert stays read (unread = 3)");

    console.log("4. Testing one-click write_off_expired_batch + audit log + alert resolution...");
    // Cashier must be rejected
    const { error: cashierWoErr } = await cashierA.client.rpc(
      "write_off_expired_batch",
      { p_batch_id: deadBatchId, p_reason: "Unauthorized cashier test" }
    );
    assert.ok(cashierWoErr, "Cashier must not be allowed to write off stock");

    const { data: woRes, error: woErr } = await ownerA.client.rpc(
      "write_off_expired_batch",
      {
        p_batch_id: deadBatchId,
        p_reason: "Expired tablet blister disposal",
      }
    );
    assert.equal(woErr, null, `Write-off failed: ${woErr?.message}`);
    assert.equal(woRes.qty_before, 10);
    assert.equal(woRes.qty_delta, -10);
    assert.equal(woRes.qty_after, 0);

    // Check stock_adjustments audit entry
    const { data: adjRows } = await ownerA.client
      .from("stock_adjustments")
      .select("*")
      .eq("batch_id", deadBatchId);
    assert.equal(adjRows.length, 1);
    assert.equal(adjRows[0].reason_type, "expired_writeoff");
    assert.equal(adjRows[0].reason, "Expired tablet blister disposal");
    assert.equal(adjRows[0].qty_after, 0);

    // Check expired alert resolved & unread count dropped to 2
    const { data: run3 } = await ownerA.client.rpc("run_expiry_alerts");
    assert.equal(run3.unread_count, 2, "Unread count drops after expired write-off");

    console.log("5. Testing create_expiry_return + confirm_expiry_return (via create_purchase_return)...");
    const { data: pItems } = await ownerA.client
      .from("purchase_items")
      .select("id, batch_id, batch_no")
      .eq("purchase_id", purRes.purchase_id);
    const pi30 = pItems.find((i) => i.batch_no === "B-30D");
    const pi60 = pItems.find((i) => i.batch_no === "B-60D");

    const { data: erRes, error: erErr } = await ownerA.client.rpc(
      "create_expiry_return",
      {
        p_supplier_id: supA.id,
        p_status: "sent",
        p_notes: "Dispatching near-expiry stock via courier",
        p_items: [
          { purchase_item_id: pi30.id, qty_base_units: 10 }, // 1 strip = ₹150
          { purchase_item_id: pi60.id, qty_base_units: 15 }, // 1.5 strips = ₹150
        ],
      }
    );
    assert.equal(erErr, null, `create_expiry_return failed: ${erErr?.message}`);
    assert.equal(erRes.status, "sent");
    assert.equal(Number(erRes.total_value_at_risk), 300);
    assert.ok(erRes.return_note_no.startsWith("ERN"));

    // Stock should still be untouched while status = 'sent'
    const { data: b30BeforeConfirm } = await ownerA.client
      .from("batches")
      .select("qty_available")
      .eq("id", pi30.batch_id)
      .single();
    assert.equal(b30BeforeConfirm.qty_available, 20);

    // Supplier confirms credit -> delegates to create_purchase_return()
    const { data: confRes, error: confErr } = await ownerA.client.rpc(
      "confirm_expiry_return",
      {
        p_expiry_return_id: erRes.expiry_return_id,
        p_return_date: today,
        p_settlement_mode: "Ledger Debit",
        p_reason: "Credit note CN-991 confirmed",
      }
    );
    assert.equal(confErr, null, `confirm_expiry_return failed: ${confErr?.message}`);
    assert.equal(confRes.purchase_return_nos.length, 1);
    assert.ok(confRes.purchase_return_nos[0].startsWith("PR"));

    // Verify batch stock adjusted & supplier ledger debit posted
    const { data: b30AfterConfirm } = await ownerA.client
      .from("batches")
      .select("qty_available")
      .eq("id", pi30.batch_id)
      .single();
    assert.equal(b30AfterConfirm.qty_available, 10, "20 - 10 returned = 10");

    const { data: supLedger } = await ownerA.client
      .from("party_ledger_entries")
      .select("entry_type, reference_type, reference_no, amount")
      .eq("supplier_id", supA.id)
      .eq("reference_type", "return");
    assert.equal(supLedger.length, 1);
    assert.equal(supLedger[0].entry_type, "debit");
    assert.ok(Number(supLedger[0].amount) > 0, "Supplier debit posted via create_purchase_return");

    // Re-confirming must fail
    const { error: doubleConfErr } = await ownerA.client.rpc(
      "confirm_expiry_return",
      {
        p_expiry_return_id: erRes.expiry_return_id,
        p_settlement_mode: "Ledger Debit",
      }
    );
    assert.ok(doubleConfErr, "Double credit confirmation must fail");

    console.log("6. Verifying Store B multi-tenant RLS isolation...");
    const { data: storeBAlerts } = await ownerB.client
      .from("expiry_alerts")
      .select("id");
    assert.equal(storeBAlerts.length, 0, "Store B must see 0 Store A alerts");

    const { data: storeBReturns } = await ownerB.client
      .from("expiry_returns")
      .select("id");
    assert.equal(storeBReturns.length, 0, "Store B must see 0 Store A expiry returns");

    console.log(
      "PASS: Expiry alerts pg_cron/Run-now idempotency, Dead Stock write-off + audit log, Expiry Returns -> Purchase Return RPC, and RLS isolation verified!"
    );
  } finally {
    console.log("7. Cleaning up temporary test records...");
    if (storeAId || storeBId) {
      const sids = [storeAId, storeBId].filter(Boolean);
      await admin.from("expiry_alerts").delete().in("store_id", sids);
      await admin.from("expiry_return_items").delete().in("store_id", sids);
      await admin.from("expiry_returns").delete().in("store_id", sids);
      await admin.from("purchase_return_items").delete().in("store_id", sids);
      await admin.from("purchase_returns").delete().in("store_id", sids);
      await admin.from("party_ledger_entries").delete().in("store_id", sids);
      await admin.from("stock_adjustments").delete().in("store_id", sids);
      await admin.from("purchase_items").delete().in("store_id", sids);
      await admin.from("purchases").delete().in("store_id", sids);
      await admin.from("batches").delete().in("store_id", sids);
      await admin.from("products").delete().in("store_id", sids);
      await admin.from("suppliers").delete().in("store_id", sids);
      await admin.from("store_return_counters").delete().in("store_id", sids);
      await admin
        .from("profiles")
        .delete()
        .in("id", [ownerAId, cashierAId, ownerBId].filter(Boolean));
      await admin.from("stores").delete().in("id", sids);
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
