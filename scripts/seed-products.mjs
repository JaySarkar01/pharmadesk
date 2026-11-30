/**
 * Seed 50 realistic Indian medicines into public.products for a store.
 *
 * Usage:
 *   npm run seed:products -- --store-id=<uuid>
 *   npm run seed:products   (auto-picks if exactly 1 active store exists, else lists stores)
 */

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
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
  console.error(
    "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env"
  );
  process.exit(1);
}

const SAMPLE_MEDICINES = [
  { name: "Dolo 650 Tablet", company: "Micro Labs Ltd", composition: "Paracetamol IP 650mg", hsn_code: "30049099", gst_percent: 12, pack_size: 15, unit: "TAB", rack: "A-01", schedule: "OTC", reorder_level: 50 },
  { name: "Crocin Advance 500 Tablet", company: "Haleon India", composition: "Paracetamol IP 500mg", hsn_code: "30049099", gst_percent: 12, pack_size: 20, unit: "TAB", rack: "A-01", schedule: "OTC", reorder_level: 40 },
  { name: "Azithral 500 Tablet", company: "Alembic Pharmaceuticals", composition: "Azithromycin IP 500mg", hsn_code: "30042099", gst_percent: 12, pack_size: 5, unit: "TAB", rack: "B-02", schedule: "H", reorder_level: 25 },
  { name: "Augmentin 625 Duo Tablet", company: "GSK Pharmaceuticals", composition: "Amoxycillin 500mg + Clavulanic Acid 125mg", hsn_code: "30041020", gst_percent: 12, pack_size: 10, unit: "TAB", rack: "B-01", schedule: "H", reorder_level: 30 },
  { name: "Moxikind-CV 625 Tablet", company: "Mankind Pharma", composition: "Amoxycillin 500mg + Clavulanic Acid 125mg", hsn_code: "30041020", gst_percent: 12, pack_size: 10, unit: "TAB", rack: "B-01", schedule: "H", reorder_level: 30 },
  { name: "Pan-D Capsule PR", company: "Alkem Laboratories", composition: "Pantoprazole 40mg + Domperidone 30mg", hsn_code: "30049099", gst_percent: 12, pack_size: 15, unit: "CAP", rack: "A-03", schedule: "H", reorder_level: 45 },
  { name: "Pantocid DSR Capsule", company: "Sun Pharma", composition: "Pantoprazole 40mg + Domperidone 30mg SR", hsn_code: "30049099", gst_percent: 12, pack_size: 15, unit: "CAP", rack: "A-03", schedule: "H", reorder_level: 40 },
  { name: "Omez 20 Capsule", company: "Dr. Reddy's Laboratories", composition: "Omeprazole IP 20mg", hsn_code: "30049099", gst_percent: 12, pack_size: 20, unit: "CAP", rack: "A-04", schedule: "H", reorder_level: 30 },
  { name: "Rantac 150 Tablet", company: "J.B. Chemicals", composition: "Ranitidine IP 150mg", hsn_code: "30049099", gst_percent: 12, pack_size: 30, unit: "TAB", rack: "A-04", schedule: "H", reorder_level: 30 },
  { name: "Shelcal 500 Tablet", company: "Torrent Pharmaceuticals", composition: "Calcium 500mg + Vitamin D3 250 IU", hsn_code: "30049099", gst_percent: 12, pack_size: 15, unit: "TAB", rack: "C-01", schedule: "OTC", reorder_level: 30 },
  { name: "Allegra 120mg Tablet", company: "Sanofi India", composition: "Fexofenadine Hydrochloride IP 120mg", hsn_code: "30049099", gst_percent: 12, pack_size: 10, unit: "TAB", rack: "C-03", schedule: "H", reorder_level: 20 },
  { name: "Montair LC Tablet", company: "Cipla Ltd", composition: "Montelukast 10mg + Levocetirizine 5mg", hsn_code: "30049099", gst_percent: 12, pack_size: 15, unit: "TAB", rack: "C-03", schedule: "H", reorder_level: 30 },
  { name: "Okacet 10mg Tablet", company: "Cipla Ltd", composition: "Cetirizine Hydrochloride IP 10mg", hsn_code: "30049099", gst_percent: 12, pack_size: 10, unit: "TAB", rack: "C-04", schedule: "OTC", reorder_level: 40 },
  { name: "Sinarest New Tablet", company: "Centaur Pharmaceuticals", composition: "Paracetamol 500mg + Phenylephrine 10mg + Chlorpheniramine 2mg", hsn_code: "30049099", gst_percent: 12, pack_size: 15, unit: "TAB", rack: "A-02", schedule: "OTC", reorder_level: 45 },
  { name: "Combiflam Tablet", company: "Sanofi India", composition: "Ibuprofen 400mg + Paracetamol 325mg", hsn_code: "30049099", gst_percent: 12, pack_size: 20, unit: "TAB", rack: "A-02", schedule: "OTC", reorder_level: 40 },
  { name: "Zerodol-SP Tablet", company: "Ipca Laboratories", composition: "Aceclofenac 100mg + Paracetamol 325mg + Serratiopeptidase 15mg", hsn_code: "30049099", gst_percent: 12, pack_size: 10, unit: "TAB", rack: "A-05", schedule: "H", reorder_level: 30 },
  { name: "Telma 40 Tablet", company: "Glenmark Pharmaceuticals", composition: "Telmisartan IP 40mg", hsn_code: "30049099", gst_percent: 12, pack_size: 15, unit: "TAB", rack: "D-01", schedule: "H", reorder_level: 30 },
  { name: "Stamlo 5 Tablet", company: "Dr. Reddy's Laboratories", composition: "Amlodipine Besilate IP 5mg", hsn_code: "30049099", gst_percent: 12, pack_size: 15, unit: "TAB", rack: "D-01", schedule: "H", reorder_level: 25 },
  { name: "Metpure-XL 25 Tablet", company: "Emcure Pharmaceuticals", composition: "Metoprolol Succinate ER 25mg", hsn_code: "30049099", gst_percent: 12, pack_size: 20, unit: "TAB", rack: "D-02", schedule: "H", reorder_level: 20 },
  { name: "Atorva 10mg Tablet", company: "Zydus Lifesciences", composition: "Atorvastatin IP 10mg", hsn_code: "30049099", gst_percent: 12, pack_size: 15, unit: "TAB", rack: "D-03", schedule: "H", reorder_level: 30 },
  { name: "Ecosprin 75 Tablet", company: "USV Pvt Ltd", composition: "Aspirin IP 75mg Gastro-Resistant", hsn_code: "30049099", gst_percent: 12, pack_size: 14, unit: "TAB", rack: "D-03", schedule: "OTC", reorder_level: 40 },
  { name: "Glycomet-GP 1 Tablet", company: "USV Pvt Ltd", composition: "Glimepiride 1mg + Metformin 500mg SR", hsn_code: "30049099", gst_percent: 12, pack_size: 15, unit: "TAB", rack: "D-04", schedule: "H", reorder_level: 30 },
  { name: "Thyronorm 50mcg Tablet", company: "Abbott India", composition: "Thyroxine Sodium IP 50mcg", hsn_code: "30043990", gst_percent: 5, pack_size: 120, unit: "TAB", rack: "D-05", schedule: "H", reorder_level: 10 },
  { name: "Taxim-O 200 Tablet", company: "Alkem Laboratories", composition: "Cefixime IP 200mg", hsn_code: "30042019", gst_percent: 12, pack_size: 10, unit: "TAB", rack: "B-03", schedule: "H1", reorder_level: 20 },
  { name: "Monocef-O 200 Tablet", company: "Aristo Pharmaceuticals", composition: "Cefpodoxime Proxetil IP 200mg", hsn_code: "30042019", gst_percent: 12, pack_size: 10, unit: "TAB", rack: "B-03", schedule: "H1", reorder_level: 20 },
  { name: "Cifran 500 Tablet", company: "Sun Pharma", composition: "Ciprofloxacin IP 500mg", hsn_code: "30042099", gst_percent: 12, pack_size: 10, unit: "TAB", rack: "B-04", schedule: "H", reorder_level: 20 },
  { name: "Clonotril 0.5 Tablet", company: "Torrent Pharmaceuticals", composition: "Clonazepam IP 0.5mg", hsn_code: "30049099", gst_percent: 12, pack_size: 15, unit: "TAB", rack: "H1-01", schedule: "H1", reorder_level: 15 },
  { name: "Alprax 0.25 Tablet", company: "Torrent Pharmaceuticals", composition: "Alprazolam IP 0.25mg", hsn_code: "30049099", gst_percent: 12, pack_size: 15, unit: "TAB", rack: "H1-01", schedule: "H1", reorder_level: 15 },
  { name: "Ultracet Tablet", company: "Janssen India", composition: "Tramadol 37.5mg + Paracetamol 325mg", hsn_code: "30049099", gst_percent: 12, pack_size: 15, unit: "TAB", rack: "H1-02", schedule: "H1", reorder_level: 15 },
  { name: "Zolfresh 10 Tablet", company: "Abbott India", composition: "Zolpidem Tartrate IP 10mg", hsn_code: "30049099", gst_percent: 12, pack_size: 15, unit: "TAB", rack: "X-01", schedule: "X", reorder_level: 10 },
  { name: "Becosules Capsule", company: "Pfizer Ltd", composition: "Vitamin B-Complex + Vitamin C", hsn_code: "30045020", gst_percent: 12, pack_size: 20, unit: "CAP", rack: "C-01", schedule: "OTC", reorder_level: 40 },
  { name: "Neurobion Forte Tablet", company: "Procter & Gamble Health", composition: "Vitamin B1 + B6 + B12", hsn_code: "30045020", gst_percent: 12, pack_size: 30, unit: "TAB", rack: "C-02", schedule: "OTC", reorder_level: 30 },
  { name: "Limcee 500mg Chewable Tablet", company: "Abbott India", composition: "Vitamin C (Ascorbic Acid) 500mg", hsn_code: "30045090", gst_percent: 12, pack_size: 15, unit: "TAB", rack: "C-02", schedule: "OTC", reorder_level: 40 },
  { name: "Zincovit Tablet", company: "Apex Laboratories", composition: "Multivitamins + Multiminerals + Grape Seed Extract", hsn_code: "30045090", gst_percent: 18, pack_size: 15, unit: "TAB", rack: "C-02", schedule: "OTC", reorder_level: 30 },
  { name: "Evion 400 Capsule", company: "Procter & Gamble Health", composition: "Vitamin E (Tocopheryl Acetate) 400mg", hsn_code: "30045090", gst_percent: 12, pack_size: 10, unit: "CAP", rack: "C-02", schedule: "OTC", reorder_level: 25 },
  { name: "Liv.52 DS Tablet", company: "Himalaya Wellness", composition: "Herbal Hepatoprotective Blend", hsn_code: "30049011", gst_percent: 12, pack_size: 60, unit: "TAB", rack: "E-01", schedule: "OTC", reorder_level: 15 },
  { name: "Benadryl Cough Formula 150ml", company: "Johnson & Johnson", composition: "Diphenhydramine + Ammonium Chloride + Sodium Citrate", hsn_code: "30049099", gst_percent: 12, pack_size: 1, unit: "SYP", rack: "S-01", schedule: "OTC", reorder_level: 15 },
  { name: "Ascoril LS Syrup 100ml", company: "Glenmark Pharmaceuticals", composition: "Levosalbutamol + Ambroxol + Guaiphenesin", hsn_code: "30049099", gst_percent: 12, pack_size: 1, unit: "SYP", rack: "S-01", schedule: "H", reorder_level: 15 },
  { name: "Digene Gel Mint 200ml", company: "Abbott India", composition: "Magnesium Hydroxide + Simethicone + Aluminium Hydroxide", hsn_code: "30049099", gst_percent: 12, pack_size: 1, unit: "SYP", rack: "S-02", schedule: "OTC", reorder_level: 15 },
  { name: "Cremaffin Plus Syrup 200ml", company: "Abbott India", composition: "Liquid Paraffin + Milk of Magnesia + Sodium Picosulfate", hsn_code: "30049099", gst_percent: 12, pack_size: 1, unit: "SYP", rack: "S-02", schedule: "OTC", reorder_level: 10 },
  { name: "Volini Gel 75g", company: "Sun Pharma", composition: "Diclofenac Diethylamine + Linseed Oil + Methyl Salicylate", hsn_code: "30049099", gst_percent: 12, pack_size: 1, unit: "TUBE", rack: "T-01", schedule: "OTC", reorder_level: 15 },
  { name: "Soframycin Skin Cream 30g", company: "Sanofi India", composition: "Framycetin Sulphate IP 1% w/w", hsn_code: "30042099", gst_percent: 12, pack_size: 1, unit: "TUBE", rack: "T-01", schedule: "H", reorder_level: 15 },
  { name: "Betadine 10% Ointment 20g", company: "Win-Medicare", composition: "Povidone-Iodine IP 10% w/w", hsn_code: "30049099", gst_percent: 12, pack_size: 1, unit: "OINT", rack: "T-02", schedule: "OTC", reorder_level: 15 },
  { name: "Candid-B Cream 20g", company: "Glenmark Pharmaceuticals", composition: "Clotrimazole 1% + Beclomethasone 0.025%", hsn_code: "30043200", gst_percent: 12, pack_size: 1, unit: "TUBE", rack: "T-02", schedule: "H", reorder_level: 15 },
  { name: "Moxicip Eye Drops 5ml", company: "Cipla Ltd", composition: "Moxifloxacin IP 0.5% w/v", hsn_code: "30042099", gst_percent: 12, pack_size: 1, unit: "DROPS", rack: "E-03", schedule: "H", reorder_level: 10 },
  { name: "Otrivin Oxy Fast Relief Nasal Drops", company: "Haleon India", composition: "Oxymetazoline Hydrochloride IP 0.05%", hsn_code: "30049099", gst_percent: 12, pack_size: 1, unit: "DROPS", rack: "E-03", schedule: "OTC", reorder_level: 15 },
  { name: "Electral ORS Sachet 21.8g", company: "FDC Limited", composition: "WHO Oral Rehydration Salts", hsn_code: "30049099", gst_percent: 5, pack_size: 1, unit: "SACHET", rack: "F-01", schedule: "OTC", reorder_level: 50 },
  { name: "Econorm 250mg Sachet", company: "Dr. Reddy's Laboratories", composition: "Saccharomyces boulardii 250mg", hsn_code: "30029090", gst_percent: 12, pack_size: 1, unit: "SACHET", rack: "F-01", schedule: "OTC", reorder_level: 25 },
  { name: "Monocef 1g Injection", company: "Aristo Pharmaceuticals", composition: "Ceftriaxone Sodium IP 1000mg", hsn_code: "30042019", gst_percent: 12, pack_size: 1, unit: "INJ", rack: "I-01", schedule: "H1", reorder_level: 15 },
  { name: "Pan IV 40mg Injection", company: "Alkem Laboratories", composition: "Pantoprazole Sodium IP 40mg", hsn_code: "30049099", gst_percent: 12, pack_size: 1, unit: "INJ", rack: "I-01", schedule: "H", reorder_level: 15 },
];

