import { jwtVerify, SignJWT } from "jose";

export const ADMIN_SESSION_COOKIE = "pharmadesk_admin_session";
export const ADMIN_SESSION_MAX_AGE_SECONDS = 8 * 60 * 60; // 8 hours

export interface AdminSessionPayload {
  sub: string;
  role: "platform_admin";
}

function getSessionSecretKey(): Uint8Array | null {
  const secret = process.env.ADMIN_SESSION_SECRET;
  if (!secret || secret.length < 16) {
    return null;
  }
  return new TextEncoder().encode(secret);
}

export async function signAdminSessionToken(username: string): Promise<string> {
  const key = getSessionSecretKey();
  if (!key) {
    throw new Error(
      "ADMIN_SESSION_SECRET is missing or too short (minimum 16 characters)."
    );
  }

  return new SignJWT({ role: "platform_admin" })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(username)
    .setIssuedAt()
    .setExpirationTime(`${ADMIN_SESSION_MAX_AGE_SECONDS}s`)
    .sign(key);
}

export async function verifyAdminSessionToken(
  token: string | undefined
): Promise<AdminSessionPayload | null> {
  if (!token) return null;
  const key = getSessionSecretKey();
  if (!key) return null;

  try {
    const { payload } = await jwtVerify(token, key, {
      algorithms: ["HS256"],
    });
    if (
      typeof payload.sub === "string" &&
      payload.role === "platform_admin"
    ) {
      return {
        sub: payload.sub,
        role: "platform_admin",
      };
    }
    return null;
  } catch {
    return null;
  }
}
