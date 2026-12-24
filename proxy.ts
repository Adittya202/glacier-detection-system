import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { ADMIN_SESSION_COOKIE, verifyAdminSessionToken } from "@/lib/admin-auth";

const PROTECTED_PREFIXES = [
  "/dashboard",
  "/ai-intelligence",
  "/investigate",
  "/glof-modeling",
  "/glaciers",
  "/observations",
  "/alerts",
  "/time-series",
  "/pipeline",
  "/data-sources",
  "/briefings",
];

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (pathname === "/login") {
    return NextResponse.redirect(new URL("/", request.url));
  }

  const isProtected = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );

  if (!isProtected) {
    return NextResponse.next();
  }

  const token = request.cookies.get(ADMIN_SESSION_COOKIE)?.value;
  const session = await verifyAdminSessionToken(token);

  if (!session.valid) {
    const loginUrl = new URL("/", request.url);
    loginUrl.searchParams.set("next", `${pathname}${search}`);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/login",
    "/dashboard/:path*",
    "/ai-intelligence/:path*",
    "/investigate/:path*",
    "/glof-modeling/:path*",
    "/glaciers/:path*",
    "/observations/:path*",
    "/alerts/:path*",
    "/time-series/:path*",
    "/pipeline/:path*",
    "/data-sources/:path*",
    "/briefings/:path*",
  ],
};
