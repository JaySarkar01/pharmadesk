import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";
import {
  ADMIN_SESSION_COOKIE,
  verifyAdminSessionToken,
} from "@/lib/admin/session";
import {
  getPostLoginRedirect,
  getUserStoreStatus,
} from "@/lib/supabase/store-status";

function redirectWithCookies(
  url: URL,
  sourceResponse: NextResponse
): NextResponse {
  const redirectResponse = NextResponse.redirect(url);
  sourceResponse.cookies.getAll().forEach((cookie) => {
    redirectResponse.cookies.set(cookie.name, cookie.value, cookie);
  });
  return redirectResponse;
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Admin routes: protected by signed admin JWT cookie, completely separate from Supabase sessions
  const adminToken = request.cookies.get(ADMIN_SESSION_COOKIE)?.value;
  const adminSession = await verifyAdminSessionToken(adminToken);

  if (pathname === "/admin/login") {
    return NextResponse.redirect(
      new URL(adminSession ? "/admin" : "/login", request.url)
    );
  }

  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    if (!adminSession) {
      return NextResponse.redirect(new URL("/login", request.url));
    }
    return NextResponse.next();
  }

  // Logged-in admin visiting "/" or "/login" goes directly to /admin
  if (adminSession && (pathname === "/" || pathname === "/login")) {
    return NextResponse.redirect(new URL("/admin", request.url));
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key) {
    return NextResponse.next();
  }

  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        );
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
      },
    },
  });

  // Always call getUser() to validate and refresh the auth session
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Logged-in users visiting "/" or "/login" are redirected to /dashboard
  if (user && (pathname === "/" || pathname === "/login")) {
    const status = await getUserStoreStatus(user.id);
    const destination =
      status === "active" ? "/dashboard" : getPostLoginRedirect(status);
    return redirectWithCookies(
      new URL(destination, request.url),
      supabaseResponse
    );
  }

  // Protect all /dashboard/* routes
  if (pathname === "/dashboard" || pathname.startsWith("/dashboard/")) {
    if (!user) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("next", pathname);
      return redirectWithCookies(loginUrl, supabaseResponse);
    }

    const status = await getUserStoreStatus(user.id);
    if (status !== "active") {
      return redirectWithCookies(
        new URL(getPostLoginRedirect(status), request.url),
        supabaseResponse
      );
    }
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    /*
     * Match all request paths except static files, images, and favicon.
     */
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
