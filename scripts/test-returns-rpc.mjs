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
  console.error(
    "Missing NEXT_PUBLIC_SUPABASE_URL, ANON/PUBLISHABLE key, or SUPABASE_SERVICE_ROLE_KEY."
  );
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
  const password = "TestUser!2026";
  const createdUserIds = [];
  const createdStoreIds = [];

  try {
    console.log("1. Setting up isolated test stores, owner, cashier, and store B...");

    const owner = await createAuthedUser(
      `ret-owner-${runId}@pharmadesk.test`,
      password,
      "Return Test Owner"
    );
    createdUserIds.push(owner.userId);

    const cashier = await createAuthedUser(
      `ret-cashier-${runId}@pharmadesk.test`,
      password,
      "Return Test Cashier"
    );
    createdUserIds.push(cashier.userId);

    const storeBOwner = await createAuthedUser(
      `ret-storeb-${runId}@pharmadesk.test`,
      password,
      "Return Store B Owner"
    );
    createdUserIds.push(storeBOwner.userId);

    const { data: storeA, error: storeAErr } = await admin
      .from("stores")
      .insert({ name: `Returns Test Store A ${runId}` })
      .select("id")
      .single();
    if (storeAErr) throw storeAErr;
    createdStoreIds.push(storeA.id);

    const { data: storeB, error: storeBErr } = await admin
      .from("stores")
      .insert({ name: `Returns Test Store B ${runId}` })
      .select("id")
      .single();
    if (storeBErr) throw storeBErr;
    createdStoreIds.push(storeB.id);

    const { error: profErr } = await admin.from("profiles").upsert([
      {
        id: owner.userId,
        store_id: storeA.id,
        full_name: "Return Test Owner",
        role: "owner",
      },
      {
        id: cashier.userId,
        store_id: storeA.id,
        full_name: "Return Test Cashier",
        role: "cashier",
      },
      {
        id: storeBOwner.userId,
        store_id: storeB.id,
        full_name: "Return Store B Owner",
        role: "owner",
      },
    ]);
    if (profErr) throw profErr;

    // Create Supplier, Customer, and Product (pack_size = 10, gst = 12%)
    const { data: supplier, error: supErr } = await owner.client
      .from("suppliers")
      .insert({
        store_id: storeA.id,
        name: "Cipla Distributors Test",
        mobile: "9876500001",
        opening_balance: 0,
      })
      .select("id")
      .single();
    if (supErr) throw supErr;

    const { data: customer, error: custErr } = await owner.client
      .from("customers")
      .insert({
        store_id: storeA.id,
        name: "Rohan Mehta",
        mobile: "9876500002",
        opening_balance: 0,
      })
      .select("id")
      .single();
    if (custErr) throw custErr;

    const { data: product, error: prodErr } = await owner.client
      .from("products")
      .insert({
        store_id: storeA.id,
        name: "Azithral 500",
        company: "Alembic",
        composition: "Azithromycin 500mg",
        hsn_code: "300490",
        gst_percent: 12,
        pack_size: 10,
        unit: "TAB",
        schedule: "H",
        reorder_level: 5,
      })
      .select("id")
      .single();
    if (prodErr) throw prodErr;

    console.log("2. Recording Purchase (2 strips = 20 tabs, unpaid) and Sale (1 strip = 10 tabs, Cash)...");

    const { data: purchaseRes, error: purErr } = await owner.client.rpc(
      "create_purchase",
      {
        p_supplier_id: supplier.id,
        p_invoice_no: `INV-RET-${runId}`,
        p_invoice_date: "2026-11-29",
        p_notes: "Initial stock for returns E2E test",
        p_paid_amount: 0,
        p_payment_mode: "Cash",
        p_items: [
          {
            product_id: product.id,
            batch_no: "RET-B1",
            expiry_date: "2028-06-30",
            mrp: 112,
            purchase_rate: 80,
            qty: 2,
            free_qty: 0,
            discount_percent: 0,
            gst_percent: 12,
          },
        ],
      }
    );
    if (purErr) throw purErr;
    const purchaseId = purchaseRes.purchase_id;

    const { data: batchAfterPurchase } = await owner.client
      .from("batches")
      .select("id, qty_available")
      .eq("store_id", storeA.id)
      .eq("product_id", product.id)
      .single();
    assert.equal(batchAfterPurchase.qty_available, 20, "Initial stock should be 20 tabs");

    const { data: purchaseItems } = await owner.client
      .from("purchase_items")
      .select("id, total_base_units")
      .eq("purchase_id", purchaseId);
    assert.equal(purchaseItems.length, 1);
    const purchaseItemId = purchaseItems[0].id;

    const { data: billRes, error: billErr } = await owner.client.rpc(
      "create_bill",
      {
        p_customer_id: customer.id,
        p_doctor_id: null,
        p_payment_mode: "Cash",
        p_discount_percent: 0,
        p_paid_amount: 112,
        p_notes: "Bill for sales return test",
        p_items: [
          {
            product_id: product.id,
            strips: 1,
            tabs: 0,
          },
        ],
      }
    );
    if (billErr) throw billErr;
    const saleId = billRes.sale_id;

    const { data: batchAfterSale } = await owner.client
      .from("batches")
      .select("qty_available")
      .eq("id", batchAfterPurchase.id)
      .single();
    assert.equal(batchAfterSale.qty_available, 10, "Stock after sale should be 10 tabs");

    const { data: saleItems } = await owner.client
      .from("sale_items")
      .select("id, qty_base_units, line_total")
      .eq("sale_id", saleId);
    assert.equal(saleItems.length, 1);
    assert.equal(saleItems[0].qty_base_units, 10);
    const saleItemId = saleItems[0].id;

    console.log("3. Testing Sales Return #1 (Cash refund, 4 tabs as cashier)...");

    const { data: sr1, error: sr1Err } = await cashier.client.rpc(
      "create_sales_return",
      {
        p_sale_id: saleId,
        p_refund_mode: "Cash",
        p_reason: "Patient changed dose",
        p_items: [{ sale_item_id: saleItemId, qty_base_units: 4 }],
      }
    );
    if (sr1Err) throw sr1Err;
    assert.equal(sr1.return_no, "SR000001");
    assert.equal(Number(sr1.refunded_amount), Number(sr1.total_amount));
    assert(Number(sr1.total_amount) > 0, "Sales return #1 total should be > 0");

    const { data: batchAfterSr1 } = await owner.client
      .from("batches")
      .select("qty_available")
      .eq("id", batchAfterPurchase.id)
      .single();
    assert.equal(batchAfterSr1.qty_available, 14, "Stock should restore 10 -> 14");

    const { data: sr1Payments } = await owner.client
      .from("sale_payments")
      .select("amount, payment_mode, notes")
      .eq("sale_id", saleId)
      .lt("amount", 0);
    assert.equal(sr1Payments.length, 1, "Should insert negative refund row in sale_payments");
    assert.equal(Number(sr1Payments[0].amount), -Number(sr1.total_amount));

    console.log("4. Testing Sales Return #2 (Ledger Credit, remaining 6 tabs)...");

    const { data: sr2, error: sr2Err } = await owner.client.rpc(
      "create_sales_return",
      {
        p_sale_id: saleId,
        p_refund_mode: "Ledger Credit",
        p_reason: "Remaining 6 tabs returned for credit",
        p_items: [{ sale_item_id: saleItemId, qty_base_units: 6 }],
      }
    );
    if (sr2Err) throw sr2Err;
    assert.equal(sr2.return_no, "SR000002");
    assert.equal(Number(sr2.refunded_amount), 0, "Ledger Credit does not pay out cash");

    const { data: batchAfterSr2 } = await owner.client
      .from("batches")
      .select("qty_available")
      .eq("id", batchAfterPurchase.id)
      .single();
    assert.equal(batchAfterSr2.qty_available, 20, "Stock should restore 14 -> 20");

    const { data: custLedger } = await owner.client
      .from("party_ledger_entries")
      .select("entry_type, amount")
      .eq("party_type", "customer")
      .eq("customer_id", customer.id);
    const custCredits = custLedger
      .filter((e) => e.entry_type === "credit")
      .reduce((s, e) => s + Number(e.amount), 0);
    const custDebits = custLedger
      .filter((e) => e.entry_type === "debit")
      .reduce((s, e) => s + Number(e.amount), 0);
    // Original sale (debit = credit? Cash bill puts debit=total + credit=total)
    // SR1 (Cash): credit=sr1.total + debit=sr1.total (net 0)
    // SR2 (Ledger Credit): credit=sr2.total only -> net credit increases by sr2.total
    assert(
      Math.abs(custCredits - custDebits - Number(sr2.total_amount)) < 0.05,
      `Customer ledger net credit should equal SR2 total (${sr2.total_amount}), got credits=${custCredits}, debits=${custDebits}`
    );

    console.log("5. Testing over-return guard on Sales Return...");

    const { error: overSrErr } = await owner.client.rpc(
      "create_sales_return",
      {
        p_sale_id: saleId,
        p_refund_mode: "Cash",
        p_reason: "Over-return attempt",
        p_items: [{ sale_item_id: saleItemId, qty_base_units: 1 }],
      }
    );
    assert(overSrErr, "Over-returning beyond sold qty must fail");
    assert(
      overSrErr.message.includes("only 0 returnable units remaining"),
      `Unexpected over-return error: ${overSrErr.message}`
    );

    console.log("6. Testing Purchase Return #1 (Ledger Debit, 5 tabs) & RBAC/stock guards...");

    // Cashier cannot create purchase return
    const { error: cashierPrErr } = await cashier.client.rpc(
      "create_purchase_return",
      {
        p_purchase_id: purchaseId,
        p_return_date: "2026-11-30",
        p_settlement_mode: "Ledger Debit",
        p_reason: "Cashier should be blocked",
        p_items: [{ purchase_item_id: purchaseItemId, qty_base_units: 1 }],
      }
    );
    assert(cashierPrErr, "Cashier must be blocked from purchase return");
    assert(
      cashierPrErr.message.includes("Unauthorized"),
      `Unexpected cashier PR error: ${cashierPrErr.message}`
    );

    const { data: pr1, error: pr1Err } = await owner.client.rpc(
      "create_purchase_return",
      {
        p_purchase_id: purchaseId,
        p_return_date: "2026-11-30",
        p_settlement_mode: "Ledger Debit",
        p_reason: "Damaged outer pack",
        p_items: [{ purchase_item_id: purchaseItemId, qty_base_units: 5 }],
      }
    );
    if (pr1Err) throw pr1Err;
    assert.equal(pr1.return_no, "PR000001");
    assert.equal(pr1.settlement_mode, "Ledger Debit");

    const { data: batchAfterPr1 } = await owner.client
      .from("batches")
      .select("qty_available")
      .eq("id", batchAfterPurchase.id)
      .single();
    assert.equal(batchAfterPr1.qty_available, 15, "Stock should deduct 20 -> 15");

    // Try returning 16 tabs (more than remaining 15)
    const { error: overPrErr } = await owner.client.rpc(
      "create_purchase_return",
      {
        p_purchase_id: purchaseId,
        p_return_date: "2026-11-30",
        p_settlement_mode: "Ledger Debit",
        p_reason: "Over-return purchase test",
        p_items: [{ purchase_item_id: purchaseItemId, qty_base_units: 16 }],
      }
    );
    assert(overPrErr, "Over-returning purchase beyond remaining/stock must fail");

    console.log("7. Testing Purchase Return #2 (Immediate Cash refund, 3 tabs)...");

    const { data: pr2, error: pr2Err } = await owner.client.rpc(
      "create_purchase_return",
      {
        p_purchase_id: purchaseId,
        p_return_date: "2026-11-30",
        p_settlement_mode: "Cash",
        p_reason: "Immediate distributor cash refund",
        p_items: [{ purchase_item_id: purchaseItemId, qty_base_units: 3 }],
      }
    );
    if (pr2Err) throw pr2Err;
    assert.equal(pr2.return_no, "PR000002");

    const { data: batchAfterPr2 } = await owner.client
      .from("batches")
      .select("qty_available")
      .eq("id", batchAfterPurchase.id)
      .single();
    assert.equal(batchAfterPr2.qty_available, 12, "Stock should deduct 15 -> 12");

    const { data: supLedger } = await owner.client
      .from("party_ledger_entries")
      .select("entry_type, amount, reference_type")
      .eq("party_type", "supplier")
      .eq("supplier_id", supplier.id);

    const supReturnDebits = supLedger
      .filter((e) => e.reference_type === "return" && e.entry_type === "debit")
      .reduce((s, e) => s + Number(e.amount), 0);
    const supReturnCredits = supLedger
      .filter((e) => e.reference_type === "receipt" && e.entry_type === "credit")
      .reduce((s, e) => s + Number(e.amount), 0);

    assert(
      Math.abs(supReturnDebits - (Number(pr1.total_amount) + Number(pr2.total_amount))) < 0.05,
      "Supplier debit entries should sum to PR1 + PR2"
    );
    assert(
      Math.abs(supReturnCredits - Number(pr2.total_amount)) < 0.05,
      "Immediate Cash refund on PR2 should post offsetting credit receipt"
    );

    console.log("8. Testing RLS isolation from Store B...");

    const { data: storeBSalesReturns, error: sbSrErr } = await storeBOwner.client
      .from("sales_returns")
      .select("id");
    if (sbSrErr) throw sbSrErr;
    assert.equal(storeBSalesReturns.length, 0, "Store B must see 0 sales_returns");

    const { data: storeBPurchaseReturns, error: sbPrErr } = await storeBOwner.client
      .from("purchase_returns")
      .select("id");
    if (sbPrErr) throw sbPrErr;
    assert.equal(storeBPurchaseReturns.length, 0, "Store B must see 0 purchase_returns");

    console.log("ALL RETURNS RPC + RLS TESTS PASSED!");
  } finally {
    console.log("Cleaning up test data...");
    for (const storeId of createdStoreIds) {
      await admin.from("sales_return_items").delete().eq("store_id", storeId);
      await admin.from("sales_returns").delete().eq("store_id", storeId);
      await admin.from("purchase_return_items").delete().eq("store_id", storeId);
      await admin.from("purchase_returns").delete().eq("store_id", storeId);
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
