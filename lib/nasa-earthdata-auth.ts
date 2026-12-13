// Server-Side Only NASA Earthdata Authentication & Protected File Validation Module
// SECURITY INVARIANTS:
// 1. Reads process.env.NASA_EARTHDATA_TOKEN strictly on the server.
// 2. Never logs, serializes, or exposes the token in API responses or errors.
// 3. Sends Authorization: Bearer ONLY to allowlisted NASA Earthdata hosts —
//    strips Authorization automatically on redirects to presigned AWS S3 / CloudFront URLs.

const TRUSTED_NASA_INITIAL_HOSTS = new Set([
  "cmr.earthdata.nasa.gov",
  "harmony.earthdata.nasa.gov",
  "urs.earthdata.nasa.gov",
  "data.lpdaac.earthdatacloud.nasa.gov",
  "data.nsidc.earthdatacloud.nasa.gov",
  "data.ornldaac.earthdatacloud.nasa.gov",
  "data.gesdisc.earthdatacloud.nasa.gov",
  "data.asf.earthdatacloud.nasa.gov",
  "n5eil01u.ecs.nsidc.org",
  "e4ftl01.cr.usgs.gov",
]);

function assertServerOnly() {
  if (typeof window !== "undefined") {
    throw new Error("nasa-earthdata-auth must only be executed on the server.");
  }
}

export function getEarthdataToken(): string | null {
  assertServerOnly();
  const raw = process.env.NASA_EARTHDATA_TOKEN;
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed === "your_token_here") return null;
  return trimmed;
}

/** Safe boolean status check suitable for API responses and UI status badges. */
export function isEarthdataAuthConfigured(): boolean {
  return getEarthdataToken() !== null;
}

/** Returns Authorization + Client-Id headers for trusted NASA endpoints only. */
export function getEarthdataAuthHeaders(clientId = "GMEWS-Team-Poco"): Record<string, string> {
  assertServerOnly();
  const headers: Record<string, string> = {
    "Client-Id": clientId,
  };
  const token = getEarthdataToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

/** Strips any potential bearer tokens or signed AWS query parameters from messages/URLs. */
export function sanitizeSensitiveString(input: string): string {
  return input
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, "Bearer [REDACTED]")
    .replace(/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g, "[JWT_REDACTED]")
    .replace(/(X-Amz-Signature|X-Amz-Security-Token|X-Amz-Credential)=[^&\s]+/gi, "$1=[REDACTED]");
}

/** Strips query string (e.g. AWS presigned tokens) while preserving safe host + path. */
export function toSafeUrlDisplay(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    return `${parsed.origin}${parsed.pathname}`;
  } catch {
    return "[invalid-url]";
  }
}

/** Checks if a URL is a trusted initial NASA Earthdata host (SSRF protection). */
export function isTrustedNasaDataUrl(rawUrl: string): { valid: boolean; url?: URL; reason?: string } {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:") {
      return { valid: false, reason: "Only HTTPS NASA Earthdata URLs are permitted." };
    }
    const host = parsed.hostname.toLowerCase();
    if (
      TRUSTED_NASA_INITIAL_HOSTS.has(host) ||
      host.endsWith(".earthdata.nasa.gov") ||
      host.endsWith(".earthdatacloud.nasa.gov")
    ) {
      return { valid: true, url: parsed };
    }
    return { valid: false, reason: `Host "${host}" is not on the NASA Earthdata allowlist.` };
  } catch {
    return { valid: false, reason: "Malformed URL." };
  }
}

function isTokenBearingHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return (
    TRUSTED_NASA_INITIAL_HOSTS.has(host) ||
    host.endsWith(".earthdata.nasa.gov") ||
    host.endsWith(".earthdatacloud.nasa.gov") ||
    host.endsWith(".nsidc.org")
  );
}

function isAllowedRedirectTarget(parsed: URL): boolean {
  if (parsed.protocol !== "https:") return false;
  const host = parsed.hostname.toLowerCase();
  return (
    isTokenBearingHost(host) ||
    host.endsWith(".cloudfront.net") ||
    host.endsWith(".amazonaws.com") ||
    host.endsWith(".nasa.gov")
  );
}

export type ScientificFormat =
  | "GeoTIFF"
  | "BigTIFF"
  | "HDF5"
  | "HDF4"
  | "HTML_LOGIN_PAGE"
  | "UNKNOWN";

export interface BinarySignatureCheck {
  detectedFormat: ScientificFormat;
  signatureValid: boolean;
  magicHex: string;
  detail: string;
}

