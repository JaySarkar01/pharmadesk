import { z } from "zod";

export const INDIAN_STATES = [
  "Andhra Pradesh",
  "Arunachal Pradesh",
  "Assam",
  "Bihar",
  "Chhattisgarh",
  "Delhi",
  "Goa",
  "Gujarat",
  "Haryana",
  "Himachal Pradesh",
  "Jammu and Kashmir",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Ladakh",
  "Madhya Pradesh",
  "Maharashtra",
  "Manipur",
  "Meghalaya",
  "Mizoram",
  "Nagaland",
  "Odisha",
  "Puducherry",
  "Punjab",
  "Rajasthan",
  "Sikkim",
  "Tamil Nadu",
  "Telangana",
  "Tripura",
  "Uttar Pradesh",
  "Uttarakhand",
  "West Bengal",
] as const;

export const GSTIN_REGEX =
  /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

export function normalizeIndianMobile(raw: string): string {
  const digits = raw.replace(/[\s\-()]/g, "");
  if (digits.startsWith("+91") && digits.length === 13) {
    return digits.slice(3);
  }
  if (digits.startsWith("91") && digits.length === 12) {
    return digits.slice(2);
  }
  if (digits.startsWith("0") && digits.length === 11) {
    return digits.slice(1);
  }
  return digits;
}

export const shopRequestSchema = z.object({
  owner_name: z
    .string()
    .trim()
    .min(2, "Owner name must be at least 2 characters")
    .max(100, "Owner name must be under 100 characters"),
  shop_name: z
    .string()
    .trim()
    .min(2, "Shop name must be at least 2 characters")
    .max(150, "Shop name must be under 150 characters"),
  mobile: z
    .string()
    .trim()
    .transform(normalizeIndianMobile)
    .refine((val) => /^[6-9]\d{9}$/.test(val), {
      message: "Enter a valid 10-digit Indian mobile number",
    }),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Enter a valid email address")
    .max(150, "Email must be under 150 characters"),
  city: z
    .string()
    .trim()
    .min(2, "City is required")
    .max(80, "City must be under 80 characters"),
  state: z
    .string()
    .trim()
    .min(2, "State is required")
    .max(80, "State must be under 80 characters"),
  gstin: z
    .string()
    .trim()
    .transform((val) => val.toUpperCase())
    .refine((val) => val === "" || GSTIN_REGEX.test(val), {
      message: "Enter a valid 15-character GSTIN or leave blank",
    }),
  drug_license_no: z
    .string()
    .trim()
    .min(4, "Drug License number is required (min 4 characters)")
    .max(80, "Drug License number must be under 80 characters"),
  message: z
    .string()
    .trim()
    .max(1000, "Message must be under 1000 characters"),
  // Honeypot field: must remain empty for legitimate users
  website: z.string().optional(),
});

export type ShopRequestInput = z.input<typeof shopRequestSchema>;
export type ShopRequestValues = z.output<typeof shopRequestSchema>;
