import { NextRequest, NextResponse } from "next/server";
import {
  ADMIN_SESSION_COOKIE,
  isAdminAuthConfigured,
  verifyAdminSessionToken,
} from "@/lib/admin-auth";

export async function GET(request: NextRequest) {
  const configured = isAdminAuthConfigured();
  const raw = request.cookies.get(ADMIN_SESSION_COOKIE)?.value;
  const session = await verifyAdminSessionToken(raw);

  return NextResponse.json({
    authenticated: session.valid,
    configured,
    adminId: session.adminId,
  });
}
