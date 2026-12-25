import { NextRequest, NextResponse } from "next/server";
import {
  ADMIN_SESSION_COOKIE,
  isAdminAuthConfigured,
  verifyAdminSessionToken,
} from "@/lib/admin-auth";
import {
  checkAndRecordRateLimit,
  classifyAiExecutionError,
  getAiBriefingStatus,
  resolveServerAiModelConfig,
  runSiachenAiBriefing,
} from "@/lib/ai-briefing-server";
import {
  VALID_SURVEILLANCE_SCOPES,
  type SurveillanceScopeId,
} from "@/lib/surveillance-risk";
import type { BriefingStreamEvent, WorkflowStageId } from "@/lib/ai-briefing-types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const VALID_CMR_DATASETS = new Set(["atl06", "hlsl30", "atl08", "mod10a1"]);
const VALID_SCOPES_SET = new Set<string>(VALID_SURVEILLANCE_SCOPES);
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_RANGE_MS = 5 * 366 * 24 * 60 * 60 * 1000;

function getClientIp(request: NextRequest): string {
  const fwd = request.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  const realIp = request.headers.get("x-real-ip");
  if (realIp) return realIp.trim();
  return "local";
}

function isValidIsoDate(date: string): boolean {
  if (!ISO_DATE_RE.test(date)) return false;
  const parsed = new Date(`${date}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
}

async function authorizeRequest(request: NextRequest): Promise<{
  ok: boolean;
  subject: string;
  authRequired: boolean;
  errorResponse?: NextResponse;
}> {
  const configured = isAdminAuthConfigured();
  const isProd = process.env.NODE_ENV === "production";

  if (!configured && !isProd) {
    return { ok: true, subject: "local-dev", authRequired: false };
  }

  if (!configured && isProd) {
    return {
      ok: false,
      subject: "unconfigured",
      authRequired: true,
      errorResponse: NextResponse.json(
        {
          ok: false,
          code: "AUTH_NOT_CONFIGURED",
          error: "Server authentication is not configured.",
        },
        { status: 503 }
      ),
    };
  }

  const token = request.cookies.get(ADMIN_SESSION_COOKIE)?.value;
  const session = await verifyAdminSessionToken(token);

  if (!session.valid || !session.adminId) {
    return {
      ok: false,
      subject: "anonymous",
      authRequired: true,
      errorResponse: NextResponse.json(
        {
          ok: false,
          code: "UNAUTHORIZED",
          error: "Authentication required. Please sign in as Admin or Judge before running the AI workflow.",
        },
        { status: 401 }
      ),
    };
  }

  return { ok: true, subject: session.adminId, authRequired: true };
}

/** GET /api/ai/briefing — Safe metadata, Surveillance Hub risk snapshot & availability check (never exposes keys). */
export async function GET(request: NextRequest) {
  const auth = await authorizeRequest(request);
  if (!auth.ok && auth.errorResponse) {
    return auth.errorResponse;
  }

  const rawScope = request.nextUrl.searchParams.get("scopeId")?.trim() || "siachen_basin";
  const scopeId: SurveillanceScopeId = VALID_SCOPES_SET.has(rawScope)
    ? (rawScope as SurveillanceScopeId)
    : "siachen_basin";

  const status = await getAiBriefingStatus(auth.authRequired, scopeId);
  return NextResponse.json(status, {
    headers: { "Cache-Control": "no-store" },
  });
}

/** POST /api/ai/briefing — Executes the Mastra Telemetry Auditor -> Cryosphere Risk Analyst workflow. */
export async function POST(request: NextRequest) {
  const auth = await authorizeRequest(request);
  if (!auth.ok && auth.errorResponse) {
    return auth.errorResponse;
  }

  let body: {
    glacierId?: unknown;
    scopeId?: unknown;
    startDate?: unknown;
    endDate?: unknown;
    recordYear?: unknown;
    cmrDataset?: unknown;
    mode?: unknown;
    stream?: unknown;
  };

  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json(
      { ok: false, code: "INVALID_JSON", error: "Request body must be valid JSON." },
      { status: 400 }
    );
  }

  const glacierId =
    typeof body.glacierId === "string" && body.glacierId.trim()
      ? body.glacierId.trim().toLowerCase()
      : "siachen";
  if (glacierId !== "siachen") {
    return NextResponse.json(
      {
        ok: false,
        code: "UNSUPPORTED_GLACIER",
        retryable: false,
        error: `AI risk assessment currently supports Siachen Glacier only. '${glacierId}' does not yet have an audited NASA-derived GeoTIFF/HDF5 dataset.`,
      },
      { status: 400 }
    );
  }

  const rawScope =
    typeof body.scopeId === "string" && body.scopeId.trim()
      ? body.scopeId.trim()
      : "siachen_basin";
  if (!VALID_SCOPES_SET.has(rawScope)) {
    return NextResponse.json(
      {
        ok: false,
        code: "INVALID_SCOPE",
        error: `scopeId must be one of: ${VALID_SURVEILLANCE_SCOPES.join(", ")}.`,
      },
      { status: 400 }
    );
  }
  const scopeId = rawScope as SurveillanceScopeId;

  const today = new Date().toISOString().slice(0, 10);
  const startDate =
    typeof body.startDate === "string" && body.startDate.trim()
      ? body.startDate.trim()
      : `${today.slice(0, 4)}-01-01`;
  const endDate =
    typeof body.endDate === "string" && body.endDate.trim()
      ? body.endDate.trim()
      : today;

  if (!isValidIsoDate(startDate) || !isValidIsoDate(endDate)) {
    return NextResponse.json(
      {
        ok: false,
        code: "INVALID_DATE",
        error: "startDate and endDate must be valid YYYY-MM-DD calendar dates.",
      },
      { status: 400 }
    );
  }

  const startTs = Date.parse(`${startDate}T00:00:00.000Z`);
  const endTs = Date.parse(`${endDate}T00:00:00.000Z`);
  if (startTs > endTs) {
    return NextResponse.json(
      {
        ok: false,
        code: "INVALID_DATE_RANGE",
        error: "startDate must be on or before endDate.",
      },
      { status: 400 }
    );
  }
  if (endTs - startTs > MAX_RANGE_MS) {
    return NextResponse.json(
      {
        ok: false,
        code: "DATE_RANGE_TOO_LARGE",
        error: "NASA CMR cross-check window cannot exceed 5 years.",
      },
      { status: 400 }
    );
  }

  let recordYear: number | undefined;
  if (
    body.recordYear !== undefined &&
    body.recordYear !== null &&
    body.recordYear !== "" &&
    body.recordYear !== "all"
  ) {
    const parsedYear = Number(body.recordYear);
    if (!Number.isInteger(parsedYear) || parsedYear < 2000 || parsedYear > 2100) {
      return NextResponse.json(
        {
          ok: false,
          code: "INVALID_YEAR",
          error: "recordYear must be an integer year between 2000 and 2100, or omitted for all records.",
        },
        { status: 400 }
      );
    }
    recordYear = parsedYear;
  }

  const cmrDatasetRaw =
    typeof body.cmrDataset === "string" ? body.cmrDataset.trim().toLowerCase() : "atl06";
  if (!VALID_CMR_DATASETS.has(cmrDatasetRaw)) {
    return NextResponse.json(
      {
        ok: false,
        code: "INVALID_DATASET",
        error: "cmrDataset must be one of: atl06, hlsl30, atl08, mod10a1.",
      },
      { status: 400 }
    );
  }
  const cmrDataset = cmrDatasetRaw as "atl06" | "hlsl30" | "atl08" | "mod10a1";

  const liveCheck = resolveServerAiModelConfig("live");
  const requestedMode: "live" | "dry-run" =
    body.mode === "dry-run"
      ? "dry-run"
      : body.mode === "live"
      ? "live"
      : liveCheck.liveAiConfigured
      ? "live"
      : "dry-run";

  // Never silently substitute mock AI when live AI was explicitly requested without a server key
  if (requestedMode === "live" && !liveCheck.liveAiConfigured) {
    return NextResponse.json(
      {
        ok: false,
        code: "LIVE_MODEL_NOT_CONFIGURED",
        retryable: false,
        error:
          "Live AI mode requires GOOGLE_API_KEY (or GEMINI_API_KEY) in server environment variables. No mock briefing was substituted.",
      },
      { status: 503 }
    );
  }

  const clientKey = `${auth.subject}:${getClientIp(request)}`;
  const rateCheck = checkAndRecordRateLimit(clientKey, requestedMode);
  if (!rateCheck.allowed) {
    return NextResponse.json(
      {
        ok: false,
        code: "RATE_LIMITED",
        retryable: true,
        retryAfterSec: rateCheck.retryAfterSec,
        error: rateCheck.reason,
      },
      {
        status: 429,
        headers: rateCheck.retryAfterSec
          ? { "Retry-After": String(rateCheck.retryAfterSec) }
          : undefined,
      }
    );
  }

  const wantsStream = body.stream !== false;

  if (!wantsStream) {
    try {
      const result = await runSiachenAiBriefing({
        glacierId,
        scopeId,
        startDate,
        endDate,
        recordYear,
        cmrDataset,
        requestedMode,
      });
      return NextResponse.json(result, {
        headers: { "Cache-Control": "no-store" },
      });
    } catch (error) {
      const classified = classifyAiExecutionError(error);
      return NextResponse.json(
        {
          ok: false,
          code: classified.code,
          retryable: classified.retryable,
          error: classified.message,
        },
        { status: classified.httpStatus }
      );
    }
  }

  // Real-time NDJSON stream emitting genuine backend stage events as Mastra executes
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let lastStage: WorkflowStageId = "nasa_data";
      const push = (event: BriefingStreamEvent) => {
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        } catch {
          // Stream already closed by client
        }
      };

      try {
        const result = await runSiachenAiBriefing({
          glacierId,
          scopeId,
          startDate,
          endDate,
          recordYear,
          cmrDataset,
          requestedMode,
          onStageEvent: (stageEvent) => {
            lastStage = stageEvent.stage;
            push({
              type: "stage",
              stage: stageEvent.stage,
              status: stageEvent.status,
              detail: stageEvent.detail,
              durationMs: stageEvent.durationMs,
              timestamp: stageEvent.timestamp,
            });
          },
        });

        push({
          type: "result",
          data: result,
          timestamp: new Date().toISOString(),
        });
      } catch (error) {
        const classified = classifyAiExecutionError(error);
        push({
          type: "error",
          code: classified.code,
          error: classified.message,
          retryable: classified.retryable,
          stage: lastStage,
          timestamp: new Date().toISOString(),
        });
      } finally {
        try {
          controller.close();
        } catch {
          // ignore
        }
      }
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
