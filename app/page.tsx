import { cookies } from "next/headers";
import CleanMissionControl from "@/components/mission-control/CleanMissionControl";
import AdminLoginPage from "@/components/auth/AdminLoginPage";
import {
  ADMIN_SESSION_COOKIE,
  isAdminAuthConfigured,
  isJudgeAccessEnabled,
  sanitizeRedirectPath,
  verifyAdminSessionToken,
} from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

interface HomePageProps {
  searchParams: Promise<{ next?: string }>;
}

export default async function Home({ searchParams }: HomePageProps) {
  const [cookieStore, params] = await Promise.all([cookies(), searchParams]);
  const token = cookieStore.get(ADMIN_SESSION_COOKIE)?.value;
  const session = await verifyAdminSessionToken(token);

  if (session.valid) {
    return <CleanMissionControl />;
  }

  return (
    <AdminLoginPage
      nextPath={sanitizeRedirectPath(params?.next)}
      authConfigured={isAdminAuthConfigured()}
      judgeAccessEnabled={isJudgeAccessEnabled() && isAdminAuthConfigured()}
    />
  );
}
