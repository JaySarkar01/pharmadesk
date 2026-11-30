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
import {
  type AdminLoginInput,
  adminLoginSchema,
} from "@/lib/validations/admin-auth";

// Valid bcrypt hash used to keep timing constant when username does not match
const DUMMY_BCRYPT_HASH =
  "$2b$12$C6UzMDM.H6dfI/f/IKxGhu56g8N6Z3zM4q4xW8X2v3p4q5r6s7t8u";

function safeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) {
    return false;
  }
  return timingSafeEqual(bufA, bufB);
}

export interface AdminLoginResult {
  ok: boolean;
  error?: string;
}

export async function adminLoginAction(
  rawInput: AdminLoginInput
): Promise<AdminLoginResult> {
  const parsed = adminLoginSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Enter username and password.",
    };
  }

  const headersList = await headers();
  const clientIp = getClientIp(headersList);
  const lockoutKey = `admin-login:${clientIp}`;

  const lockout = getAdminLockoutStatus(lockoutKey);
  if (lockout.locked) {
    await logAdminAuditEvent({
      actorEmail: parsed.data.username,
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

  const expectedUsername = process.env.ADMIN_USERNAME;
  const expectedPasswordHash = process.env.ADMIN_PASSWORD_HASH;
  const sessionSecret = process.env.ADMIN_SESSION_SECRET;

  if (!expectedUsername || !expectedPasswordHash || !sessionSecret) {
    console.error(
      "Admin auth env vars (ADMIN_USERNAME, ADMIN_PASSWORD_HASH, ADMIN_SESSION_SECRET) are not configured."
    );
    return {
      ok: false,
      error: "Admin authentication is not configured on the server.",
    };
  }

  const usernameMatch = safeEqualStrings(
    parsed.data.username,
    expectedUsername
  );
  const passwordMatch = await bcrypt.compare(
    parsed.data.password,
    usernameMatch ? expectedPasswordHash : DUMMY_BCRYPT_HASH
  );

  if (!usernameMatch || !passwordMatch) {
    const updated = recordAdminFailedAttempt(lockoutKey);
    await logAdminAuditEvent({
      actorEmail: parsed.data.username,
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

    return {
      ok: false,
      error: "Invalid admin credentials.",
    };
  }

  clearAdminFailedAttempts(lockoutKey);

  const token = await signAdminSessionToken(expectedUsername);
  const cookieStore = await cookies();
  cookieStore.set(ADMIN_SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: ADMIN_SESSION_MAX_AGE_SECONDS,
  });

  await logAdminAuditEvent({
    actorEmail: expectedUsername,
    action: "admin_login_success",
    targetType: "admin_auth",
    metadata: { ip: clientIp },
  });

  return { ok: true };
}

export async function adminSignOutAction(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(ADMIN_SESSION_COOKIE);
  redirect("/login");
}
