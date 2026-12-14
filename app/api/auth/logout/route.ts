import { NextRequest, NextResponse } from "next/server";
import { ADMIN_SESSION_COOKIE, getSessionCookieOptions, isHttpsRequest } from "@/lib/admin-auth";

export async function POST(request: NextRequest) {
  const res = NextResponse.json({ ok: true });
  const secure = isHttpsRequest(request.headers, request.nextUrl.protocol);
  res.cookies.set(ADMIN_SESSION_COOKIE, "", getSessionCookieOptions(0, secure));
  return res;
}