/** Validates real scientific binary magic bytes so HTML OAuth login pages can never masquerade as data files. */
export function validateScientificFileSignature(
  bytes: Uint8Array,
  expected: "geotiff" | "hdf5" | "hdf4" | "auto" = "auto"
): BinarySignatureCheck {
  const head = bytes.slice(0, 16);
  const magicHex = Array.from(head.slice(0, 8))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

  // Check for HTML login/error response first
  const asciiStart = new TextDecoder("ascii", { fatal: false })
    .decode(bytes.slice(0, 128))
    .trimStart()
    .toLowerCase();
  if (
    asciiStart.startsWith("<!doctype html") ||
    asciiStart.startsWith("<html") ||
    asciiStart.includes("earthdata login")
  ) {
    return {
      detectedFormat: "HTML_LOGIN_PAGE",
      signatureValid: false,
      magicHex,
      detail: "Received HTML document (Earthdata Login/error page) instead of binary science data.",
    };
  }

  // HDF5 magic: 89 48 44 46 0d 0a 1a 0a
  const isHdf5 =
    head.length >= 8 &&
    head[0] === 0x89 &&
    head[1] === 0x48 &&
    head[2] === 0x44 &&
    head[3] === 0x46 &&
    head[4] === 0x0d &&
    head[5] === 0x0a &&
    head[6] === 0x1a &&
    head[7] === 0x0a;

  // Classic TIFF / GeoTIFF: II*\0 (49 49 2a 00) or MM\0* (4d 4d 00 2a)
  const isGeoTiff =
    head.length >= 4 &&
    ((head[0] === 0x49 && head[1] === 0x49 && head[2] === 0x2a && head[3] === 0x00) ||
      (head[0] === 0x4d && head[1] === 0x4d && head[2] === 0x00 && head[3] === 0x2a));

  // BigTIFF: II+\0 (49 49 2b 00) or MM\0+ (4d 4d 00 2b)
  const isBigTiff =
    head.length >= 4 &&
    ((head[0] === 0x49 && head[1] === 0x49 && head[2] === 0x2b && head[3] === 0x00) ||
      (head[0] === 0x4d && head[1] === 0x4d && head[2] === 0x00 && head[3] === 0x2b));

  // HDF4 magic: 0e 03 13 01
  const isHdf4 =
    head.length >= 4 &&
    head[0] === 0x0e &&
    head[1] === 0x03 &&
    head[2] === 0x13 &&
    head[3] === 0x01;

  if (isHdf5) {
    const matches = expected === "auto" || expected === "hdf5";
    return {
      detectedFormat: "HDF5",
      signatureValid: matches,
      magicHex,
      detail: matches
        ? "Verified authentic HDF5 superblock header (\\x89HDF\\r\\n\\x1a\\n)."
        : `Detected HDF5 header, expected ${expected}.`,
    };
  }

  if (isGeoTiff || isBigTiff) {
    const fmt: ScientificFormat = isBigTiff ? "BigTIFF" : "GeoTIFF";
    const matches = expected === "auto" || expected === "geotiff";
    return {
      detectedFormat: fmt,
      signatureValid: matches,
      magicHex,
      detail: matches
        ? `Verified authentic ${fmt} binary header (${magicHex.slice(0, 8)}).`
        : `Detected ${fmt} header, expected ${expected}.`,
    };
  }

  if (isHdf4) {
    const matches = expected === "auto" || expected === "hdf4";
    return {
      detectedFormat: "HDF4",
      signatureValid: matches,
      magicHex,
      detail: matches
        ? "Verified authentic HDF4 binary header (0e031301)."
        : `Detected HDF4 header, expected ${expected}.`,
    };
  }

  return {
    detectedFormat: "UNKNOWN",
    signatureValid: false,
    magicHex,
    detail: `Unrecognized binary header (${magicHex || "empty"}).`,
  };
}

export interface ProtectedProbeResult {
  ok: boolean;
  code:
    | "VERIFIED_BINARY"
    | "AUTH_NOT_CONFIGURED"
    | "AUTH_REJECTED"
    | "INVALID_URL"
    | "INVALID_SIGNATURE"
    | "UPSTREAM_ERROR"
    | "TIMEOUT";
  httpStatus: number;
  redirectHops: number;
  sourceUrl: string;
  finalHost: string | null;
  contentType: string | null;
  totalFileBytes: number | null;
  bytesRead: number;
  signature: BinarySignatureCheck | null;
  error?: string;
  verifiedAt: string;
}

