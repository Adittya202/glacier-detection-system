import { NextRequest, NextResponse } from "next/server";
import {
  ADMIN_SESSION_COOKIE,
  createAdminSessionToken,
  getSessionCookieOptions,
  isAdminAuthConfigured,
  isHttpsRequest,
  sanitizeRedirectPath,
  verifyAdminCredentials,
} from "@/lib/admin-auth";

export async function POST(request: NextRequest) {
  if (!isAdminAuthConfigured()) {
    return NextResponse.json(
      {
        ok: false,
        code: "ADMIN_AUTH_NOT_CONFIGURED",
        error:
          "Server admin credentials are not configured. Set ADMIN_ID and ADMIN_PASSWORD in .env.local or Vercel Environment Variables.",
      },
      { status: 503 }
    );
  }

  let body: { adminId?: string; password?: string; next?: string };
  try {
    body = (await request.json()) as { adminId?: string; password?: string; next?: string };
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const adminId = typeof body.adminId === "string" ? body.adminId : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (!adminId.trim() || !password) {
    return NextResponse.json(
      { ok: false, error: "Both Admin ID and Password are required." },
      { status: 400 }
    );
  }

  const valid = await verifyAdminCredentials(adminId, password);
  if (!valid) {
    return NextResponse.json(
      { ok: false, error: "Invalid Admin ID or Password." },
      { status: 401 }
    );
  }

  const canonicalId = process.env.ADMIN_ID!.trim();
  const token = await createAdminSessionToken(canonicalId);
  if (!token) {
    return NextResponse.json(
      { ok: false, error: "Unable to create signed session cookie." },
      { status: 500 }
    );
  }

  const sanitizedNext = sanitizeRedirectPath(body.next);
  const redirectTo = sanitizedNext === "/" ? "/dashboard" : sanitizedNext;
  const res = NextResponse.json({
    ok: true,
    adminId: canonicalId,
    redirectTo,
  });
  const secure = isHttpsRequest(request.headers, request.nextUrl.protocol);
  res.cookies.set(ADMIN_SESSION_COOKIE, token, getSessionCookieOptions(undefined, secure));
  return res;
}
