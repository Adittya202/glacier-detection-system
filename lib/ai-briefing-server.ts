import crypto from "node:crypto";
import { sanitizeSensitiveString } from "@/lib/nasa-earthdata-auth";
import {
  GLACIER_AI_REGISTRY,
  getSiachenSurveillanceRiskSnapshot,
  type SurveillanceScopeId,
} from "@/lib/surveillance-risk";
import type {
  AiBriefingResult,
  AiBriefingStatusResponse,
  WorkflowStageId,
} from "@/lib/ai-briefing-types";

// Ensure server-side execution only
function assertServerOnly() {
  if (typeof window !== "undefined") {
    throw new Error("ai-briefing-server must only run on the server.");
  }
}

export interface ResolvedAiModelConfig {
  liveAiConfigured: boolean;
  mode: "live-model" | "deterministic-dry-run";
  provider: string;
  model: string;
  envVarUsed: string | null;
}

/**
 * Resolves server-side AI provider configuration, prioritizing Google Gemini
 * (GOOGLE_API_KEY / GEMINI_API_KEY / GOOGLE_GENERATIVE_AI_API_KEY) to match
 * the existing GMEWS Mastra + Gemini integration. Never returns or logs keys.
 */
export function resolveServerAiModelConfig(
  requestedMode: "live" | "dry-run"
): ResolvedAiModelConfig {
  assertServerOnly();

  const googleKey =
    process.env.GOOGLE_API_KEY?.trim() ||
    process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim() ||
    process.env.GEMINI_API_KEY?.trim() ||
    "";

  // Map Gemini aliases to GOOGLE_API_KEY in server process memory only for Mastra's Google router
  if (googleKey && !process.env.GOOGLE_API_KEY) {
    process.env.GOOGLE_API_KEY = googleKey;
  }

  const openaiKey = process.env.OPENAI_API_KEY?.trim() || "";
  const anthropicKey = process.env.ANTHROPIC_API_KEY?.trim() || "";

  const googleModel =
    process.env.GEMINI_MODEL?.trim() ||
    process.env.MASTRA_GOOGLE_MODEL?.trim() ||
    "google/gemini-3.5-flash-lite";

  let liveConfig: ResolvedAiModelConfig | null = null;

  if (googleKey) {
    liveConfig = {
      liveAiConfigured: true,
      mode: "live-model",
      provider: "Google Gemini",
      model: googleModel.includes("/") ? googleModel : `google/${googleModel}`,
      envVarUsed: process.env.GOOGLE_API_KEY?.trim()
        ? "GOOGLE_API_KEY"
        : process.env.GEMINI_API_KEY?.trim()
        ? "GEMINI_API_KEY"
        : "GOOGLE_GENERATIVE_AI_API_KEY",
    };
  } else if (openaiKey) {
    liveConfig = {
      liveAiConfigured: true,
      mode: "live-model",
      provider: "OpenAI",
      model: process.env.OPENAI_MODEL?.trim() || "openai/gpt-6-luna",
      envVarUsed: "OPENAI_API_KEY",
    };
  } else if (anthropicKey) {
    liveConfig = {
      liveAiConfigured: true,
      mode: "live-model",
      provider: "Anthropic",
      model: process.env.ANTHROPIC_MODEL?.trim() || "anthropic/claude-sonnet-5-5",
      envVarUsed: "ANTHROPIC_API_KEY",
    };
  }

  if (requestedMode === "dry-run") {
    return {
      liveAiConfigured: Boolean(liveConfig),
      mode: "deterministic-dry-run",
      provider: "Mastra Mock Model (Deterministic Dry-Run)",
      model: "deterministic-dry-run",
      envVarUsed: null,
    };
  }

  if (liveConfig) {
    return liveConfig;
  }

  return {
    liveAiConfigured: false,
    mode: "deterministic-dry-run",
    provider: "Not Configured",
    model: "unconfigured",
    envVarUsed: null,
  };
}

// ============================================================================
// SLIDING-WINDOW SERVER RATE LIMITER (Protects AI Quota & Serverless Spend)
// ============================================================================

export const RATE_LIMIT_POLICY = {
  liveMaxPerWindow: 5,
  dryRunMaxPerWindow: 15,
  windowMinutes: 10,
  cooldownSeconds: 10,
};

interface ClientRateState {
  timestamps: number[];
  lastRunAt: number;
}

const rateStore = new Map<string, ClientRateState>();