function parseTotalBytesFromHeaders(headers: Headers, bytesRead: number): number | null {
  const contentRange = headers.get("content-range");
  if (contentRange) {
    // e.g. "bytes 0-65535/159384210"
    const match = contentRange.match(/\/(\d+)$/);
    if (match) {
      const total = Number(match[1]);
      if (Number.isFinite(total)) return total;
    }
  }
  const contentLength = headers.get("content-length");
  if (contentLength) {
    const len = Number(contentLength);
    if (Number.isFinite(len)) return len;
  }
  return bytesRead > 0 ? bytesRead : null;
}

/**
 * Performs an authenticated, redirect-safe partial byte fetch (default first 64 KB)
 * against a protected NASA Earthdata Cloud scientific file and validates its binary header.
 */
export async function probeProtectedNasaFile(
  rawUrl: string,
  expectedFormat: "geotiff" | "hdf5" | "hdf4" | "auto" = "auto",
  maxBytes = 65536
): Promise<ProtectedProbeResult> {
  assertServerOnly();
  const verifiedAt = new Date().toISOString();

  const urlCheck = isTrustedNasaDataUrl(rawUrl);
  if (!urlCheck.valid || !urlCheck.url) {
    return {
      ok: false,
      code: "INVALID_URL",
      httpStatus: 400,
      redirectHops: 0,
      sourceUrl: toSafeUrlDisplay(rawUrl),
      finalHost: null,
      contentType: null,
      totalFileBytes: null,
      bytesRead: 0,
      signature: null,
      error: urlCheck.reason || "Invalid URL",
      verifiedAt,
    };
  }

  const token = getEarthdataToken();
  if (!token) {
    return {
      ok: false,
      code: "AUTH_NOT_CONFIGURED",
      httpStatus: 401,
      redirectHops: 0,
      sourceUrl: toSafeUrlDisplay(rawUrl),
      finalHost: urlCheck.url.hostname,
      contentType: null,
      totalFileBytes: null,
      bytesRead: 0,
      signature: null,
      error:
        "NASA_EARTHDATA_TOKEN is not configured on the server. Add your Earthdata Bearer token to .env.local or Vercel Environment Variables.",
      verifiedAt,
    };
  }

  let currentUrl = urlCheck.url;
  let hops = 0;
  const maxHops = 8;
  const cookieJar = new Map<string, string>();

  try {
    while (hops <= maxHops) {
      const headers: Record<string, string> = {
        "Client-Id": "GMEWS-Team-Poco",
        Range: `bytes=0-${Math.max(511, maxBytes - 1)}`,
      };

      // Strictly attach Bearer token & cookies ONLY to trusted NASA Earthdata hosts
      if (isTokenBearingHost(currentUrl.hostname)) {
        headers.Authorization = `Bearer ${token}`;
        if (cookieJar.size > 0) {
          headers.Cookie = Array.from(cookieJar.entries())
            .map(([k, v]) => `${k}=${v}`)
            .join("; ");
        }
      }

      const res = await fetch(currentUrl.toString(), {
        method: "GET",
        headers,
        redirect: "manual",
        signal: AbortSignal.timeout(15000),
        cache: "no-store",
      });

      // Capture NASA session cookies across URS OAuth hops if issued by a NASA host
      if (isTokenBearingHost(currentUrl.hostname)) {
        const setCookieHeader =
          typeof res.headers.getSetCookie === "function"
            ? res.headers.getSetCookie()
            : res.headers.get("set-cookie")
            ? [res.headers.get("set-cookie") as string]
            : [];
        for (const sc of setCookieHeader) {
          const pair = sc.split(";")[0];
          const eqIdx = pair.indexOf("=");
          if (eqIdx > 0) {
            cookieJar.set(pair.slice(0, eqIdx).trim(), pair.slice(eqIdx + 1).trim());
          }
        }
      }

      // Handle redirects manually so Authorization is NEVER leaked to S3/CloudFront
      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get("location");
        if (!location) {
          return {
            ok: false,
            code: "UPSTREAM_ERROR",
            httpStatus: res.status,
            redirectHops: hops,
            sourceUrl: toSafeUrlDisplay(rawUrl),
            finalHost: currentUrl.hostname,
            contentType: res.headers.get("content-type"),
            totalFileBytes: null,
            bytesRead: 0,
            signature: null,
            error: `NASA endpoint returned redirect HTTP ${res.status} without Location header.`,
            verifiedAt,
          };
        }

        const nextUrl = new URL(location, currentUrl);
        if (!isAllowedRedirectTarget(nextUrl)) {
          return {
            ok: false,
            code: "INVALID_URL",
            httpStatus: 403,
            redirectHops: hops,
            sourceUrl: toSafeUrlDisplay(rawUrl),
            finalHost: nextUrl.hostname,
            contentType: null,
            totalFileBytes: null,
            bytesRead: 0,
            signature: null,
            error: `Blocked redirect to untrusted host "${nextUrl.hostname}".`,
            verifiedAt,
          };
        }

        currentUrl = nextUrl;
        hops += 1;
        continue;
      }

      if (res.status === 401 || res.status === 403) {
        return {
          ok: false,
          code: "AUTH_REJECTED",
          httpStatus: res.status,
          redirectHops: hops,
          sourceUrl: toSafeUrlDisplay(rawUrl),
          finalHost: currentUrl.hostname,
          contentType: res.headers.get("content-type"),
          totalFileBytes: null,
          bytesRead: 0,
          signature: null,
          error: `NASA Earthdata rejected the configured token (HTTP ${res.status}). Confirm the token is active, unexpired, and EULAs are accepted in your Earthdata profile.`,
          verifiedAt,
        };
      }

      if (res.status !== 200 && res.status !== 206) {
        return {
          ok: false,
          code: "UPSTREAM_ERROR",
          httpStatus: res.status,
          redirectHops: hops,
          sourceUrl: toSafeUrlDisplay(rawUrl),
          finalHost: currentUrl.hostname,
          contentType: res.headers.get("content-type"),
          totalFileBytes: null,
          bytesRead: 0,
          signature: null,
          error: `NASA protected file endpoint returned HTTP ${res.status}.`,
          verifiedAt,
        };
      }

      // Read up to maxBytes safely without loading a 150 MB file into memory
      const reader = res.body?.getReader();
      const chunks: Uint8Array[] = [];
      let received = 0;

      if (reader) {
        while (received < maxBytes) {
          const { done, value } = await reader.read();
          if (done || !value) break;
          const remaining = maxBytes - received;
          chunks.push(value.length > remaining ? value.slice(0, remaining) : value);
          received += Math.min(value.length, remaining);
        }
        try {
          await reader.cancel();
        } catch {
          // ignore stream cancel errors
        }
      }

      const merged = new Uint8Array(received);
      let offset = 0;
      for (const chunk of chunks) {
        merged.set(chunk, offset);
        offset += chunk.length;
      }

      const signature = validateScientificFileSignature(merged, expectedFormat);
      const totalFileBytes = parseTotalBytesFromHeaders(res.headers, received);

      if (!signature.signatureValid) {
        return {
          ok: false,
          code:
            signature.detectedFormat === "HTML_LOGIN_PAGE"
              ? "AUTH_REJECTED"
              : "INVALID_SIGNATURE",
          httpStatus: res.status,
          redirectHops: hops,
          sourceUrl: toSafeUrlDisplay(rawUrl),
          finalHost: currentUrl.hostname,
          contentType: res.headers.get("content-type"),
          totalFileBytes,
          bytesRead: received,
          signature,
          error: signature.detail,
          verifiedAt,
        };
      }

      return {
        ok: true,
        code: "VERIFIED_BINARY",
        httpStatus: res.status,
        redirectHops: hops,
        sourceUrl: toSafeUrlDisplay(rawUrl),
        finalHost: currentUrl.hostname,
        contentType: res.headers.get("content-type"),
        totalFileBytes,
        bytesRead: received,
        signature,
        verifiedAt,
      };
    }

    return {
      ok: false,
      code: "UPSTREAM_ERROR",
      httpStatus: 502,
      redirectHops: hops,
      sourceUrl: toSafeUrlDisplay(rawUrl),
      finalHost: currentUrl.hostname,
      contentType: null,
      totalFileBytes: null,
      bytesRead: 0,
      signature: null,
      error: "Exceeded maximum redirect hops (8) while authenticating with NASA Earthdata.",
      verifiedAt,
    };
  } catch (err) {
    const isTimeout =
      err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
    return {
      ok: false,
      code: isTimeout ? "TIMEOUT" : "UPSTREAM_ERROR",
      httpStatus: isTimeout ? 504 : 502,
      redirectHops: hops,
      sourceUrl: toSafeUrlDisplay(rawUrl),
      finalHost: currentUrl.hostname,
      contentType: null,
      totalFileBytes: null,
      bytesRead: 0,
      signature: null,
      error: sanitizeSensitiveString(
        err instanceof Error ? err.message : "Failed to reach NASA Earthdata protected host."
      ),
      verifiedAt,
    };
  }
}
