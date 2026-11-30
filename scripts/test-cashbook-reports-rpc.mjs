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
  const tomorrow = addDaysIso(today, 1);
  const password = "TestUser!2026";
  const createdUserIds = [];
  const createdStoreIds = [];

  try {
    console.log("1. Setting up isolated stores, owner, cashier, and store B...");

    const owner = await createAuthedUser(
      `cb-owner-${runId}@pharmadesk.test`,
      password,
      "Cashbook Owner"
    );
    createdUserIds.push(owner.userId);

    const cashier = await createAuthedUser(
      `cb-cashier-${runId}@pharmadesk.test`,
      password,
      "Cashbook Cashier"
    );
    createdUserIds.push(cashier.userId);

    const storeBOwner = await createAuthedUser(
      `cb-storeb-${runId}@pharmadesk.test`,
      password,
      "Cashbook Store B Owner"
    );
    createdUserIds.push(storeBOwner.userId);

    const { data: storeA, error: sAErr } = await admin
      .from("stores")
      .insert({ name: `Cashbook Test Store A ${runId}` })
      .select("id")
      .single();
    if (sAErr) throw sAErr;
    createdStoreIds.push(storeA.id);

    const { data: storeB, error: sBErr } = await admin
      .from("stores")
      .insert({ name: `Cashbook Test Store B ${runId}` })
      .select("id")
      .single();
    if (sBErr) throw sBErr;
    createdStoreIds.push(storeB.id);

    const { error: profErr } = await admin.from("profiles").upsert([
      { id: owner.userId, store_id: storeA.id, full_name: "Cashbook Owner", role: "owner" },
      { id: cashier.userId, store_id: storeA.id, full_name: "Cashbook Cashier", role: "cashier" },
      { id: storeBOwner.userId, store_id: storeB.id, full_name: "Store B Owner", role: "owner" },
    ]);
    if (profErr) throw profErr;

    const { data: supplier } = await owner.client
      .from("suppliers")
      .insert({ store_id: storeA.id, name: "CB Supplier", mobile: "9800000001" })
      .select("id")
      .single();

    const { data: customer } = await owner.client
      .from("customers")
      .insert({ store_id: storeA.id, name: "CB Customer", mobile: "9800000002" })
      .select("id")
      .single();

    const { data: product } = await owner.client
      .from("products")
      .insert({
        store_id: storeA.id,
        name: "Dolo 650 CB",
        company: "Micro Labs",
        composition: "Paracetamol 650mg",
        hsn_code: "300490",
        gst_percent: 12,
        pack_size: 10,
        unit: "TAB",
        reorder_level: 5,
      })
      .select("id")
      .single();

    console.log("2. Creating purchase (₹100 Cash paid), 4 bills (Cash/UPI/Card/Credit), customer receipt, return & expenses...");

    const { error: purErr } = await owner.client.rpc("create_purchase", {
      p_supplier_id: supplier.id,
      p_invoice_no: `INV-CB-${runId}`,
      p_invoice_date: today,
      p_notes: "Cashbook test purchase",
      p_paid_amount: 100,
      p_payment_mode: "Cash",
      p_items: [
        {
          product_id: product.id,
          batch_no: "CB-B1",
          expiry_date: "2028-12-31",
          mrp: 100,
          purchase_rate: 70,
          qty: 10,
          free_qty: 0,
          discount_percent: 0,
          gst_percent: 12,
        },
      ],
    });
    if (purErr) throw purErr;

    // Cash bill: 1 strip = ₹100
    const { data: cashBill, error: cbErr } = await cashier.client.rpc("create_bill", {
      p_customer_id: null,
      p_doctor_id: null,
      p_payment_mode: "Cash",
      p_discount_percent: 0,
      p_paid_amount: 100,
      p_notes: "",
      p_items: [{ product_id: product.id, strips: 1, tabs: 0 }],
    });
    if (cbErr) throw cbErr;

    // UPI bill: 1 strip = ₹100
    const { error: upiErr } = await cashier.client.rpc("create_bill", {
      p_customer_id: null,
      p_doctor_id: null,
      p_payment_mode: "UPI",
      p_discount_percent: 0,
      p_paid_amount: 100,
      p_notes: "",
      p_items: [{ product_id: product.id, strips: 1, tabs: 0 }],
    });
    if (upiErr) throw upiErr;

    // Card bill: 1 strip = ₹100
    const { error: cardErr } = await cashier.client.rpc("create_bill", {
      p_customer_id: null,
      p_doctor_id: null,
      p_payment_mode: "Card",
      p_discount_percent: 0,
      p_paid_amount: 100,
      p_notes: "",
      p_items: [{ product_id: product.id, strips: 1, tabs: 0 }],
    });
    if (cardErr) throw cardErr;

    // Credit bill: 1 strip = ₹100, paid = 0
    const { error: crErr } = await cashier.client.rpc("create_bill", {
      p_customer_id: customer.id,
      p_doctor_id: null,
      p_payment_mode: "Credit",
      p_discount_percent: 0,
      p_paid_amount: 0,
      p_notes: "",
      p_items: [{ product_id: product.id, strips: 1, tabs: 0 }],
    });
    if (crErr) throw crErr;

    // Manual customer receipt: ₹60 via UPI
    const { error: recErr } = await owner.client
      .from("party_ledger_entries")
      .insert({
        store_id: storeA.id,
        party_type: "customer",
        customer_id: customer.id,
        entry_date: today,
        entry_type: "credit",
        amount: 60,
        reference_type: "receipt",
        reference_no: "RCPT-1",
        payment_mode: "UPI",
        notes: "Customer credit settlement",
        created_by: owner.userId,
      });
    if (recErr) throw recErr;

    // Sales return from Cash bill: 4 tabs = ₹40 Cash refund
    const { data: cashSaleItems } = await owner.client
      .from("sale_items")
      .select("id")
      .eq("sale_id", cashBill.sale_id);
    const { data: sr, error: srErr } = await cashier.client.rpc("create_sales_return", {
      p_sale_id: cashBill.sale_id,
      p_refund_mode: "Cash",
      p_reason: "Returned 4 tabs",
      p_items: [{ sale_item_id: cashSaleItems[0].id, qty_base_units: 4 }],
    });
    if (srErr) throw srErr;
    assert.equal(Number(sr.refunded_amount), 40);

    // Expenses: ₹30 Cash + ₹25 UPI
    const { error: expErr } = await cashier.client.from("expenses").insert([
      {
        store_id: storeA.id,
        expense_date: today,
        category: "Tea & Refreshments",
        payment_mode: "Cash",
        amount: 30,
        paid_to: "Chai Shop",
        notes: "Staff tea",
        created_by: cashier.userId,
      },
      {
        store_id: storeA.id,
        expense_date: today,
        category: "Transport & Courier",
        payment_mode: "UPI",
        amount: 25,
        paid_to: "Dunzo",
        notes: "Urgent delivery",
        created_by: cashier.userId,
      },
    ]);
    if (expErr) throw expErr;

    console.log("3. Verifying get_daily_cashbook math...");

    const { data: cb, error: getCbErr } = await owner.client.rpc("get_daily_cashbook", {
      p_date: today,
    });
    if (getCbErr) throw getCbErr;

    assert.equal(Number(cb.bills_count), 4);
    assert.equal(Number(cb.gross_sales), 400);
    assert.equal(Number(cb.cash_sales), 100);
    assert.equal(Number(cb.upi_sales), 100);
    assert.equal(Number(cb.card_sales), 100);
    assert.equal(Number(cb.credit_bills), 100);
    assert.equal(Number(cb.customer_receipts_digital), 60);
    assert.equal(Number(cb.sales_refunds_cash), 40);
    assert.equal(Number(cb.supplier_payments_cash), 100);
    assert.equal(Number(cb.cash_expenses), 30);
    assert.equal(Number(cb.digital_expenses), 25);
    // Expected cash = 0 opening + 100 cash_sales - 40 refund - 100 sup_pay - 30 cash_exp = -70
    assert.equal(Number(cb.expected_closing_cash), -70);
    // Net UPI = 100 + 60 - 25 = 135
    assert.equal(Number(cb.net_upi), 135);
    // Net Card = 100
    assert.equal(Number(cb.net_card), 100);

    console.log("4. Verifying close_day RBAC, variance, lock, and carry-forward opening cash...");

    const { error: cashierCloseErr } = await cashier.client.rpc("close_day", {
      p_closing_date: today,
      p_opening_cash: 1000,
      p_physical_cash_counted: 930,
      p_notes: "Cashier should fail",
    });
    assert(cashierCloseErr, "Cashier must be blocked from close_day");

    // With opening_cash = 1000: expected = 1000 - 70 = 930. Counted = 920 -> variance = -10.
    const { data: closedRes, error: closeErr } = await owner.client.rpc("close_day", {
      p_closing_date: today,
      p_opening_cash: 1000,
      p_physical_cash_counted: 920,
      p_notes: "Short by 10 change",
    });
    if (closeErr) throw closeErr;
    assert.equal(Number(closedRes.expected_closing_cash), 930);
    assert.equal(Number(closedRes.cash_variance), -10);

    // Tomorrow's opening cash must carry forward 920 automatically
    const { data: tomorrowCb, error: tomErr } = await owner.client.rpc("get_daily_cashbook", {
      p_date: tomorrow,
    });
    if (tomErr) throw tomErr;
    assert.equal(Number(tomorrowCb.opening_cash), 920);

    console.log("5. Verifying Store B RLS isolation on expenses, day_closings, and cashbook...");

    const { data: sbExpenses } = await storeBOwner.client.from("expenses").select("id");
    assert.equal(sbExpenses.length, 0);

    const { data: sbClosings } = await storeBOwner.client.from("day_closings").select("id");
    assert.equal(sbClosings.length, 0);

    const { data: sbCb } = await storeBOwner.client.rpc("get_daily_cashbook", {
      p_date: today,
    });
    assert.equal(Number(sbCb.gross_sales), 0);
    assert.equal(Number(sbCb.cash_expenses), 0);

    console.log("ALL CASHBOOK & DAY CLOSING RPC + RLS TESTS PASSED!");
  } finally {
    console.log("Cleaning up test data...");
    for (const storeId of createdStoreIds) {
      await admin.from("day_closings").delete().eq("store_id", storeId);
      await admin.from("expenses").delete().eq("store_id", storeId);
      await admin.from("sales_return_items").delete().eq("store_id", storeId);
      await admin.from("sales_returns").delete().eq("store_id", storeId);
      await admin.from("store_return_counters").delete().eq("store_id", storeId);
      await admin.from("sale_payments").delete().eq("store_id", storeId);
      await admin.from("sale_items").delete().eq("store_id", storeId);
      await admin.from("sales").delete().eq("store_id", storeId);
      await admin.from("store_bill_counters").delete().eq("store_id", storeId);
      await admin.from("purchase_items").delete().eq("store_id", storeId);
      await admin.from("purchases").delete().eq("store_id", storeId);
      await admin.from("party_ledger_entries").delete().eq("store_id", storeId);
      await admin.from("batches").delete().eq("store_id", storeId);
      await admin.from("products").delete().eq("store_id", storeId);
      await admin.from("suppliers").delete().eq("store_id", storeId);
      await admin.from("customers").delete().eq("store_id", storeId);
    }
    for (const uid of createdUserIds) {
      await admin.from("profiles").delete().eq("id", uid);
      await admin.auth.admin.deleteUser(uid);
    }
    for (const storeId of createdStoreIds) {
      await admin.from("stores").delete().eq("id", storeId);
    }
  }
}

main().catch((err) => {
  console.error("TEST FAILED:", err);
  process.exit(1);
});