export function checkAndRecordRateLimit(
  clientKey: string,
  mode: "live" | "dry-run"
): { allowed: boolean; retryAfterSec?: number; reason?: string } {
  const now = Date.now();
  const windowMs = RATE_LIMIT_POLICY.windowMinutes * 60 * 1000;
  const maxRuns =
    mode === "live"
      ? RATE_LIMIT_POLICY.liveMaxPerWindow
      : RATE_LIMIT_POLICY.dryRunMaxPerWindow;

  const bucketKey = `${mode}:${clientKey}`;
  const existing = rateStore.get(bucketKey) ?? { timestamps: [], lastRunAt: 0 };
  const recent = existing.timestamps.filter((ts) => now - ts < windowMs);

  // Cooldown check for live AI runs
  if (mode === "live" && existing.lastRunAt > 0) {
    const elapsedMs = now - existing.lastRunAt;
    const cooldownMs = RATE_LIMIT_POLICY.cooldownSeconds * 1000;
    if (elapsedMs < cooldownMs) {
      const retryAfterSec = Math.max(1, Math.ceil((cooldownMs - elapsedMs) / 1000));
      return {
        allowed: false,
        retryAfterSec,
        reason: `Please wait ${retryAfterSec}s before starting another live AI briefing.`,
      };
    }
  }

  if (recent.length >= maxRuns) {
    const oldest = recent[0];
    const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000));
    return {
      allowed: false,
      retryAfterSec,
      reason: `Rate limit reached (${maxRuns} ${mode} briefings per ${RATE_LIMIT_POLICY.windowMinutes} minutes). Retry in ${retryAfterSec}s.`,
    };
  }

  recent.push(now);
  rateStore.set(bucketKey, { timestamps: recent, lastRunAt: now });

  // Prevent unbounded growth in long-running Node servers
  if (rateStore.size > 500) {
    for (const [k, v] of rateStore.entries()) {
      if (now - v.lastRunAt > windowMs) rateStore.delete(k);
    }
  }

  return { allowed: true };
}

// ============================================================================
// SAFE ERROR CLASSIFICATION (Never Leaks Secrets, Never Substitutes Mock)
// ============================================================================

export function classifyAiExecutionError(error: unknown): {
  code: string;
  message: string;
  httpStatus: number;
  retryable: boolean;
} {
  const rawMsg =
    error instanceof Error ? error.message : typeof error === "string" ? error : "Unknown error";
  const safe = sanitizeSensitiveString(rawMsg);
  const lower = safe.toLowerCase();

  if (lower.includes("missing: data/nasa-derived-siachen.json") || lower.includes("enoent")) {
    return {
      code: "DATASET_UNAVAILABLE",
      message:
        "The NASA-derived Siachen dataset (data/nasa-derived-siachen.json) is currently unavailable on the server.",
      httpStatus: 503,
      retryable: false,
    };
  }

  if (
    lower.includes("503") ||
    lower.includes("high demand") ||
    lower.includes("overloaded") ||
    lower.includes("temporarily unavailable")
  ) {
    return {
      code: "PROVIDER_OVERLOADED",
      message:
        "Google Gemini is temporarily experiencing high demand (HTTP 503). No mock output was substituted — please click Retry.",
      httpStatus: 503,
      retryable: true,
    };
  }

  if (
    lower.includes("429") ||
    lower.includes("quota") ||
    lower.includes("resource_exhausted") ||
    lower.includes("rate limit")
  ) {
    return {
      code: "API_QUOTA_EXCEEDED",
      message:
        "The Google Gemini / AI provider quota or rate limit was exceeded. No mock output was substituted — please retry shortly or check provider quota.",
      httpStatus: 429,
      retryable: true,
    };
  }

  if (
    lower.includes("401") ||
    lower.includes("403") ||
    lower.includes("api key not valid") ||
    lower.includes("invalid api key") ||
    lower.includes("permission denied") ||
    lower.includes("unauthenticated")
  ) {
    return {
      code: "PROVIDER_AUTH_FAILED",
      message:
        "The configured server AI API key was rejected by the model provider. Verify GOOGLE_API_KEY / GEMINI_API_KEY in server environment variables.",
      httpStatus: 502,
      retryable: false,
    };
  }

  if (
    lower.includes("timeout") ||
    lower.includes("timed out") ||
    lower.includes("abort")
  ) {
    return {
      code: "EXECUTION_TIMEOUT",
      message:
        "The AI workflow timed out while waiting for the model provider or NASA catalog. No mock output was substituted — please retry.",
      httpStatus: 504,
      retryable: true,
    };
  }

  return {
    code: "WORKFLOW_EXECUTION_FAILED",
    message: `AI workflow failed: ${safe.slice(0, 280)}. No mock briefing was substituted.`,
    httpStatus: 502,
    retryable: true,
  };
}