async function run() {
  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const storeArg = process.argv.find((a) => a.startsWith("--store-id="));
  let storeId = storeArg ? storeArg.split("=")[1] : null;

  if (!storeId) {
    const { data: stores, error } = await admin
      .from("stores")
      .select("id, name, status")
      .eq("status", "active");
    if (error) throw error;

    if (!stores || stores.length === 0) {
      console.error("No active stores found. Approve a store request first.");
      process.exit(1);
    }

    if (stores.length === 1) {
      storeId = stores[0].id;
      console.log(`Auto-selected active store: ${stores[0].name} (${storeId})`);
    } else {
      console.log("Multiple active stores found. Pass --store-id=<uuid>:");
      for (const s of stores) {
        console.log(`  --store-id=${s.id}  (${s.name})`);
      }
      process.exit(0);
    }
  }

  // Avoid inserting duplicates if names already exist for the store
  const { data: existing, error: exErr } = await admin
    .from("products")
    .select("name")
    .eq("store_id", storeId);
  if (exErr) throw exErr;

  const existingNames = new Set(
    (existing ?? []).map((r) => r.name.toLowerCase())
  );

  const toInsert = SAMPLE_MEDICINES.filter(
    (m) => !existingNames.has(m.name.toLowerCase())
  ).map((m) => ({ store_id: storeId, ...m }));

  if (toInsert.length === 0) {
    console.log("All 50 sample medicines already exist for this store.");
    return;
  }

  const { error: insErr } = await admin.from("products").insert(toInsert);
  if (insErr) throw insErr;

  console.log(`Seeded ${toInsert.length} sample medicines into store ${storeId}.`);
}

run().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
