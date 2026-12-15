import { NextRequest, NextResponse } from "next/server";
import {
  ADMIN_SESSION_COOKIE,
  JUDGE_SESSION_SUB,
  createAdminSessionToken,
  getSessionCookieOptions,
  isHttpsRequest,
  isJudgeAccessEnabled,
  sanitizeRedirectPath,
} from "@/lib/admin-auth";

/**
 * Password-free Judge / Guest access.
 * GET /api/auth/judge            → sets a signed guest session cookie and redirects to /dashboard
 * GET /api/auth/judge?next=/x    → same, then redirects to the requested workspace
 * Disable after the competition with JUDGE_ACCESS_ENABLED=false.
 */
export async function GET(request: NextRequest) {
  const loginUrl = new URL("/", request.url);

  if (!isJudgeAccessEnabled()) {
    loginUrl.searchParams.set("judge", "disabled");
    return NextResponse.redirect(loginUrl);
  }

  const token = await createAdminSessionToken(JUDGE_SESSION_SUB);
  if (!token) {
    // Signing key is derived from server env; without it no session can be issued.
    loginUrl.searchParams.set("judge", "unavailable");
    return NextResponse.redirect(loginUrl);
  }

  const next = sanitizeRedirectPath(request.nextUrl.searchParams.get("next"));
  const target = new URL(next === "/" ? "/dashboard" : next, request.url);
  const res = NextResponse.redirect(target);
  const secure = isHttpsRequest(request.headers, request.nextUrl.protocol);
  res.cookies.set(ADMIN_SESSION_COOKIE, token, getSessionCookieOptions(undefined, secure));
  return res;
}
