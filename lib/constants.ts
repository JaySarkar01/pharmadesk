export const SITE_CONFIG = {
  name: "PharmaDesk",
  tagline: "Modern Pharmacy ERP for Indian Medical Stores",
  description:
    "Multi-tenant Pharmacy ERP built for Indian chemists & medical stores. FEFO batch & expiry tracking, strip-to-tablet billing, GST-ready reports, generic alternatives, and low-stock alerts.",
  url: process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
};

export const LANDING_NAV_LINKS = [
  { label: "Features", href: "#features" },
  { label: "How It Works", href: "#how-it-works" },
  { label: "FAQ", href: "#faq" },
] as const;

export const FEATURES = [
  {
    id: "billing",
    title: "Fast Strip & Tablet Billing",
    description:
      "Bill by strip or loose tablets with automatic pack-size conversion, instant MRP calculation, and clean GST-compliant thermal or A4 invoices.",
    highlight: "POS & Invoicing",
  },
  {
    id: "batch-expiry",
    title: "FEFO Batch & Expiry Control",
    description:
      "Track every medicine by batch number, expiry date, MRP, and purchase rate. First-Expiry-First-Out (FEFO) selection prevents expired stock from ever being billed.",
    highlight: "Zero Expired Sales",
  },
  {
    id: "gst-reports",
    title: "GST-Ready Reports",
    description:
      "Generate GSTR-1, GSTR-3B summaries, HSN-wise tax breakdowns, and CGST/SGST ledgers ready for your CA in one click.",
    highlight: "5% • 12% • 18% GST",
  },
  {
    id: "generics",
    title: "Generic Salt Alternatives",
    description:
      "Instantly surface composition-matched generic substitutes at the counter when a prescribed brand is out of stock or a customer asks for an affordable option.",
    highlight: "Salt Search",
  },
  {
    id: "stock-alerts",
    title: "Smart Stock & Near-Expiry Alerts",
    description:
      "Get proactive alerts for low-stock thresholds and batches expiring in 30, 60, or 90 days so you can return or clear stock before it turns into dead loss.",
    highlight: "Real-Time Alerts",
  },
] as const;

export const HOW_IT_WORKS_STEPS = [
  {
    step: "01",
    title: "Request",
    subtitle: "Submit your store details",
    description:
      "Fill out a quick access request with your pharmacy name, Drug License number, GSTIN, and owner contact details.",
  },
  {
    step: "02",
    title: "Approval",
    subtitle: "Verified onboarding",
    description:
      "Our team verifies your store credentials, provisions your isolated multi-tenant workspace, and activates your owner account.",
  },
  {
    step: "03",
    title: "Start",
    subtitle: "Bill & manage inventory",
    description:
      "Log in, add your opening batches or upload purchase bills, invite your pharmacists and cashiers, and start billing in minutes.",
  },
] as const;

export const FAQS = [
  {
    question: "How does strip-to-tablet conversion work during billing?",
    answer:
      "Every medicine stores its pack size (for example, 10 or 15 tablets per strip). Inventory is tracked in base units (tablets) per batch, so your staff can bill 1 strip or 4 loose tablets and stock deducts accurately without manual math.",
  },
  {
    question: "Can PharmaDesk prevent staff from selling expired medicines?",
    answer:
      "Yes. Sales use strict FEFO (First-Expiry-First-Out) batch selection at the database level. Expired batches are automatically blocked from billing so they can never be sold at the counter.",
  },
  {
    question: "Is our store's data isolated from other pharmacies?",
    answer:
      "Yes. Every business table is scoped by store_id and enforced with PostgreSQL Row-Level Security (RLS), ensuring your inventory, sales, purchases, and customer records are strictly isolated to your store.",
  },
  {
    question: "What staff roles are supported?",
    answer:
      "PharmaDesk supports three roles per store: Owner (full access, reports, staff & settings), Pharmacist (inventory, purchases, returns, and billing), and Cashier (fast counter billing and returns).",
  },
  {
    question: "How do I get started?",
    answer:
      "Click 'Request Access' to submit your pharmacy details. Once approved by our admin team, you will receive login credentials to access your store dashboard.",
  },
] as const;
