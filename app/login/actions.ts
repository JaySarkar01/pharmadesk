"use server";

import { timingSafeEqual } from "node:crypto";
import bcrypt from "bcryptjs";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { logAdminAuditEvent } from "@/lib/admin/audit";
import {
  clearAdminFailedAttempts,
  getAdminLockoutStatus,
  recordAdminFailedAttempt,
} from "@/lib/admin/lockout";
import {
  ADMIN_SESSION_COOKIE,
  ADMIN_SESSION_MAX_AGE_SECONDS,
  signAdminSessionToken,
} from "@/lib/admin/session";
import { getClientIp } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";
import {
  getPostLoginRedirect,
  getUserStoreStatus,
} from "@/lib/supabase/store-status";
import {
  type ForgotPasswordInput,
  forgotPasswordSchema,
  type LoginInput,
  loginSchema,
} from "@/lib/validations/auth";

export interface AuthActionResult {
  ok: boolean;
  error?: string;
  message?: string;
  redirectTo?: string;
}

function safeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) {
    return false;
  }
  return timingSafeEqual(bufA, bufB);
}

export async function signInWithPasswordAction(
  rawInput: LoginInput
): Promise<AuthActionResult> {
  const parsed = loginSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid login details.",
    };
  }

  const identifier = parsed.data.email.trim();
  const password = parsed.data.password;

  // 1. Check if this matches the server-only Platform Admin username
  const expectedAdminUser = process.env.ADMIN_USERNAME;
  const expectedAdminHash = process.env.ADMIN_PASSWORD_HASH;
  const adminSessionSecret = process.env.ADMIN_SESSION_SECRET;

  if (
    expectedAdminUser &&
    safeEqualStrings(identifier.toLowerCase(), expectedAdminUser.toLowerCase())
  ) {
    const headersList = await headers();
    const clientIp = getClientIp(headersList);
    const lockoutKey = `admin-login:${clientIp}`;

    const lockout = getAdminLockoutStatus(lockoutKey);
    if (lockout.locked) {
      await logAdminAuditEvent({
        actorEmail: identifier,
        action: "admin_login_locked",
        targetType: "admin_auth",
        metadata: {
          ip: clientIp,
          retryAfterSeconds: lockout.retryAfterSeconds,
        },
      });
      const minutes = Math.ceil(lockout.retryAfterSeconds / 60);
      return {
        ok: false,
        error: `Account locked due to too many failed attempts. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`,
      };
    }

    if (!expectedAdminHash || !adminSessionSecret) {
      return {
        ok: false,
        error: "Admin authentication is not configured on the server.",
      };
    }

    const passwordMatch = await bcrypt.compare(password, expectedAdminHash);
    if (!passwordMatch) {
      const updated = recordAdminFailedAttempt(lockoutKey);
      await logAdminAuditEvent({
        actorEmail: identifier,
        action: updated.locked ? "admin_login_locked" : "admin_login_failed",
        targetType: "admin_auth",
        metadata: {
          ip: clientIp,
          failedCount: updated.failedCount,
          locked: updated.locked,
        },
      });

      if (updated.locked) {
        return {
          ok: false,
          error:
            "Too many failed login attempts. Locked out for 15 minutes.",
        };
      }

      return { ok: false, error: "Invalid credentials." };
    }

    clearAdminFailedAttempts(lockoutKey);

    const token = await signAdminSessionToken(expectedAdminUser);
    const cookieStore = await cookies();
    cookieStore.set(ADMIN_SESSION_COOKIE, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/",
      maxAge: ADMIN_SESSION_MAX_AGE_SECONDS,
    });

    await logAdminAuditEvent({
      actorEmail: expectedAdminUser,
      action: "admin_login_success",
      targetType: "admin_auth",
      metadata: { ip: clientIp },
    });

    return { ok: true, redirectTo: "/admin" };
  }

  // 2. Otherwise authenticate as a Customer (CX) store user via Supabase Auth
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: identifier.toLowerCase(),
    password,
  });

  if (error || !data.user) {
    return {
      ok: false,
      error: error?.message ?? "Invalid email or password.",
    };
  }

  const status = await getUserStoreStatus(data.user.id);
  const redirectTo = getPostLoginRedirect(status);

  return { ok: true, redirectTo };
}

export async function sendPasswordResetAction(
  rawInput: ForgotPasswordInput
): Promise<AuthActionResult> {
  const parsed = forgotPasswordSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Enter a valid email address.",
    };
  }

  const headersList = await headers();
  const origin =
    headersList.get("origin") ||
    process.env.NEXT_PUBLIC_APP_URL ||
    "http://localhost:3000";

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(
    parsed.data.email,
    {
      redirectTo: `${origin}/auth/callback?next=/reset-password`,
    }
  );

  if (error) {
    return {
      ok: false,
      error: "Could not send reset email right now. Please try again.",
    };
  }

  return {
    ok: true,
    message:
      "If an account exists for that email, a password reset link has been sent.",
  };
}

export async function signOutAction(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
