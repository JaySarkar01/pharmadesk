/**
 * Multi-tenant RLS isolation test for PharmaDesk.
 *
 * Proves:
 *  1. Store A user can read Store A's own data.
 *  2. Store A user CANNOT read Store B's stores or profiles rows (0 rows returned).
 *  3. Public/anon and Store A user CANNOT SELECT from shop_requests or admin_audit_log.
 *  4. Suspending Store A immediately blocks Store A user from reading any data (0 rows).
 *
 * Usage:
 *   npm run test:rls
 *
 * Requires in .env or environment:
 *   NEXT_PUBLIC_SUPABASE_URL
 *   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (or NEXT_PUBLIC_SUPABASE_ANON_KEY)
 *   SUPABASE_SERVICE_ROLE_KEY
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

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
  console.error(
    "Missing required env vars: NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, SUPABASE_SERVICE_ROLE_KEY"
  );
  process.exit(1);
}

const adminClient = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const anonClient = createClient(SUPABASE_URL, PUBLIC_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function run() {
  const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const password = `TestPass!${suffix}`;
  const emailA = `store-a-${suffix}@example.test`;
  const emailB = `store-b-${suffix}@example.test`;

  let storeAId = null;
  let storeBId = null;
  let userAId = null;
  let userBId = null;
  let shopRequestId = null;

  try {
    console.log("1. Seeding Store A, Store B, users, and a shop_request...");

    const { data: storeA, error: storeAErr } = await adminClient
      .from("stores")
      .insert({
        name: `Test Pharmacy A ${suffix}`,
        status: "active",
        plan: "starter",
        approved_at: new Date().toISOString(),
      })
      .select("id")
      .single();
    if (storeAErr) throw storeAErr;
    storeAId = storeA.id;

    const { data: storeB, error: storeBErr } = await adminClient
      .from("stores")
      .insert({
        name: `Test Pharmacy B ${suffix}`,
        status: "active",
        plan: "starter",
        approved_at: new Date().toISOString(),
      })
      .select("id")
      .single();
    if (storeBErr) throw storeBErr;
    storeBId = storeB.id;

    const { data: createdUserA, error: userAErr } =
      await adminClient.auth.admin.createUser({
        email: emailA,
        password,
        email_confirm: true,
      });
    if (userAErr) throw userAErr;
    userAId = createdUserA.user.id;

    const { data: createdUserB, error: userBErr } =
      await adminClient.auth.admin.createUser({
        email: emailB,
        password,
        email_confirm: true,
      });
    if (userBErr) throw userBErr;
    userBId = createdUserB.user.id;

    const { error: profAErr } = await adminClient.from("profiles").insert({
      id: userAId,
      store_id: storeAId,
      role: "owner",
      full_name: "Owner A",
    });
    if (profAErr) throw profAErr;

    const { error: profBErr } = await adminClient.from("profiles").insert({
      id: userBId,
      store_id: storeBId,
      role: "owner",
      full_name: "Owner B",
    });
    if (profBErr) throw profBErr;

    const { data: reqRow, error: reqErr } = await adminClient
      .from("shop_requests")
      .insert({
        owner_name: "Test Owner",
        shop_name: `Test Request ${suffix}`,
        mobile: "9876543210",
        email: `req-${suffix}@example.test`,
        city: "Pune",
        state: "Maharashtra",
        drug_license_no: `DL-${suffix}`,
      })
      .select("id")
      .single();
    if (reqErr) throw reqErr;
    shopRequestId = reqRow.id;

    console.log("2. Verifying anon cannot SELECT shop_requests...");
    const { data: anonReqs } = await anonClient
      .from("shop_requests")
      .select("id");
    assert.equal(
      (anonReqs ?? []).length,
      0,
      "Anon should not be able to read shop_requests"
    );

    console.log("3. Signing in as Store A owner...");
    const storeAClient = createClient(SUPABASE_URL, PUBLIC_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { error: signInErr } = await storeAClient.auth.signInWithPassword({
      email: emailA,
      password,
    });
    if (signInErr) throw signInErr;

    console.log("4. Verifying Store A owner sees Store A data only...");
    const { data: visibleStores, error: visStoreErr } = await storeAClient
      .from("stores")
      .select("id, name");
    if (visStoreErr) throw visStoreErr;
    assert.equal(visibleStores.length, 1, "Store A should see exactly 1 store");
    assert.equal(visibleStores[0].id, storeAId);

    const { data: storeBAsA, error: storeBAsAErr } = await storeAClient
      .from("stores")
      .select("id")
      .eq("id", storeBId);
    if (storeBAsAErr) throw storeBAsAErr;
    assert.equal(storeBAsA.length, 0, "Store A must NOT read Store B");

    const { data: visibleProfiles, error: visProfErr } = await storeAClient
      .from("profiles")
      .select("id, store_id");
    if (visProfErr) throw visProfErr;
    assert.equal(
      visibleProfiles.length,
      1,
      "Store A should see only Store A profiles"
    );
    assert.equal(visibleProfiles[0].store_id, storeAId);

    const { data: storeBProfilesAsA, error: storeBProfErr } = await storeAClient
      .from("profiles")
      .select("id")
      .eq("store_id", storeBId);
    if (storeBProfErr) throw storeBProfErr;
    assert.equal(
      storeBProfilesAsA.length,
      0,
      "Store A must NOT read Store B profiles"
    );

    console.log("5. Verifying Store A owner cannot read shop_requests or admin_audit_log...");
    const { data: reqsAsA } = await storeAClient
      .from("shop_requests")
      .select("id");
    assert.equal(
      (reqsAsA ?? []).length,
      0,
      "Authenticated store user must NOT read shop_requests"
    );

    const { data: auditAsA } = await storeAClient
      .from("admin_audit_log")
      .select("id");
    assert.equal(
      (auditAsA ?? []).length,
      0,
      "Authenticated store user must NOT read admin_audit_log"
    );

    console.log("6. Suspending Store A and verifying zero data access...");
    const { error: suspendErr } = await adminClient
      .from("stores")
      .update({ status: "suspended" })
      .eq("id", storeAId);
    if (suspendErr) throw suspendErr;

    const { data: storesWhenSuspended, error: suspStoreErr } =
      await storeAClient.from("stores").select("id");
    if (suspStoreErr) throw suspStoreErr;
    assert.equal(
      storesWhenSuspended.length,
      0,
      "Suspended store user must get 0 rows from stores"
    );

    const { data: profilesWhenSuspended, error: suspProfErr } =
      await storeAClient.from("profiles").select("id");
    if (suspProfErr) throw suspProfErr;
    assert.equal(
      profilesWhenSuspended.length,
      0,
      "Suspended store user must get 0 rows from profiles"
    );

    console.log("PASS: All multi-tenant RLS isolation checks succeeded.");
  } finally {
    console.log("7. Cleaning up test records...");
    if (shopRequestId) {
      await adminClient.from("shop_requests").delete().eq("id", shopRequestId);
    }
    if (userAId) await adminClient.auth.admin.deleteUser(userAId);
    if (userBId) await adminClient.auth.admin.deleteUser(userBId);
    if (storeAId) await adminClient.from("stores").delete().eq("id", storeAId);
    if (storeBId) await adminClient.from("stores").delete().eq("id", storeBId);
  }
}

run().catch((err) => {
  console.error("FAIL:", err);
  process.exit(1);
});
