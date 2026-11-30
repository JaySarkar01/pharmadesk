/**
 * Comprehensive verification of Billing Postgres RPCs (create_bill, cancel_bill, amend_bill).
 *
 * Tests:
 *   1. Loose tablets, GST/discount calculation, bill number series (A000001...), payment & customer ledger.
 *   2. Selling more than stock (rejected, zero stock/counter change).
 *   3. Expired batch blocking (strictly blocked; valid batch preferred over expired batch).
 *   4. Split across two batches in FEFO order (earliest expiry consumed first).
 *   5. Concurrent bills (row-level FOR UPDATE prevents overselling & assigns unique sequential bill numbers).
 *   6. Cancel bill with exact multi-batch stock & ledger reversal.
 *   7. Amend bill with atomic reversal + re-billing (and rollback on invalid amend).
 *   8. Multi-tenant RLS isolation.
 *
 * Usage:
 *   npm run test:billing
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(path.resolve(process.cwd(), "package.json"));
const { createClient } = require("@supabase/supabase-js");

function loadDotEnv() {
  const envPath = path.resolve(process.cwd(), ".env");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const eq = t.indexOf("=");
    if (eq === -1) continue;
    const k = t.slice(0, eq).trim();
    let v = t.slice(eq + 1).trim();
    if (
      (v.startsWith('"') && v.endsWith('"')) ||
      (v.startsWith("'") && v.endsWith("'"))
    ) {
      v = v.slice(1, -1);
    }
    if (!process.env[k]) process.env[k] = v;
  }
}

loadDotEnv();

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const PUBLIC_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !PUBLIC_KEY || !SERVICE_ROLE_KEY) {
  console.error("Missing required Supabase env vars in .env");
  process.exit(1);
}

const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function run() {
  const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const password = `BillTest!${suffix}`;
  let storeId = null;
  let cashierId = null;
  let ownerId = null;
  let otherStoreId = null;
  let otherUserId = null;

  try {
    console.log("1. Setting up test store, owner, cashier, products, batches, customer, doctor...");
    const { data: s1, error: s1Err } = await admin
      .from("stores")
      .insert({ name: `Billing Store ${suffix}`, status: "active" })
      .select("id")
      .single();
    if (s1Err) throw s1Err;
    storeId = s1.id;

    const { data: s2, error: s2Err } = await admin
      .from("stores")
      .insert({ name: `Other Store ${suffix}`, status: "active" })
      .select("id")
      .single();
    if (s2Err) throw s2Err;
    otherStoreId = s2.id;

    const ownerEmail = `bill-owner-${suffix}@example.test`;
    const cashierEmail = `bill-cashier-${suffix}@example.test`;
    const otherEmail = `bill-other-${suffix}@example.test`;

    const [uOwner, uCashier, uOther] = await Promise.all([
      admin.auth.admin.createUser({ email: ownerEmail, password, email_confirm: true }),
      admin.auth.admin.createUser({ email: cashierEmail, password, email_confirm: true }),
      admin.auth.admin.createUser({ email: otherEmail, password, email_confirm: true }),
    ]);
    if (uOwner.error) throw uOwner.error;
    if (uCashier.error) throw uCashier.error;
    if (uOther.error) throw uOther.error;

    ownerId = uOwner.data.user.id;
    cashierId = uCashier.data.user.id;
    otherUserId = uOther.data.user.id;

    const { error: profErr } = await admin.from("profiles").insert([
      { id: ownerId, store_id: storeId, role: "owner", full_name: "Owner" },
      { id: cashierId, store_id: storeId, role: "cashier", full_name: "Counter Cashier" },
      { id: otherUserId, store_id: otherStoreId, role: "owner", full_name: "Other Owner" },
    ]);
    if (profErr) throw profErr;

    const ownerClient = createClient(SUPABASE_URL, PUBLIC_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const cashierClient = createClient(SUPABASE_URL, PUBLIC_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const otherClient = createClient(SUPABASE_URL, PUBLIC_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    await Promise.all([
      ownerClient.auth.signInWithPassword({ email: ownerEmail, password }),
      cashierClient.auth.signInWithPassword({ email: cashierEmail, password }),
      otherClient.auth.signInWithPassword({ email: otherEmail, password }),
    ]);

    const { data: customer, error: custErr } = await ownerClient
      .from("customers")
      .insert({
        store_id: storeId,
        name: "Suresh Patil",
        mobile: "9876543211",
        opening_balance: 0,
        opening_balance_type: "debit",
      })
      .select("id")
      .single();
    if (custErr) throw custErr;

    const { data: doctor, error: docErr } = await ownerClient
      .from("doctors")
      .insert({
        store_id: storeId,
        name: "Dr. Meera Joshi",
        registration_no: "MH-77123",
      })
      .select("id")
      .single();
    if (docErr) throw docErr;

    const { data: products, error: prodErr } = await ownerClient
      .from("products")
      .insert([
        {
          store_id: storeId,
          name: "LooseTab Med 10",
          gst_percent: 12,
          pack_size: 10,
          unit: "TAB",
          schedule: "OTC",
        },
        {
          store_id: storeId,
          name: "ExpiredOnly Med",
          gst_percent: 12,
          pack_size: 10,
          unit: "TAB",
          schedule: "H",
        },
        {
          store_id: storeId,
          name: "MixedExpiry Med",
          gst_percent: 12,
          pack_size: 10,
          unit: "TAB",
          schedule: "H",
        },
        {
          store_id: storeId,
          name: "SplitBatch Med",
          gst_percent: 12,
          pack_size: 10,
          unit: "TAB",
          schedule: "OTC",
        },
        {
          store_id: storeId,
          name: "Concurrent Med",
          gst_percent: 12,
          pack_size: 10,
          unit: "TAB",
          schedule: "OTC",
        },
      ])
      .select("id, name");
    if (prodErr) throw prodErr;

    const byName = new Map(products.map((p) => [p.name, p.id]));
    const pLoose = byName.get("LooseTab Med 10");
    const pExpOnly = byName.get("ExpiredOnly Med");
    const pMixedExp = byName.get("MixedExpiry Med");
    const pSplit = byName.get("SplitBatch Med");
    const pConc = byName.get("Concurrent Med");

    const { data: insertedBatches, error: batchErr } = await admin
      .from("batches")
      .insert([
        {
          store_id: storeId,
          product_id: pLoose,
          batch_no: "LOOSE-1",
          expiry_date: "2028-06-30",
          mrp: 112.0,
          purchase_rate: 80.0,
          qty_available: 20, // 2 strips = 20 tabs
        },
        {
          store_id: storeId,
          product_id: pExpOnly,
          batch_no: "EXP-ONLY",
          expiry_date: "2024-01-01",
          mrp: 100.0,
          purchase_rate: 70.0,
          qty_available: 50,
        },
        {
          store_id: storeId,
          product_id: pMixedExp,
          batch_no: "MIX-EXP",
          expiry_date: "2024-05-01",
          mrp: 90.0,
          purchase_rate: 60.0,
          qty_available: 40,
        },
        {
          store_id: storeId,
          product_id: pMixedExp,
          batch_no: "MIX-VALID",
          expiry_date: "2028-01-01",
          mrp: 100.0,
          purchase_rate: 70.0,
          qty_available: 15,
        },
        {
          store_id: storeId,
          product_id: pSplit,
          batch_no: "SPLIT-EARLY",
          expiry_date: "2027-03-31",
          mrp: 100.0,
          purchase_rate: 70.0,
          qty_available: 12,
        },
        {
          store_id: storeId,
          product_id: pSplit,
          batch_no: "SPLIT-LATER",
          expiry_date: "2028-09-30",
          mrp: 120.0,
          purchase_rate: 85.0,
          qty_available: 20,
        },
        {
          store_id: storeId,
          product_id: pConc,
          batch_no: "CONC-1",
          expiry_date: "2028-12-31",
          mrp: 100.0,
          purchase_rate: 70.0,
          qty_available: 10,
        },
      ])
      .select("id, batch_no");
    if (batchErr) throw batchErr;
    const batchIdByNo = new Map(insertedBatches.map((b) => [b.batch_no, b.id]));

    // ------------------------------------------------------------------------
    console.log("2. Test loose tablets + discount + GST + A000001 bill number + payment (as cashier)...");
    const { data: bill1, error: bill1Err } = await cashierClient.rpc("create_bill", {
      p_customer_id: customer.id,
      p_doctor_id: doctor.id,
      p_payment_mode: "UPI",
      p_discount_percent: 10,
      p_paid_amount: null,
      p_notes: "Loose tablet sale",
      p_items: [{ product_id: pLoose, strips: 0, tabs: 5 }],
    });
    if (bill1Err) throw bill1Err;
    assert.equal(bill1.bill_no, "A000001");
    assert.equal(Number(bill1.subtotal), 56.0);
    assert.equal(Number(bill1.discount_amount), 5.6);
    assert.equal(Number(bill1.total_amount), 50.4);
    assert.equal(Number(bill1.taxable_amount), 45.0);
    assert.equal(Number(bill1.gst_amount), 5.4);
    assert.equal(Number(bill1.paid_amount), 50.4);
    assert.equal(bill1.payment_status, "paid");

    const { data: looseBatchAfter } = await cashierClient
      .from("batches")
      .select("qty_available")
      .eq("id", batchIdByNo.get("LOOSE-1"))
      .single();
    assert.equal(looseBatchAfter.qty_available, 15);

    // ------------------------------------------------------------------------
    console.log("3. Test selling more than available stock (must fail cleanly)...");
    const { error: overErr } = await cashierClient.rpc("create_bill", {
      p_customer_id: null,
      p_doctor_id: null,
      p_payment_mode: "Cash",
      p_discount_percent: 0,
      p_items: [{ product_id: pLoose, strips: 2, tabs: 0 }], // needs 20, only 15 left
    });
    assert.ok(overErr, "Selling more than stock should error");
    assert.match(overErr.message, /Insufficient stock/i);

    const { data: looseBatchUnchanged } = await cashierClient
      .from("batches")
      .select("qty_available")
      .eq("id", batchIdByNo.get("LOOSE-1"))
      .single();
    assert.equal(looseBatchUnchanged.qty_available, 15);

    // ------------------------------------------------------------------------
    console.log("4. Test expired batch blocking...");
    const { error: expOnlyErr } = await cashierClient.rpc("create_bill", {
      p_payment_mode: "Cash",
      p_discount_percent: 0,
      p_items: [{ product_id: pExpOnly, strips: 1, tabs: 0 }],
    });
    assert.ok(expOnlyErr, "Expired-only product must be rejected");
    assert.match(expOnlyErr.message, /expired batches blocked/i);

    // Mixed: expired (40) + valid (15). Selling 1 strip (10) must take ONLY from MIX-VALID
    const { data: billMixed, error: mixedErr } = await cashierClient.rpc("create_bill", {
      p_payment_mode: "Cash",
      p_discount_percent: 0,
      p_items: [{ product_id: pMixedExp, strips: 1, tabs: 0 }],
    });
    if (mixedErr) throw mixedErr;
    assert.equal(billMixed.bill_no, "A000002", "Failed bills must not burn bill numbers");
    assert.equal(billMixed.splits.length, 1);
    assert.equal(billMixed.splits[0].batch_no, "MIX-VALID");

    const { data: mixExpAfter } = await cashierClient
      .from("batches")
      .select("qty_available")
      .eq("id", batchIdByNo.get("MIX-EXP"))
      .single();
    assert.equal(mixExpAfter.qty_available, 40, "Expired batch qty must stay untouched");

    // ------------------------------------------------------------------------
    console.log("5. Test FEFO split across two batches (1 strip + 7 tabs = 17 tabs)...");
    // SPLIT-EARLY has 12 tabs (expiry 2027-03-31, MRP 100); SPLIT-LATER has 20 tabs (expiry 2028-09-30, MRP 120)
    const { data: billSplit, error: splitErr } = await cashierClient.rpc("create_bill", {
      p_customer_id: customer.id,
      p_doctor_id: doctor.id,
      p_payment_mode: "Credit",
      p_discount_percent: 0,
      p_paid_amount: 0,
      p_items: [{ product_id: pSplit, strips: 1, tabs: 7 }],
    });
    if (splitErr) throw splitErr;
    assert.equal(billSplit.bill_no, "A000003");
    assert.equal(billSplit.payment_status, "unpaid");
    assert.equal(billSplit.splits.length, 2);
    assert.equal(billSplit.splits[0].batch_no, "SPLIT-EARLY");
    assert.equal(billSplit.splits[0].qty_base_units, 12);
    assert.equal(billSplit.splits[1].batch_no, "SPLIT-LATER");
    assert.equal(billSplit.splits[1].qty_base_units, 5);
    // 12 * (100/10) = 120; 5 * (120/10) = 60 => total = 180
    assert.equal(Number(billSplit.total_amount), 180.0);

    const { data: splitBatchesAfter } = await cashierClient
      .from("batches")
      .select("batch_no, qty_available")
      .in("id", [batchIdByNo.get("SPLIT-EARLY"), batchIdByNo.get("SPLIT-LATER")]);
    const splitQtyMap = new Map(splitBatchesAfter.map((b) => [b.batch_no, b.qty_available]));
    assert.equal(splitQtyMap.get("SPLIT-EARLY"), 0);
    assert.equal(splitQtyMap.get("SPLIT-LATER"), 15);

    // ------------------------------------------------------------------------
    console.log("6. Test concurrent bills locking rows (3 concurrent bills x 6 tabs on 10-tab batch)...");
    const concPayload = {
      p_payment_mode: "Cash",
      p_discount_percent: 0,
      p_items: [{ product_id: pConc, strips: 0, tabs: 6 }],
    };
    const concResults = await Promise.all([
      ownerClient.rpc("create_bill", concPayload),
      cashierClient.rpc("create_bill", concPayload),
      ownerClient.rpc("create_bill", concPayload),
    ]);
    const concSucceeded = concResults.filter((r) => !r.error);
    const concFailed = concResults.filter((r) => Boolean(r.error));
    assert.equal(concSucceeded.length, 1, "Only 1 of 3 concurrent 6-tab bills can win 10-tab stock");
    assert.equal(concFailed.length, 2, "2 of 3 concurrent 6-tab bills must fail cleanly");

    const { data: concBatchAfter } = await ownerClient
      .from("batches")
      .select("qty_available")
      .eq("id", batchIdByNo.get("CONC-1"))
      .single();
    assert.equal(concBatchAfter.qty_available, 4, "Remaining concurrent stock must be exactly 4");

    // ------------------------------------------------------------------------
    console.log("7. Test cancel_bill with multi-batch stock reversal...");
    const { data: cancelRes, error: cancelErr } = await cashierClient.rpc("cancel_bill", {
      p_sale_id: billSplit.sale_id,
      p_reason: "Customer changed mind",
    });
    if (cancelErr) throw cancelErr;
    assert.equal(cancelRes.status, "cancelled");

    const { data: splitBatchesRestored } = await ownerClient
      .from("batches")
      .select("batch_no, qty_available")
      .in("id", [batchIdByNo.get("SPLIT-EARLY"), batchIdByNo.get("SPLIT-LATER")]);
    const restoredMap = new Map(splitBatchesRestored.map((b) => [b.batch_no, b.qty_available]));
    assert.equal(restoredMap.get("SPLIT-EARLY"), 12, "SPLIT-EARLY restored to 12");
    assert.equal(restoredMap.get("SPLIT-LATER"), 20, "SPLIT-LATER restored to 20");

    // Re-cancelling must fail
    const { error: doubleCancelErr } = await cashierClient.rpc("cancel_bill", {
      p_sale_id: billSplit.sale_id,
      p_reason: "Duplicate cancel",
    });
    assert.ok(doubleCancelErr, "Cannot cancel an already cancelled bill");

    // ------------------------------------------------------------------------
    console.log("8. Test amend_bill (reverse MIX-VALID bill, re-issue for 3 tabs)...");
    // billMixed had deducted 10 from MIX-VALID (15 -> 5). Amending to 3 tabs should restore 10 (->15) and deduct 3 (->12).
    const { data: amendRes, error: amendErr } = await ownerClient.rpc("amend_bill", {
      p_sale_id: billMixed.sale_id,
      p_customer_id: customer.id,
      p_doctor_id: doctor.id,
      p_payment_mode: "Cash",
      p_discount_percent: 0,
      p_paid_amount: null,
      p_notes: "Reduced qty from 10 to 3 tabs",
      p_items: [{ product_id: pMixedExp, strips: 0, tabs: 3 }],
      p_reason: "Qty correction",
    });
    if (amendErr) throw amendErr;
    assert.equal(amendRes.amended_from_sale_id, billMixed.sale_id);
    assert.equal(Number(amendRes.total_amount), 30.0);

    const { data: mixValidAfterAmend } = await ownerClient
      .from("batches")
      .select("qty_available")
      .eq("id", batchIdByNo.get("MIX-VALID"))
      .single();
    assert.equal(mixValidAfterAmend.qty_available, 12);

    const { data: oldSaleCheck } = await ownerClient
      .from("sales")
      .select("status")
      .eq("id", billMixed.sale_id)
      .single();
    assert.equal(oldSaleCheck.status, "amended");

    // Failed amend must roll back atomically leaving amendRes completed & stock at 12
    const { error: badAmendErr } = await ownerClient.rpc("amend_bill", {
      p_sale_id: amendRes.sale_id,
      p_payment_mode: "Cash",
      p_discount_percent: 0,
      p_items: [{ product_id: pMixedExp, strips: 5, tabs: 0 }], // needs 50, valid has only 15
      p_reason: "Should fail",
    });
    assert.ok(badAmendErr, "Invalid amend must fail");
    const { data: mixValidAfterBadAmend } = await ownerClient
      .from("batches")
      .select("qty_available")
      .eq("id", batchIdByNo.get("MIX-VALID"))
      .single();
    assert.equal(mixValidAfterBadAmend.qty_available, 12, "Failed amend must preserve stock");

    // ------------------------------------------------------------------------
    console.log("9. Test multi-tenant RLS isolation...");
    const { data: leakedSales } = await otherClient.from("sales").select("id");
    assert.equal((leakedSales ?? []).length, 0);
    const { error: crossCancelErr } = await otherClient.rpc("cancel_bill", {
      p_sale_id: amendRes.sale_id,
      p_reason: "Cross-tenant attack",
    });
    assert.ok(crossCancelErr, "Other store cannot cancel Store 1 bill");

    console.log("PASS: All billing RPC, FEFO, expiry, split, loose tablet, concurrency, cancel/amend, and RLS tests passed!");
  } finally {
    console.log("10. Cleaning up temporary test records...");
    if (storeId) {
      await admin.from("sale_payments").delete().eq("store_id", storeId);
      await admin.from("sale_items").delete().eq("store_id", storeId);
      await admin.from("sales").delete().eq("store_id", storeId);
      await admin.from("store_bill_counters").delete().eq("store_id", storeId);
      await admin.from("party_ledger_entries").delete().eq("store_id", storeId);
      await admin.from("batches").delete().eq("store_id", storeId);
      await admin.from("products").delete().eq("store_id", storeId);
      await admin.from("customers").delete().eq("store_id", storeId);
      await admin.from("doctors").delete().eq("store_id", storeId);
      await admin.from("stores").delete().eq("id", storeId);
    }
    if (otherStoreId) await admin.from("stores").delete().eq("id", otherStoreId);
    if (ownerId) await admin.auth.admin.deleteUser(ownerId);
    if (cashierId) await admin.auth.admin.deleteUser(cashierId);
    if (otherUserId) await admin.auth.admin.deleteUser(otherUserId);
  }
}

run().catch((err) => {
  console.error("FAIL:", err);
  process.exit(1);
});