// ============================================================================
// STATUS & WORKFLOW EXECUTION BRIDGE (Reuses mcp/siachen-tools.mjs + agents/*)
// ============================================================================

function findLatestProcessedDate(ds: {
  landsatHlsl30Epochs?: Array<{ granulesUsed?: Array<{ acquisitionDate?: string }> }>;
  icesat2Atl06Tracks?: Array<{ acquisitionDate?: string }>;
}): string | null {
  const dates: string[] = [];
  for (const ep of ds.landsatHlsl30Epochs ?? []) {
    for (const g of ep.granulesUsed ?? []) {
      if (typeof g.acquisitionDate === "string" && /^\d{4}-\d{2}-\d{2}/.test(g.acquisitionDate)) {
        dates.push(g.acquisitionDate.slice(0, 10));
      }
    }
  }
  for (const tr of ds.icesat2Atl06Tracks ?? []) {
    if (typeof tr.acquisitionDate === "string" && /^\d{4}-\d{2}-\d{2}/.test(tr.acquisitionDate)) {
      dates.push(tr.acquisitionDate.slice(0, 10));
    }
  }
  dates.sort();
  return dates.length > 0 ? dates[dates.length - 1] : null;
}

export async function getAiBriefingStatus(
  authRequired: boolean,
  scopeId: SurveillanceScopeId = "siachen_basin"
): Promise<AiBriefingStatusResponse> {
  assertServerOnly();
  const liveCfg = resolveServerAiModelConfig("live");
  const surveillanceRisk = getSiachenSurveillanceRiskSnapshot(scopeId);

  const { readDerivedDataset, DATASET_SOURCE_FILE } = await import(
    "../mcp/siachen-tools.mjs"
  );

  let datasetStatus: AiBriefingStatusResponse["datasetStatus"];
  try {
    const ds = await readDerivedDataset();
    datasetStatus = {
      available: true,
      sourceFile: DATASET_SOURCE_FILE,
      generatedAt: typeof ds.generatedAt === "string" ? ds.generatedAt : null,
      latestProcessedObservationDate: findLatestProcessedDate(ds),
      regionName: ds.region?.name ?? "Siachen Glacier",
      boundingBox: ds.region?.bbox ?? "76.75,35.15,77.45,35.75",
      crs: ds.region?.crs ?? "EPSG:32643",
      landsatEpochs: ds.landsatHlsl30Epochs.length,
      icesat2Tracks: ds.icesat2Atl06Tracks.length,
      repeatTrackChanges: ds.icesat2RepeatTrackChanges.length,
      thinningRateStatus: ds.thinningRateStatus ?? null,
      thinningRateReason: ds.thinningRateReason ?? null,
    };
  } catch (err) {
    datasetStatus = {
      available: false,
      sourceFile: DATASET_SOURCE_FILE,
      generatedAt: null,
      latestProcessedObservationDate: null,
      regionName: null,
      boundingBox: null,
      crs: null,
      landsatEpochs: 0,
      icesat2Tracks: 0,
      repeatTrackChanges: 0,
      thinningRateStatus: null,
      thinningRateReason: null,
      error: err instanceof Error ? err.message : "Derived dataset unavailable.",
    };
  }

  return {
    liveAiConfigured: liveCfg.liveAiConfigured,
    defaultMode: liveCfg.liveAiConfigured ? "live" : "dry-run",
    provider: liveCfg.liveAiConfigured ? liveCfg.provider : "Mastra Mock Model (Live Key Not Set)",
    model: liveCfg.liveAiConfigured ? liveCfg.model : "deterministic-dry-run",
    workflowId: "siachen-glacier-briefing",
    mcpTransport: "In-Memory MCP JSON-RPC (Vercel Serverless Compatible) / Stdio CLI",
    surveillanceRisk,
    glacierRegistry: GLACIER_AI_REGISTRY,
    registeredAgents: [
      {
        id: "siachen-telemetry-auditor",
        name: "Siachen Telemetry Auditor",
        role: "Data Quality, Uncertainty & Provenance Auditor",
        responsibilities: [
          "Retrieves NASA-derived Landsat HLSL30 & ICESat-2 ATL06 observations and live NASA CMR metadata via MCP.",
          "Identifies missing, cloud-blocked (<15% winter clear sky), synthetic, or unverified measurements.",
          "Audits measurement uncertainty and thinning-rate caveats before sending findings to Agent 2.",
        ],
      },
      {
        id: "siachen-cryosphere-risk-analyst",
        name: "Siachen Cryosphere Risk Analyst",
        role: "Risk Explanation & Preventive Action Advisor",
        responsibilities: [
          "Consumes the authoritative Surveillance Hub risk tier (NORMAL / WATCH / WARNING / CRITICAL) without altering it.",
          "Explains why the glacier holds its condition, what satellite evidence supports it, and potential consequences.",
          "Generates practical, evidence-linked preventive recommendations for scientists and authorities.",
        ],
      },
    ],
    mcpTools: [
      {
        name: "get_siachen_dataset_status",
        title: "Dataset Status & Boundary",
        purpose: "Reads generation timestamp, CRS, bounding box, record counts, and thinning-rate policy.",
      },
      {
        name: "get_siachen_derived_records",
        title: "Derived NASA Measurements",
        purpose: "Retrieves audited Landsat HLSL30 NDSI/NDWI epochs and ICESat-2 ATL06 elevation transects.",
      },
      {
        name: "search_nasa_cmr_granules",
        title: "Live NASA CMR Cross-Check",
        purpose: "Queries public NASA CMR metadata over Siachen without downloading protected files.",
      },
    ],
    datasetStatus,
    rateLimit: RATE_LIMIT_POLICY,
    authRequired,
  };
}

