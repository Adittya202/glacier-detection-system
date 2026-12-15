// Server-side Admin Authentication & Web-Crypto HMAC-SHA256 Stateless Session Helpers
// Works cleanly across Next.js 16 Proxy (proxy.ts), Server Components, and Route Handlers.
// Credentials MUST be supplied via environment variables (ADMIN_ID, ADMIN_PASSWORD). Never hardcoded.

export const ADMIN_SESSION_COOKIE = "gmews_admin_session";
const SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 hours

interface SessionPayload {
  sub: string;
  iat: number;
  exp: number;
}

/** Session subject used for the password-free Judge / Guest access path. */
export const JUDGE_SESSION_SUB = "judge-guest";

/**
 * Judge access lets competition judges open the read-only workspaces without an ID or password.
 * Enabled by default; set JUDGE_ACCESS_ENABLED=false (env var) to switch it off after the event.
 */
export function isJudgeAccessEnabled(): boolean {
  return (process.env.JUDGE_ACCESS_ENABLED ?? "true").trim().toLowerCase() !== "false";
}

export function isAdminAuthConfigured(): boolean {
  const id = process.env.ADMIN_ID?.trim() ?? "";
  const pw = process.env.ADMIN_PASSWORD ?? "";
  return id.length > 0 && pw.length > 0;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(str: string): Uint8Array {
  const pad = str.length % 4 === 0 ? "" : "=".repeat(4 - (str.length % 4));
  const b64 = str.replace(/-/g, "+").replace(/_/g, "/") + pad;
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function getCryptoSubtle(): SubtleCrypto {
  return globalThis.crypto.subtle;
}

/** Constant-time equality using SHA-256 digests so lengths and characters never leak timing. */
export async function constantTimeEqual(a: string, b: string): Promise<boolean> {
  const subtle = getCryptoSubtle();
  const enc = new TextEncoder();
  const [ha, hb] = await Promise.all([
    subtle.digest("SHA-256", enc.encode(a)),
    subtle.digest("SHA-256", enc.encode(b)),
  ]);
  const ba = new Uint8Array(ha);
  const bb = new Uint8Array(hb);
  let diff = 0;
  for (let i = 0; i < ba.length; i += 1) {
    diff |= ba[i] ^ bb[i];
  }
  return diff === 0;
}

async function getHmacKey(): Promise<CryptoKey | null> {
  if (!isAdminAuthConfigured()) return null;
  const subtle = getCryptoSubtle();
  const enc = new TextEncoder();
  const rawSecret =
    process.env.SESSION_SECRET?.trim() ||
    `${process.env.ADMIN_ID!.trim()}:${process.env.ADMIN_PASSWORD!}:gmews-admin-session-v1`;
  const keyMaterial = await subtle.digest("SHA-256", enc.encode(rawSecret));
  return subtle.importKey(
    "raw",
    keyMaterial,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

export async function verifyAdminCredentials(adminIdInput: string, passwordInput: string): Promise<boolean> {
  if (!isAdminAuthConfigured()) return false;
  const expectedId = process.env.ADMIN_ID!.trim();
  const expectedPw = process.env.ADMIN_PASSWORD!;
  const [idMatch, pwMatch] = await Promise.all([
    constantTimeEqual(adminIdInput.trim(), expectedId),
    constantTimeEqual(passwordInput, expectedPw),
  ]);
  return idMatch && pwMatch;
}

export async function createAdminSessionToken(adminId: string): Promise<string | null> {
  const key = await getHmacKey();
  if (!key) return null;

  const now = Math.floor(Date.now() / 1000);
  const payload: SessionPayload = {
    sub: adminId,
    iat: now,
    exp: now + SESSION_TTL_SECONDS,
  };
  const payloadB64 = toBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const sigBuf = await getCryptoSubtle().sign(
    "HMAC",
    key,
    new TextEncoder().encode(payloadB64)
  );
  const sigB64 = toBase64Url(new Uint8Array(sigBuf));
  return `${payloadB64}.${sigB64}`;
}

export async function verifyAdminSessionToken(
  token: string | undefined | null
): Promise<{ valid: boolean; adminId: string | null }> {
  if (!token || !isAdminAuthConfigured()) {
    return { valid: false, adminId: null };
  }

  const dotIdx = token.indexOf(".");
  if (dotIdx <= 0 || dotIdx === token.length - 1) {
    return { valid: false, adminId: null };
  }

  const payloadB64 = token.slice(0, dotIdx);
  const sigB64 = token.slice(dotIdx + 1);

  try {
    const key = await getHmacKey();
    if (!key) return { valid: false, adminId: null };

    const sigBytes = fromBase64Url(sigB64);
    const sigBuffer = new ArrayBuffer(sigBytes.byteLength);
    new Uint8Array(sigBuffer).set(sigBytes);

    const ok = await getCryptoSubtle().verify(
      "HMAC",
      key,
      sigBuffer,
      new TextEncoder().encode(payloadB64)
    );
    if (!ok) return { valid: false, adminId: null };

    const payloadJson = new TextDecoder().decode(fromBase64Url(payloadB64));
    const parsed = JSON.parse(payloadJson) as SessionPayload;
    const now = Math.floor(Date.now() / 1000);
    if (!parsed.sub || typeof parsed.exp !== "number" || parsed.exp <= now) {
      return { valid: false, adminId: null };
    }

    if (parsed.sub === JUDGE_SESSION_SUB) {
      return isJudgeAccessEnabled()
        ? { valid: true, adminId: JUDGE_SESSION_SUB }
        : { valid: false, adminId: null };
    }

    const expectedId = process.env.ADMIN_ID!.trim();
    const idOk = await constantTimeEqual(parsed.sub, expectedId);
    if (!idOk) return { valid: false, adminId: null };

    return { valid: true, adminId: parsed.sub };
  } catch {
    return { valid: false, adminId: null };
  }
}

export function sanitizeRedirectPath(raw: string | undefined | null): string {
  if (!raw || typeof raw !== "string") return "/";
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/api")) {
    return "/";
  }
  return trimmed;
}

export function isHttpsRequest(headers: Headers, protocol?: string): boolean {
  const fwdProto = headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
  if (fwdProto) return fwdProto === "https";
  if (protocol) return protocol.toLowerCase() === "https:";
  return process.env.NODE_ENV === "production";
}

export function getSessionCookieOptions(maxAgeSeconds = SESSION_TTL_SECONDS, secure = true) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure,
    path: "/",
    maxAge: maxAgeSeconds,
  };
}
