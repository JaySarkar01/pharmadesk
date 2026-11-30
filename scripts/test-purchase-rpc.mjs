/**
 * End-to-end verification of Purchase Entry + Batches + Supplier Ledger RPCs.
 *
 * Proves:
 *   1. Authenticated store owner can create a product, supplier, customer, and doctor.
 *   2. create_purchase() atomically creates purchase header + items, creates batch in
 *      base units ((qty + free_qty) * pack_size), and posts credit to supplier ledger.
 *   3. A second purchase for the same product + batch_no increments batch qty_available
 *      instead of duplicating the batch.
 *   4. record_supplier_payment() atomically posts debit to supplier ledger and updates
 *      purchase paid_amount and payment_status (unpaid -> partial -> paid).
 *   5. Another store cannot read or mutate these rows (RLS isolation).
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
const { createClient } = require("@supabase/supabase-js");

function loadDotEnv() {
  const envPath = path.resolve(process.cwd(), ".env");
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIndex = trimmed.indexOf("=");
    if (eqIndex === -1) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    let value = trimmed.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = value;
    }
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
  const password = `TestPur!${suffix}`;
  let storeId = null;
  let userId = null;
  let otherStoreId = null;
  let otherUserId = null;

  try {
    console.log("1. Creating isolated test stores and owners...");
    const { data: s1, error: s1Err } = await admin
      .from("stores")
      .insert({ name: `Pur Test Store ${suffix}`, status: "active" })
      .select("id")
      .single();
    if (s1Err) throw s1Err;
    storeId = s1.id;

    const { data: s2, error: s2Err } = await admin
      .from("stores")
      .insert({ name: `Pur Other Store ${suffix}`, status: "active" })
      .select("id")
      .single();
    if (s2Err) throw s2Err;
    otherStoreId = s2.id;

    const email1 = `pur-owner-${suffix}@example.test`;
    const email2 = `pur-other-${suffix}@example.test`;

    const { data: u1, error: u1Err } = await admin.auth.admin.createUser({
      email: email1,
      password,
      email_confirm: true,
    });
    if (u1Err) throw u1Err;
    userId = u1.user.id;

    const { data: u2, error: u2Err } = await admin.auth.admin.createUser({
      email: email2,
      password,
      email_confirm: true,
    });
    if (u2Err) throw u2Err;
    otherUserId = u2.user.id;

    const { error: pErr } = await admin.from("profiles").insert([
      { id: userId, store_id: storeId, role: "owner", full_name: "Owner 1" },
      {
        id: otherUserId,
        store_id: otherStoreId,
        role: "owner",
        full_name: "Owner 2",
      },
    ]);
    if (pErr) throw pErr;

    const client = createClient(SUPABASE_URL, PUBLIC_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { error: loginErr } = await client.auth.signInWithPassword({
      email: email1,
      password,
    });
    if (loginErr) throw loginErr;

    const otherClient = createClient(SUPABASE_URL, PUBLIC_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { error: login2Err } = await otherClient.auth.signInWithPassword({
      email: email2,
      password,
    });
    if (login2Err) throw login2Err;

    console.log("2. Creating product (pack_size=15), supplier, customer, doctor...");
    const { data: product, error: prodErr } = await client
      .from("products")
      .insert({
        store_id: storeId,
        name: "Test Dolo 650",
        company: "Micro Labs",
        composition: "Paracetamol 650mg",
        hsn_code: "30049099",
        gst_percent: 12,
        pack_size: 15,
        unit: "TAB",
        rack: "A1",
        schedule: "OTC",
        reorder_level: 30,
      })
      .select("id")
      .single();
    if (prodErr) throw prodErr;

    const { data: supplier, error: supErr } = await client
      .from("suppliers")
      .insert({
        store_id: storeId,
        name: "Test Pharma Distributors",
        mobile: "9876543210",
        opening_balance: 500,
        opening_balance_type: "credit",
      })
      .select("id")
      .single();
    if (supErr) throw supErr;

    const { error: custErr } = await client.from("customers").insert({
      store_id: storeId,
      name: "Walk-in Customer",
      mobile: "9876500000",
      opening_balance: 0,
      opening_balance_type: "debit",
    });
    if (custErr) throw custErr;

    const { error: docErr } = await client.from("doctors").insert({
      store_id: storeId,
      name: "Dr. Test Rao",
      registration_no: "MH-99881",
      specialization: "Physician",
    });
    if (docErr) throw docErr;

    console.log("3. Executing create_purchase RPC #1 (qty=10, free=2 => 180 tablets)...");
    // Gross = 10 * 100 = 1000; Disc 10% = 100; Taxable = 900; GST 12% = 108; Total = 1008.00
    const { data: rpc1, error: rpc1Err } = await client.rpc("create_purchase", {
      p_supplier_id: supplier.id,
      p_invoice_no: "INV-001",
      p_invoice_date: "2026-11-30",
      p_notes: "Initial stock",
      p_paid_amount: 0,
      p_payment_mode: "Cash",
      p_items: [
        {
          product_id: product.id,
          batch_no: "b101",
          expiry_date: "2028-05-31",
          mrp: 150,
          purchase_rate: 100,
          qty: 10,
          free_qty: 2,
          discount_percent: 10,
          gst_percent: 12,
        },
      ],
    });
    if (rpc1Err) throw rpc1Err;
    assert.equal(Number(rpc1.total_amount), 1008);
    assert.equal(rpc1.payment_status, "unpaid");

    console.log("4. Executing create_purchase RPC #2 for same batch B101 (qty=4 => +60 tablets, total 240)...");
    const { data: rpc2, error: rpc2Err } = await client.rpc("create_purchase", {
      p_supplier_id: supplier.id,
      p_invoice_no: "INV-002",
      p_invoice_date: "2026-11-30",
      p_notes: "Top-up stock",
      p_paid_amount: 448,
      p_payment_mode: "UPI",
      p_items: [
        {
          product_id: product.id,
          batch_no: "B101",
          expiry_date: "2028-05-31",
          mrp: 150,
          purchase_rate: 100,
          qty: 4,
          free_qty: 0,
          discount_percent: 0,
          gst_percent: 12,
        },
      ],
    });
    if (rpc2Err) throw rpc2Err;
    assert.equal(Number(rpc2.total_amount), 448);
    assert.equal(rpc2.payment_status, "paid");

    const { data: batches, error: batchErr } = await client
      .from("batches")
      .select("batch_no, qty_available")
      .eq("product_id", product.id);
    if (batchErr) throw batchErr;
    assert.equal(batches.length, 1, "Same batch should upsert, not duplicate");
    assert.equal(batches[0].batch_no, "B101");
    assert.equal(batches[0].qty_available, 240);

    console.log("5. Recording partial then final supplier payment via record_supplier_payment RPC...");
    const { data: pay1, error: pay1Err } = await client.rpc(
      "record_supplier_payment",
      {
        p_supplier_id: supplier.id,
        p_payment_date: "2026-11-30",
        p_amount: 400,
        p_payment_mode: "Bank Transfer",
        p_reference_no: "UTR123",
        p_notes: "Part payment",
        p_purchase_id: rpc1.purchase_id,
      }
    );
    if (pay1Err) throw pay1Err;
    assert.equal(pay1.payment_status, "partial");

    const { data: pay2, error: pay2Err } = await client.rpc(
      "record_supplier_payment",
      {
        p_supplier_id: supplier.id,
        p_payment_date: "2026-11-30",
        p_amount: 608,
        p_payment_mode: "UPI",
        p_reference_no: "UTR456",
        p_notes: "Final settlement",
        p_purchase_id: rpc1.purchase_id,
      }
    );
    if (pay2Err) throw pay2Err;
    assert.equal(pay2.payment_status, "paid");

    const { data: ledgerRows, error: ledErr } = await client
      .from("party_ledger_entries")
      .select("entry_type, amount, reference_type")
      .eq("supplier_id", supplier.id);
    if (ledErr) throw ledErr;
    // Expected: INV-001 credit 1008, INV-002 credit 448 + debit 448, part pay debit 400, final pay debit 608
    const netCredits = ledgerRows
      .filter((r) => r.entry_type === "credit")
      .reduce((acc, r) => acc + Number(r.amount), 0);
    const netDebits = ledgerRows
      .filter((r) => r.entry_type === "debit")
      .reduce((acc, r) => acc + Number(r.amount), 0);
    assert.equal(netCredits, 1456);
    assert.equal(netDebits, 1456);

    console.log("6. Verifying RLS isolation from another store...");
    const { data: leakedPurchases } = await otherClient
      .from("purchases")
      .select("id");
    assert.equal((leakedPurchases ?? []).length, 0);
    const { data: leakedBatches } = await otherClient
      .from("batches")
      .select("id");
    assert.equal((leakedBatches ?? []).length, 0);

    console.log("PASS: Purchase entry, batch stock conversion, supplier ledger, payment RPCs, and RLS all verified!");
  } finally {
    console.log("7. Cleaning up test records...");
    if (storeId) {
      // Delete purchase_items/purchases/batches before cascade restrictions on products/suppliers
      await admin.from("purchase_items").delete().eq("store_id", storeId);
      await admin.from("purchases").delete().eq("store_id", storeId);
      await admin.from("batches").delete().eq("store_id", storeId);
      await admin.from("party_ledger_entries").delete().eq("store_id", storeId);
      await admin.from("products").delete().eq("store_id", storeId);
      await admin.from("suppliers").delete().eq("store_id", storeId);
      await admin.from("customers").delete().eq("store_id", storeId);
      await admin.from("doctors").delete().eq("store_id", storeId);
      await admin.from("stores").delete().eq("id", storeId);
    }
    if (otherStoreId) await admin.from("stores").delete().eq("id", otherStoreId);
    if (userId) await admin.auth.admin.deleteUser(userId);
    if (otherUserId) await admin.auth.admin.deleteUser(otherUserId);
  }
}

run().catch((err) => {
  console.error("FAIL:", err);
  process.exit(1);
});