export interface RunBriefingParams {
  glacierId?: string;
  scopeId?: SurveillanceScopeId;
  startDate: string;
  endDate: string;
  recordYear?: number;
  cmrDataset: "atl06" | "hlsl30" | "atl08" | "mod10a1";
  requestedMode: "live" | "dry-run";
  onStageEvent?: (event: {
    stage: WorkflowStageId;
    status: "pending" | "processing" | "completed" | "failed";
    detail: string;
    durationMs?: number;
    timestamp: string;
  }) => void;
}

export async function runSiachenAiBriefing(
  params: RunBriefingParams
): Promise<AiBriefingResult> {
  assertServerOnly();

  const glacierId = params.glacierId ?? "siachen";
  if (glacierId !== "siachen") {
    throw new Error(
      `UNSUPPORTED_GLACIER: AI risk briefing currently supports Siachen Glacier only; '${glacierId}' does not yet have a verified NASA-derived GeoTIFF/HDF5 dataset.`
    );
  }

  const scopeId: SurveillanceScopeId = params.scopeId ?? "siachen_basin";
  const surveillanceRisk = getSiachenSurveillanceRiskSnapshot(scopeId);

  const modelConfig = resolveServerAiModelConfig(params.requestedMode);
  if (params.requestedMode === "live" && !modelConfig.liveAiConfigured) {
    throw new Error(
      "LIVE_MODEL_NOT_CONFIGURED: No live AI API key (GOOGLE_API_KEY / GEMINI_API_KEY) is configured on the server."
    );
  }

  const { createInProcessSiachenMcpSession } = await import(
    "../mcp/siachen-tools.mjs"
  );
  const { createSiachenMastraRuntime } = await import("../agents/mastra.mjs");

  const mcpSession = await createInProcessSiachenMcpSession();

  try {
    const candidateModels: string[] =
      modelConfig.mode === "live-model" && modelConfig.provider === "Google Gemini"
        ? Array.from(
            new Set([
              modelConfig.model,
              "google/gemini-3.5-flash-lite",
              "google/gemini-3.8-flash",
              "google/gemini-3.6-flash",
            ])
          )
        : [modelConfig.model];

    let lastError: unknown = null;

    for (let idx = 0; idx < candidateModels.length; idx += 1) {
      const activeModel = candidateModels[idx];
      const hasFallback = idx + 1 < candidateModels.length;
      let capturedStepError: string | null = null;

      try {
        const { mastra, agents } = createSiachenMastraRuntime({
          tools: mcpSession.tools,
          modelConfig:
            modelConfig.mode === "live-model"
              ? { mode: "live-model", provider: modelConfig.provider, model: activeModel }
              : { mode: "deterministic-dry-run", provider: modelConfig.provider },
          onProgress: (ev: {
            stage: WorkflowStageId;
            status: "pending" | "processing" | "completed" | "failed";
            detail: string;
            durationMs?: number;
            timestamp: string;
          }) => {
            if (ev.status === "failed") {
              capturedStepError = ev.detail;
              // Hold off emitting terminal failed state if a live fallback model can still retry
              if (hasFallback) return;
            }
            params.onStageEvent?.(ev);
          },
        });

        const workflow = mastra.getWorkflow("siachenBriefingWorkflow");
        const run = await workflow.createRun();

        const workflowPromise = run.start({
          inputData: {
            startDate: params.startDate,
            endDate: params.endDate,
            cmrDataset: params.cmrDataset,
            surveillanceRisk,
            ...(params.recordYear !== undefined ? { recordYear: params.recordYear } : {}),
          },
        });

        // Use a tighter 22s guard when a live fallback model is available; 48s on the final attempt
        const timeoutMs = hasFallback ? 22_000 : 48_000;
        const timeoutPromise = new Promise<never>((_, reject) => {
          const timer = setTimeout(() => {
            clearTimeout(timer);
            reject(new Error(`Model ${activeModel} timed out after ${timeoutMs / 1000}s.`));
          }, timeoutMs);
        });

        const outcome = await Promise.race([workflowPromise, timeoutPromise]);

        if (outcome.status !== "success") {
          const errDetail =
            capturedStepError ||
            ("error" in outcome && outcome.error instanceof Error
              ? outcome.error.message
              : `Workflow ended with status '${outcome.status}'.`);
          throw new Error(errDetail);
        }

        const report = outcome.result as {
          mode: "live-model" | "deterministic-dry-run";
          generatedAt: string;
          datasetGeneratedAt: string;
          briefing: string;
          currentCondition: AiBriefingResult["currentCondition"];
          surveillanceRisk: AiBriefingResult["surveillanceRisk"];
          reliabilityEvidence: AiBriefingResult["reliabilityEvidence"];
          sections: AiBriefingResult["sections"];
          verificationChecks: AiBriefingResult["verificationChecks"];
          thinningRateStatus: string;
          thinningRateReason: string | null;
          datasetBoundary: AiBriefingResult["datasetBoundary"];
          nasaCmrAvailability: AiBriefingResult["nasaCmrAvailability"];
          mcpToolsAccessed: string[];
          auditedRecordCount: number;
          records: Array<Record<string, unknown>>;
          auditorNotes: string;
          analystDraft: string;
          stageDurationsMs: AiBriefingResult["stageDurationsMs"];
        };

        return {
          ok: true,
          runId: crypto.randomUUID(),
          workflowId: "siachen-glacier-briefing",
          mode: report.mode,
          provider: modelConfig.provider,
          model: activeModel,
          mcpTransport: mcpSession.transportType,
          registeredAgents: [
            agents.telemetryAuditorAgent.name,
            agents.cryosphereRiskAnalystAgent.name,
          ],
          mcpToolsAccessed: report.mcpToolsAccessed,
          generatedAt: report.generatedAt,
          datasetGeneratedAt: report.datasetGeneratedAt,
          auditedRecordCount: report.auditedRecordCount,
          thinningRateStatus: report.thinningRateStatus,
          thinningRateReason: report.thinningRateReason,
          datasetBoundary: report.datasetBoundary,
          currentCondition: report.currentCondition,
          surveillanceRisk: report.surveillanceRisk,
          reliabilityEvidence: report.reliabilityEvidence,
          nasaCmrAvailability: report.nasaCmrAvailability,
          sections: report.sections,
          briefing: report.briefing,
          auditorNotes: report.auditorNotes,
          analystDraft: report.analystDraft,
          verificationChecks: report.verificationChecks,
          records: report.records,
          stageDurationsMs: report.stageDurationsMs,
        };
      } catch (err) {
        lastError = err;
        const msg = (
          capturedStepError ||
          (err instanceof Error ? err.message : String(err))
        ).toLowerCase();
        const isTransientOrDeprecatedModel =
          msg.includes("503") ||
          msg.includes("high demand") ||
          msg.includes("overloaded") ||
          msg.includes("unavailable") ||
          msg.includes("timed out") ||
          msg.includes("no longer available");

        if (isTransientOrDeprecatedModel && hasFallback) {
          params.onStageEvent?.({
            stage: "telemetry_auditor",
            status: "processing",
            detail: `${activeModel} temporarily unavailable (high demand/timeout); switching live to ${candidateModels[idx + 1]}...`,
            timestamp: new Date().toISOString(),
          });
          continue;
        }
        throw new Error(
          capturedStepError ||
            (err instanceof Error ? err.message : "AI workflow execution failed.")
        );
      }
    }

    throw lastError ?? new Error("AI workflow failed without a result.");
  } finally {
    await mcpSession.close();
  }
}
