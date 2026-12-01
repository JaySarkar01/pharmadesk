import { z } from "zod";
import type { ProductSchedule, ProductUnit } from "@/types";

export const PRODUCT_UNITS = [
  "TAB",
  "CAP",
  "SYP",
  "INJ",
  "TUBE",
  "DROPS",
  "SACHET",
  "OINT",
  "OTHER",
] as const satisfies readonly ProductUnit[];

export const PRODUCT_SCHEDULES = [
  "OTC",
  "H",
  "H1",
  "X",
] as const satisfies readonly ProductSchedule[];

export const GST_RATES = [0, 5, 12, 18, 28] as const;

export const UNIT_LABELS: Record<ProductUnit, string> = {
  TAB: "Tablet (Strip)",
  CAP: "Capsule (Strip)",
  SYP: "Syrup (Bottle)",
  INJ: "Injection (Vial/Amp)",
  TUBE: "Tube",
  DROPS: "Drops",
  SACHET: "Sachet",
  OINT: "Ointment",
  OTHER: "Other",
};

export const SCHEDULE_LABELS: Record<ProductSchedule, string> = {
  OTC: "OTC (Over the Counter)",
  H: "Schedule H (Rx)",
  H1: "Schedule H1 (Strict Rx)",
  X: "Schedule X (Narcotic/Psychotropic)",
};

export const productSaltSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Salt name is required")
    .max(120, "Salt name must be under 120 characters"),
  strength: z
    .string()
    .trim()
    .max(40, "Strength must be under 40 characters")
    .default(""),
});

export type ProductSaltInput = z.input<typeof productSaltSchema>;

const STRENGTH_REGEX =
  /([0-9]+(?:\.[0-9]+)?\s*(?:mcg|µg|ug|mg|gm|ml|iu|g|l|%)(?:\s*\/\s*[0-9]*(?:\.[0-9]+)?\s*(?:ml|g|l))?)/i;

const STRIP_QUALIFIERS_REGEX =
  /(\b(?:IP|BP|USP|NF|SR|ER|CR|DR|XR|MR|PR|LA|MD|DT|Gastro-Resistant|Sustained-Release|Extended-Release)\b|w\/w|w\/v|v\/v)/gi;

export function normalizeSaltStrength(rawStrength: string): string {
  return rawStrength
    .trim()
    .replace(/\s+/g, " ")
    .replace(/\s+(mcg|µg|ug|mg|gm|ml|g|l|%)/gi, "$1");
}

export function normalizeSaltName(rawName: string): string {
  return rawName.trim().replace(/\s+/g, " ").toLowerCase();
}

export function normalizeStrengthKey(rawStrength: string): string {
  return rawStrength.trim().replace(/\s+/g, "").toLowerCase();
}

/**
 * Mirrors private.parse_composition_parts() in Postgres so live form parsing
 * matches database backfill behavior.
 */
export function parseCompositionToSalts(
  composition: string
): Array<{ name: string; strength: string }> {
  const trimmed = composition.trim();
  if (!trimmed) return [];

  const tokens = trimmed
    .split(/\s*\+\s*/)
    .map((t) => t.trim().replace(/\s+/g, " "))
    .filter(Boolean);

  const hasVitaminWord = /\bVitamin\b/i.test(trimmed);
  const seen = new Set<string>();
  const results: Array<{ name: string; strength: string }> = [];

  for (const tok of tokens) {
    const match = tok.match(STRENGTH_REGEX);
    const strength = match?.[1] ? normalizeSaltStrength(match[1]) : "";
    const withoutStrength = match
      ? tok.replace(STRENGTH_REGEX, " ")
      : tok;

    let name = withoutStrength
      .replace(STRIP_QUALIFIERS_REGEX, " ")
      .replace(/\s+/g, " ")
      .replace(/^[ ,\-/+]+|[ ,\-/+]+$/g, "")
      .trim();

    if (/^B[0-9]+$/i.test(name) && hasVitaminWord) {
      name = `Vitamin ${name.toUpperCase()}`;
    }

    if (!name) continue;
    const key = normalizeSaltName(name);
    if (seen.has(key)) continue;
    seen.add(key);
    results.push({ name, strength });
  }

  return results;
}

export function formatSaltsToComposition(
  salts: Array<{ name: string; strength?: string }>
): string {
  return salts
    .map((s) => {
      const name = s.name.trim().replace(/\s+/g, " ");
      const strength = normalizeSaltStrength(s.strength ?? "");
      if (!name) return "";
      return strength ? `${name} ${strength}` : name;
    })
    .filter(Boolean)
    .join(" + ");
}

export const productSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Medicine name must be at least 2 characters")
    .max(150, "Medicine name must be under 150 characters"),
  company: z
    .string()
    .trim()
    .max(120, "Company name must be under 120 characters"),
  composition: z
    .string()
    .trim()
    .max(300, "Salt / composition must be under 300 characters"),
  salts: z.array(productSaltSchema).optional(),
  hsn_code: z
    .string()
    .trim()
    .max(20, "HSN code must be under 20 characters")
    .refine((val) => val === "" || /^\d{4,8}$/.test(val), {
      message: "HSN code must be 4 to 8 digits or blank",
    }),
  gst_percent: z
    .number({ message: "Enter a valid GST %" })
    .min(0, "GST % cannot be negative")
    .max(100, "GST % cannot exceed 100"),
  pack_size: z
    .number({ message: "Enter a valid pack size" })
    .int("Pack size must be a whole number")
    .min(1, "Pack size must be at least 1")
    .max(10000, "Pack size is too large"),
  unit: z.enum(PRODUCT_UNITS),
  rack: z.string().trim().max(40, "Rack location must be under 40 characters"),
  schedule: z.enum(PRODUCT_SCHEDULES),
  reorder_level: z
    .number({ message: "Enter a valid reorder level" })
    .int("Reorder level must be a whole number")
    .min(0, "Reorder level cannot be negative")
    .max(1000000, "Reorder level is too large"),
  is_active: z.boolean(),
});

export type ProductInput = z.input<typeof productSchema>;
export type ProductValues = z.output<typeof productSchema>;
