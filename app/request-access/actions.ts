"use server";

import { headers } from "next/headers";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  type ShopRequestInput,
  shopRequestSchema,
} from "@/lib/validations/shop-request";

export interface SubmitShopRequestResult {
  ok: boolean;
  error?: string;
  fieldErrors?: Partial<Record<keyof ShopRequestInput, string>>;
}

export async function submitShopRequestAction(
  rawInput: ShopRequestInput
): Promise<SubmitShopRequestResult> {
  // 1. Honeypot check: silently succeed without storing spam
  if (rawInput.website && rawInput.website.trim().length > 0) {
    return { ok: true };
  }

  // 2. Server-side Zod validation
  const parsed = shopRequestSchema.safeParse(rawInput);
  if (!parsed.success) {
    const fieldErrors: Partial<Record<keyof ShopRequestInput, string>> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path[0] as keyof ShopRequestInput | undefined;
      if (key && !fieldErrors[key]) {
        fieldErrors[key] = issue.message;
      }
    }
    return {
      ok: false,
      error: "Please fix the highlighted fields and try again.",
      fieldErrors,
    };
  }

  const data = parsed.data;

  // 3. Rate limit: max 3 requests per IP per hour
  const headersList = await headers();
  const clientIp = getClientIp(headersList);
  const rateLimit = checkRateLimit(
    `shop-request:${clientIp}`,
    3,
    60 * 60 * 1000
  );

  if (!rateLimit.allowed) {
    const minutes = Math.ceil(rateLimit.retryAfterSeconds / 60);
    return {
      ok: false,
      error: `Too many requests from your network. Please try again in about ${minutes} minute${minutes === 1 ? "" : "s"}.`,
    };
  }

  try {
    const supabase = createAdminClient();

    // 4. Duplicate check on email or mobile (server-side only; shop_requests has no public SELECT)
    const { data: existing, error: lookupError } = await supabase
      .from("shop_requests")
      .select("id, email, mobile")
      .or(`email.eq.${data.email},mobile.eq.${data.mobile}`)
      .limit(1);

    if (lookupError) {
      console.error("shop_requests duplicate check error:", lookupError.message);
      return {
        ok: false,
        error: "Unable to process your request right now. Please try again.",
      };
    }

    if (existing && existing.length > 0) {
      const dup = existing[0];
      const fieldErrors: Partial<Record<keyof ShopRequestInput, string>> = {};
      if (dup.email === data.email) {
        fieldErrors.email = "A request with this email already exists.";
      }
      if (dup.mobile === data.mobile) {
        fieldErrors.mobile =
          "A request with this mobile number already exists.";
      }
      return {
        ok: false,
        error:
          "A store request with this email or mobile number has already been submitted.",
        fieldErrors,
      };
    }

    // 5. Insert pending row
    const { error: insertError } = await supabase.from("shop_requests").insert({
      owner_name: data.owner_name,
      shop_name: data.shop_name,
      mobile: data.mobile,
      email: data.email,
      city: data.city,
      state: data.state,
      gstin: data.gstin || null,
      drug_license_no: data.drug_license_no,
      message: data.message || null,
      status: "pending",
    });

    if (insertError) {
      console.error("shop_requests insert error:", insertError.message);
      return {
        ok: false,
        error: "Failed to submit your request. Please try again shortly.",
      };
    }

    return { ok: true };
  } catch (err) {
    console.error("submitShopRequestAction unexpected error:", err);
    return {
      ok: false,
      error:
        "Server configuration error. Please contact support if this persists.",
    };
  }
}
