"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import Link from "next/link";
import { RISK_TIER_DEFINITIONS, type RiskTier } from "@/lib/scientific-models";
import type {
  AiBriefingResult,
  AiBriefingStatusResponse,
  BriefingStreamEvent,
  StageStatus,
  SurveillanceScopeId,
  WorkflowStageId,
} from "@/lib/ai-briefing-types";

interface StageState {
  id: WorkflowStageId;
  title: string;
  shortTitle: string;
  subtitle: string;
  icon: string;
  status: StageStatus;
  detail: string;
  durationMs?: number;
  updatedAt?: string;
}

const INITIAL_STAGES: StageState[] = [
  {
    id: "nasa_data",
    title: "NASA Data & Surveillance State",
    shortTitle: "NASA + Risk",
    subtitle: "HLSL30 + ATL06 + CMR + Surveillance Hub",
    icon: "satellite_alt",
    status: "pending",
    detail: "Waiting to load audited Siachen observations and authoritative Surveillance Hub risk tier.",
  },
  {
    id: "mcp_retrieval",
    title: "MCP Scientific Retrieval",
    shortTitle: "MCP Tools",
    subtitle: "3 read-only JSON-RPC MCP tools",
    icon: "hub",
    status: "pending",
    detail: "Waiting to query dataset status, derived NASA records, and live NASA CMR catalog.",
  },
  {
    id: "telemetry_auditor",
    title: "Agent 1: Telemetry Auditor",
    shortTitle: "Telemetry Auditor",
    subtitle: "Quality, Uncertainty & Provenance Audit",
    icon: "fact_check",
    status: "pending",
    detail: "Waiting to audit NASA quality flags, cloud gaps, and synthetic vs verified risk inputs.",
  },
  {
    id: "risk_analyst",
    title: "Agent 2: Cryosphere Risk Analyst",
    shortTitle: "Risk Analyst",
    subtitle: "Risk Explanation & Preventive Actions",
    icon: "psychology",
    status: "pending",
    detail: "Waiting to explain Surveillance Hub condition, potential consequences, and actions.",
  },
  {
    id: "ai_briefing",
    title: "Risk Assessment Briefing",
    shortTitle: "Risk Briefing",
    subtitle: "Parity & Safety Verification",
    icon: "verified_user",
    status: "pending",
    detail: "Waiting to verify Surveillance Hub parity, caveats, and decision-support guardrails.",
  },
];

const SCOPE_OPTIONS: Array<{
  id: SurveillanceScopeId;
  label: string;
  shortName: string;
}> = [
  {
    id: "siachen_basin",
    label: "Siachen Glacier — Overall Basin Surveillance (4 Sectors)",
    shortName: "Overall Basin",
  },
  {
    id: "teram_shehr",
    label: "Teram Shehr Subglacial Basin (GL-SIACHEN-04)",
    shortName: "Teram Shehr",
  },
  {
    id: "siachen_trunk",
    label: "Siachen Glacier — Central Trunk (SM-01)",
    shortName: "Central Trunk",
  },
  {
    id: "saltoro_ridge",
    label: "Saltoro Hanging Wall Serac (SR-08)",
    shortName: "Saltoro Serac",
  },
  {
    id: "nubra_snout",
    label: "Nubra Valley Outflow Snout (NB-02)",
    shortName: "Nubra Snout",
  },
];

const LAST_BRIEFING_STORAGE_KEY = "gmews_last_ai_briefing_v2";
const briefingListeners = new Set<() => void>();

function subscribeLastBriefing(cb: () => void) {
  briefingListeners.add(cb);
  return () => {
    briefingListeners.delete(cb);
  };
}

function getLastBriefingSnapshot(): string | null {
  try {
    return window.sessionStorage.getItem(LAST_BRIEFING_STORAGE_KEY);
  } catch {
    return null;
  }
}

function getLastBriefingServerSnapshot(): string | null {
  return null;
}

function persistLastBriefing(data: AiBriefingResult) {
  try {
    window.sessionStorage.setItem(LAST_BRIEFING_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
  briefingListeners.forEach((cb) => cb());
}

/** Safe lightweight Markdown renderer (paragraphs, subheadings, bullets, numbered lists, inline bold/code). Zero raw JSON. */
function FormattedBriefingText({ text }: { text: string }) {
  const lines = text.split(/\r?\n/);
  const blocks: React.ReactNode[] = [];
  let listItems: string[] = [];
  let listType: "ul" | "ol" | null = null;

  const renderInline = (line: string, keyPrefix: string) => {
    const normalized = line
      .replace(/\$\\mathrm\{([^}]+)\}\$/g, "$1")
      .replace(/\$([^$\n]{1,40})\$/g, "$1");
    const parts = normalized.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
    return parts.map((part, idx) => {
      if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
        return (
          <strong key={`${keyPrefix}-${idx}`} className="font-semibold text-white">
            {part.slice(2, -2)}
          </strong>
        );
      }
      if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
        return (
          <em key={`${keyPrefix}-${idx}`} className="italic text-slate-200">
            {part.slice(1, -1)}
          </em>
        );
      }
      if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
        return (
          <code
            key={`${keyPrefix}-${idx}`}
            className="px-1.5 py-0.5 rounded bg-slate-950 border border-slate-800 text-sky-300 font-mono text-[11px]"
          >
            {part.slice(1, -1)}
          </code>
        );
      }
      return <React.Fragment key={`${keyPrefix}-${idx}`}>{part}</React.Fragment>;
    });
  };

  const flushList = (keyIdx: number) => {
    if (listItems.length === 0) return;
    if (listType === "ol") {
      blocks.push(
        <ol key={`ol-${keyIdx}`} className="list-decimal pl-5 space-y-2 text-slate-300">
          {listItems.map((item, i) => (
            <li key={i} className="leading-relaxed">
              {renderInline(item, `ol-${keyIdx}-${i}`)}
            </li>
          ))}
        </ol>
      );
    } else {
      blocks.push(
        <ul key={`ul-${keyIdx}`} className="list-disc pl-5 space-y-1.5 text-slate-300">
          {listItems.map((item, i) => (
            <li key={i} className="leading-relaxed">
              {renderInline(item, `ul-${keyIdx}-${i}`)}
            </li>
          ))}
        </ul>
      );
    }
    listItems = [];
    listType = null;
  };

  lines.forEach((raw, idx) => {
    const trimmed = raw.trim();
    if (!trimmed) {
      flushList(idx);
      return;
    }
    const headingMatch = trimmed.match(/^#{1,4}\s+(.+)$/);
    const bulletMatch = trimmed.match(/^[-*•]\s+(.+)$/);
    const numMatch = trimmed.match(/^\d+\.\s+(.+)$/);

    if (headingMatch) {
      flushList(idx);
      blocks.push(
        <h4
          key={`h-${idx}`}
          className="font-heading font-semibold text-xs uppercase tracking-wider text-sky-300 pt-2"
        >
          {renderInline(headingMatch[1], `h-${idx}`)}
        </h4>
      );
    } else if (bulletMatch) {
      if (listType === "ol") flushList(idx);
      listType = "ul";
      listItems.push(bulletMatch[1]);
    } else if (numMatch) {
      if (listType === "ul") flushList(idx);
      listType = "ol";
      listItems.push(numMatch[1]);
    } else {
      flushList(idx);
      blocks.push(
        <p key={`p-${idx}`} className="leading-relaxed text-slate-300">
          {renderInline(trimmed, `p-${idx}`)}
        </p>
      );
    }
  });
  flushList(lines.length + 1);

  return <div className="space-y-2.5 text-[13px]">{blocks}</div>;
}

function buildDownloadableMarkdown(result: AiBriefingResult, isPrevious: boolean): string {
  const modeLabel =
    result.mode === "live-model"
      ? `LIVE AI (${result.provider} • ${result.model})`
      : `DETERMINISTIC DRY-RUN (${result.provider})`;
  const cond = result.currentCondition;

  return [
    `# GMEWS Glacier Risk Assessment & Scientific Briefing — ${cond.scopeLabel}`,
    "",
    `- **Surveillance Hub Risk Status:** ${cond.riskTier.toUpperCase()} (${cond.provisionalStatus}; Input Provenance: ${cond.riskInputDataType})`,
    `- **Glacier:** ${cond.glacierName} (${cond.coords}; BBox ${cond.boundingBox})`,
    `- **Assessment Generated (UTC):** ${cond.assessmentGeneratedAt}`,
    `- **Latest Available Processed Observation:** ${cond.latestProcessedObservationDate ?? "Unavailable"} (${cond.latestProcessedObservationSource})`,
    `- **Latest Live NASA CMR Catalog Pass:** ${cond.latestCmrAcquisitionDate ?? "Unavailable"} (${result.nasaCmrAvailability.status})`,
    `- **Data Freshness:** ${cond.dataFreshnessLabel} — ${cond.dataFreshnessDetail}`,
    `- **Execution Mode:** ${modeLabel}${isPrevious ? " [Previously Generated]" : " [Fresh Run]"}`,
    `- **Registered Agents (${result.registeredAgents.length}):** ${result.registeredAgents.join(", ")}`,
    `- **MCP Tools Accessed:** ${result.mcpToolsAccessed.join(", ")} (${result.mcpTransport})`,
    `- **Derived Records Analyzed:** ${result.auditedRecordCount}`,
    "",
    "---",
    "",
    "## A. Current Glacier Condition",
    `- **Risk Status:** ${cond.riskTier.toUpperCase()} (Matches Surveillance Hub via \`${cond.sourceFunction}\`)`,
    `- **Overall Siachen Basin Highest Tier:** ${cond.highestBasinTier.toUpperCase()} (${cond.tierCounts.Critical} Critical, ${cond.tierCounts.Warning} Warning, ${cond.tierCounts.Watch} Watch, ${cond.tierCounts.Normal} Normal)`,
    `- **Regional Central Trunk Tier:** ${cond.regionalTrunkTier.toUpperCase()}`,
    "",
    "## B. Why Is the Glacier in This Condition?",
    result.sections.whyInThisCondition,
    "",
    "## C. Potential Consequences",
    result.sections.potentialConsequences,
    "",
    "## D. AI Recommendations and Preventive Actions",
    result.sections.recommendationsAndActions,
    "",
    "## E. Data Reliability and Evidence",
    result.sections.dataReliabilityAndEvidence,
    "",
    "---",
    "",
    "## Agent Audit Appendix",
    "",
    "### Agent 1: Siachen Telemetry Auditor Output",
    result.auditorNotes,
    "",
    "### Agent 2: Siachen Cryosphere Risk Analyst Raw Draft",
    result.analystDraft,
    "",
    "> **Scientific & Safety Notice:** This briefing interprets bounded NASA Earth observation evidence and Surveillance Hub classifications for scientific decision support. It does not invent measurements, forecast unvalidated floods, or issue operational civil evacuation warnings.",
  ].join("\n");
}

function stageBadgeClasses(status: StageStatus) {
  switch (status) {
    case "processing":
      return "bg-sky-500/20 text-sky-300 border-sky-500/50";
    case "completed":
      return "bg-emerald-500/15 text-emerald-300 border-emerald-500/40";
    case "failed":
      return "bg-rose-500/20 text-rose-300 border-rose-500/50";
    default:
      return "bg-slate-900 text-slate-400 border-slate-700/80";
  }
}

function stageCardClasses(status: StageStatus, isSelected: boolean) {
  const ring = isSelected ? " ring-1 ring-sky-400/60" : "";
  switch (status) {
    case "processing":
      return `bg-sky-950/35 border-sky-500/60 shadow-[0_0_24px_rgba(14,165,233,0.18)]${ring}`;
    case "completed":
      return `bg-slate-950/90 border-emerald-500/45${ring}`;
    case "failed":
      return `bg-rose-950/30 border-rose-500/60${ring}`;
    default:
      return `bg-slate-950/70 border-slate-800 hover:border-slate-700${ring}`;
  }
}

function riskBannerGradient(tier: RiskTier) {
  switch (tier) {
    case "Critical":
      return "from-rose-950/55 via-slate-900/90 to-slate-950 border-rose-500/50";
    case "Warning":
      return "from-amber-950/45 via-slate-900/90 to-slate-950 border-amber-500/45";
    case "Watch":
      return "from-sky-950/45 via-slate-900/90 to-slate-950 border-sky-500/45";
    default:
      return "from-emerald-950/45 via-slate-900/90 to-slate-950 border-emerald-500/45";
  }
}

export default function AiIntelligenceHubWorkspace() {
  const today = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const defaultStart = useMemo(() => `${today.slice(0, 4)}-01-01`, [today]);

  const [statusInfo, setStatusInfo] = useState<AiBriefingStatusResponse | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [statusError, setStatusError] = useState<string | null>(null);

  // Query & Surveillance Scope Parameters
  const [scopeId, setScopeId] = useState<SurveillanceScopeId>("siachen_basin");
  const [startDate, setStartDate] = useState(defaultStart);
  const [endDate, setEndDate] = useState(today);
  const [recordYear, setRecordYear] = useState<string>("all");
  const [cmrDataset, setCmrDataset] = useState<"atl06" | "hlsl30" | "atl08" | "mod10a1">("atl06");
  const [selectedMode, setSelectedMode] = useState<"live" | "dry-run">("live");
  const [modeInitialized, setModeInitialized] = useState(false);

  // Real-time workflow execution state
  const [stages, setStages] = useState<StageState[]>(INITIAL_STAGES);
  const [selectedStageId, setSelectedStageId] = useState<WorkflowStageId>("nasa_data");
  const [isRunning, setIsRunning] = useState(false);
  const [runError, setRunError] = useState<{
    code: string;
    message: string;
    retryable: boolean;
  } | null>(null);

  // Result state (distinguishing fresh vs previously generated briefing via hydration-safe store)
  const [freshResult, setFreshResult] = useState<AiBriefingResult | null>(null);
  const rawSavedBriefing = useSyncExternalStore(
    subscribeLastBriefing,
    getLastBriefingSnapshot,
    getLastBriefingServerSnapshot
  );
  const savedResult = useMemo<AiBriefingResult | null>(() => {
    if (!rawSavedBriefing) return null;
    try {
      const parsed = JSON.parse(rawSavedBriefing) as AiBriefingResult;
      if (
        parsed &&
        parsed.ok &&
        parsed.currentCondition &&
        parsed.sections &&
        parsed.sections.whyInThisCondition &&
        parsed.reliabilityEvidence
      ) {
        return parsed;
      }
    } catch {
      // Ignore incompatible or malformed stored briefing
    }
    return null;
  }, [rawSavedBriefing]);
  const result = freshResult ?? savedResult;
  const isPreviousBriefing = freshResult === null && savedResult !== null;

  const [copied, setCopied] = useState(false);
  const [showAuditorOutput, setShowAuditorOutput] = useState(false);
  const [showAnalystOutput, setShowAnalystOutput] = useState(false);
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);

  const abortRef = useRef<AbortController | null>(null);

  // Load real backend status & Surveillance Hub snapshot whenever scopeId changes
  useEffect(() => {
    let cancelled = false;
    fetch(`/api/ai/briefing?scopeId=${encodeURIComponent(scopeId)}`, { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok) {
          setStatusError(data?.error || `Status check failed (HTTP ${res.status}).`);
          return;
        }
        const typed = data as AiBriefingStatusResponse;
        setStatusInfo(typed);
        setStatusError(null);
        if (!modeInitialized) {
          setSelectedMode(typed.defaultMode);
          setModeInitialized(true);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setStatusError("Unable to reach /api/ai/briefing status endpoint.");
        }
      })
      .finally(() => {
        if (!cancelled) setStatusLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [scopeId, modeInitialized]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const updateStage = useCallback(
    (
      stageId: WorkflowStageId,
      status: StageStatus,
      detail: string,
      durationMs?: number,
      timestamp?: string
    ) => {
      setStages((prev) =>
        prev.map((s) =>
          s.id === stageId
            ? { ...s, status, detail, durationMs, updatedAt: timestamp }
            : s
        )
      );
      setSelectedStageId(stageId);
    },
    []
  );

  const handleGenerateBriefing = useCallback(
    async (opts?: { modeOverride?: "live" | "dry-run"; scopeOverride?: SurveillanceScopeId }) => {
      const modeToRun = opts?.modeOverride ?? selectedMode;
      const scopeToRun = opts?.scopeOverride ?? scopeId;
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setIsRunning(true);
      setRunError(null);
      setStages(INITIAL_STAGES);
      setSelectedStageId("nasa_data");
      setCopied(false);

      try {
        const response = await fetch("/api/ai/briefing", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            glacierId: "siachen",
            scopeId: scopeToRun,
            startDate,
            endDate,
            recordYear: recordYear === "all" ? undefined : Number(recordYear),
            cmrDataset,
            mode: modeToRun,
            stream: true,
          }),
        });

        if (!response.ok) {
          let errPayload: { code?: string; error?: string; retryable?: boolean } = {};
          try {
            errPayload = await response.json();
          } catch {
            // ignore
          }
          const code = errPayload.code || `HTTP_${response.status}`;
          const message =
            errPayload.error || `AI briefing request failed with HTTP ${response.status}.`;
          setRunError({
            code,
            message,
            retryable: errPayload.retryable !== false,
          });
          updateStage("nasa_data", "failed", message);
          return;
        }

        if (!response.body) {
          throw new Error("Server returned an empty response stream.");
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let receivedTerminalEvent = false;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";

          for (const rawLine of lines) {
            const trimmed = rawLine.trim();
            if (!trimmed) continue;
            let event: BriefingStreamEvent;
            try {
              event = JSON.parse(trimmed) as BriefingStreamEvent;
            } catch {
              continue;
            }

            if (event.type === "stage") {
              updateStage(
                event.stage,
                event.status,
                event.detail,
                event.durationMs,
                event.timestamp
              );
            } else if (event.type === "result") {
              receivedTerminalEvent = true;
              setFreshResult(event.data);
              persistLastBriefing(event.data);
            } else if (event.type === "error") {
              receivedTerminalEvent = true;
              setRunError({
                code: event.code,
                message: event.error,
                retryable: event.retryable,
              });
              if (event.stage) {
                updateStage(event.stage, "failed", event.error, undefined, event.timestamp);
              }
            }
          }
        }

        if (!receivedTerminalEvent) {
          setRunError({
            code: "INCOMPLETE_STREAM",
            message:
              "Connection closed before the AI briefing completed. No mock result was substituted — please retry.",
            retryable: true,
          });
        }
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") {
          return;
        }
        const msg =
          err instanceof Error
            ? `Connection error: ${err.message}`
            : "Unable to contact /api/ai/briefing. Check network connectivity and retry.";
        setRunError({
          code: "NETWORK_ERROR",
          message: msg,
          retryable: true,
        });
      } finally {
        setIsRunning(false);
      }
    },
    [selectedMode, scopeId, startDate, endDate, recordYear, cmrDataset, updateStage]
  );

  const handleCopyBriefing = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(
        buildDownloadableMarkdown(result, isPreviousBriefing)
      );
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard blocked
    }
  };

  const handleDownloadBriefing = () => {
    if (!result) return;
    const md = buildDownloadableMarkdown(result, isPreviousBriefing);
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `GMEWS-Risk-Briefing-${result.currentCondition.scopeId}-${result.generatedAt.slice(0, 10)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const selectedStage = useMemo(
    () => stages.find((s) => s.id === selectedStageId) ?? stages[0],
    [stages, selectedStageId]
  );

  const auditorStage = stages.find((s) => s.id === "telemetry_auditor");
  const analystStage = stages.find((s) => s.id === "risk_analyst");

  const liveSurveillance = statusInfo?.surveillanceRisk ?? null;
  const liveTierStyle = liveSurveillance
    ? RISK_TIER_DEFINITIONS[liveSurveillance.riskTier].styles
    : null;

  const resultTierStyle = result
    ? RISK_TIER_DEFINITIONS[result.currentCondition.riskTier].styles
    : null;

  return (
    <div className="flex-1 flex flex-col h-[calc(100vh-52px)] overflow-y-auto bg-[#080c14] text-slate-200 p-4 lg:p-6 space-y-6">
      {/* 1. HERO HEADER — GLACIER RISK ASSESSMENT & RECOMMENDATION ENGINE */}
      <section className="rounded-xl bg-gradient-to-br from-slate-900/95 via-slate-900/80 to-sky-950/35 border border-slate-800 p-5 lg:p-6 shadow-xl space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-start justify-between gap-4">
          <div className="space-y-2 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="p-1.5 rounded-lg bg-sky-500/15 border border-sky-500/35 text-sky-300 flex items-center justify-center">
                <span className="material-symbols-outlined text-[20px]">auto_awesome</span>
              </span>
              <h1 className="font-heading font-bold text-xl text-white tracking-tight">
                AI Glacier Risk Assessment &amp; Recommendation Hub
              </h1>
              <span className="px-2 py-0.5 rounded-full bg-purple-500/15 text-purple-300 border border-purple-500/35 text-[10px] font-mono uppercase font-semibold">
                Mastra + Gemini + MCP
              </span>
              {statusInfo && (
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-mono uppercase font-semibold border ${
                    statusInfo.liveAiConfigured
                      ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/35"
                      : "bg-amber-500/15 text-amber-300 border-amber-500/35"
                  }`}
                >
                  {statusInfo.liveAiConfigured
                    ? `Live AI Ready • ${statusInfo.provider}`
                    : "Dry-Run Ready • Live Key Not Set"}
                </span>
              )}
            </div>

            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              The <Link href="/dashboard" className="text-sky-300 hover:underline font-medium">Surveillance Hub</Link>{" "}
              identifies Siachen&apos;s current condition. This two-agent AI system uses our verified{" "}
              <strong className="text-white">NASA MCP observations</strong> and the{" "}
              <strong className="text-white">exact same Surveillance Hub risk engine</strong> to
              explain <strong className="text-sky-300">why</strong> the glacier holds that tier,{" "}
              <strong className="text-sky-300">what evidence supports it</strong>,{" "}
              <strong className="text-amber-300">what potential consequences</strong> deserve
              scientific attention, and{" "}
              <strong className="text-emerald-300">what preventive actions</strong> scientists and
              authorities can take.
            </p>
          </div>

          {/* Primary CTA + Quick Navigation */}
          <div className="flex flex-col sm:flex-row xl:flex-col items-stretch sm:items-center xl:items-end gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => handleGenerateBriefing()}
              disabled={isRunning || statusLoading}
              className="px-5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 disabled:cursor-not-allowed text-slate-950 font-heading font-bold text-sm flex items-center justify-center gap-2 transition-all shadow-[0_0_24px_rgba(14,165,233,0.32)] cursor-pointer"
            >
              <span
                className={`material-symbols-outlined text-[19px] ${isRunning ? "animate-spin" : ""}`}
              >
                {isRunning ? "progress_activity" : "neurology"}
              </span>
              <span>
                {isRunning
                  ? "Generating Risk Briefing..."
                  : selectedMode === "live"
                  ? "Generate AI Briefing"
                  : "Generate Dry-Run Briefing"}
              </span>
            </button>

            <div className="flex items-center gap-2 text-[11px] font-mono">
              <Link
                href="/dashboard"
                className="px-2.5 py-1 rounded-lg bg-slate-950/80 hover:bg-slate-800 border border-slate-800 text-slate-300 transition-colors"
              >
                Surveillance Hub
              </Link>
              <Link
                href="/alerts"
                className="px-2.5 py-1 rounded-lg bg-slate-950/80 hover:bg-slate-800 border border-slate-800 text-slate-300 transition-colors"
              >
                Risk Thresholds
              </Link>
              <Link
                href="/time-series"
                className="px-2.5 py-1 rounded-lg bg-slate-950/80 hover:bg-slate-800 border border-slate-800 text-slate-300 transition-colors"
              >
                NASA Data
              </Link>
            </div>
          </div>
        </div>

        {/* Target Glacier & Surveillance Hub Scope Selector */}
        <div className="pt-4 border-t border-slate-800/80 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs font-mono">
            <label className="space-y-1">
              <span className="text-[10px] text-slate-400 uppercase block">
                Supported Glacier (Verified Dataset)
              </span>
              <div className="px-3 py-2 rounded-lg bg-slate-950 border border-emerald-500/35 text-white flex items-center justify-between gap-2">
                <span className="truncate font-semibold">Siachen Glacier (Eastern Karakoram)</span>
                <span className="text-[9.5px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 shrink-0">
                  ACTIVE
                </span>
              </div>
            </label>

            <label className="space-y-1">
              <span className="text-[10px] text-slate-400 uppercase block">
                Surveillance Hub Target Scope
              </span>
              <select
                aria-label="Surveillance Hub Target Scope"
                value={scopeId}
                onChange={(e) => setScopeId(e.target.value as SurveillanceScopeId)}
                disabled={isRunning}
                className="w-full px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-700 text-slate-100 focus:outline-none focus:border-sky-500"
              >
                {SCOPE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-[10px] text-slate-400 uppercase block">AI Execution Mode</span>
              <select
                aria-label="AI Execution Mode"
                value={selectedMode}
                onChange={(e) => setSelectedMode(e.target.value as "live" | "dry-run")}
                disabled={isRunning}
                className="w-full px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-700 text-slate-100 focus:outline-none focus:border-sky-500"
              >
                <option value="live">
                  Live AI ({statusInfo?.liveAiConfigured ? statusInfo.provider : "Requires GOOGLE_API_KEY"})
                </option>
                <option value="dry-run">Deterministic Dry-Run (Mock LLM, Real NASA Data)</option>
              </select>
            </label>
          </div>

          {/* Live Synced Surveillance Hub Strip + Optional Query Filters Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            {liveSurveillance && liveTierStyle ? (
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                <span className="text-slate-400">Surveillance Hub Live Status:</span>
                <span
                  className={`px-2.5 py-0.5 rounded-full font-bold uppercase ${liveTierStyle.badge}`}
                >
                  {liveSurveillance.riskTier}
                </span>
                <span className="text-slate-500">•</span>
                <span className="text-slate-300">{liveSurveillance.scopeLabel}</span>
                <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/25 text-[9.5px]">
                  {liveSurveillance.dataType} / PROVISIONAL
                </span>
              </div>
            ) : (
              <span className="text-[11px] font-mono text-slate-500">
                Loading authoritative Surveillance Hub risk snapshot...
              </span>
            )}

            <button
              type="button"
              onClick={() => setShowAdvancedFilters((v) => !v)}
              className="text-[11px] font-mono text-sky-400 hover:text-sky-300 flex items-center gap-1 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[15px]">tune</span>
              <span>{showAdvancedFilters ? "Hide NASA Query Filters" : "NASA Query Filters"}</span>
            </button>
          </div>

          {showAdvancedFilters && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-800/70 text-xs font-mono">
              <label className="space-y-1">
                <span className="text-[10px] text-slate-400 uppercase block">Derived Year Filter</span>
                <select
                  aria-label="Derived Records Year Filter"
                  value={recordYear}
                  onChange={(e) => setRecordYear(e.target.value)}
                  disabled={isRunning}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-100 focus:outline-none focus:border-sky-500"
                >
                  <option value="all">All Audited Epochs (2024–2026)</option>
                  <option value="2026">2026 Records Only</option>
                  <option value="2025">2025 Records Only</option>
                  <option value="2024">2024 Records Only</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-[10px] text-slate-400 uppercase block">Live NASA CMR Collection</span>
                <select
                  aria-label="NASA CMR Collection"
                  value={cmrDataset}
                  onChange={(e) =>
                    setCmrDataset(e.target.value as "atl06" | "hlsl30" | "atl08" | "mod10a1")
                  }
                  disabled={isRunning}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-100 focus:outline-none focus:border-sky-500"
                >
                  <option value="atl06">ICESat-2 ATL06 V007</option>
                  <option value="hlsl30">Landsat 8/9 HLSL30 v2.0</option>
                  <option value="atl08">ICESat-2 ATL08 V007</option>
                  <option value="mod10a1">MODIS Terra MOD10A1 V007</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-[10px] text-slate-400 uppercase block">CMR Start Date</span>
                <input
                  type="date"
                  aria-label="CMR Start Date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  disabled={isRunning}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-100 focus:outline-none focus:border-sky-500"
                />
              </label>

              <label className="space-y-1">
                <span className="text-[10px] text-slate-400 uppercase block">CMR End Date</span>
                <input
                  type="date"
                  aria-label="CMR End Date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  disabled={isRunning}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-100 focus:outline-none focus:border-sky-500"
                />
              </label>
            </div>
          )}
        </div>

        {statusInfo && !statusInfo.liveAiConfigured && (
          <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-start gap-2">
              <span className="material-symbols-outlined text-[17px] text-amber-300 shrink-0 mt-0.5">
                key_off
              </span>
              <span>
                <strong>Live Google Gemini key not configured on this server.</strong> Set{" "}
                <code className="font-mono text-white">GOOGLE_API_KEY</code> in{" "}
                <code className="font-mono text-white">.env.local</code> or Vercel Environment
                Variables for live Gemini briefings, or run{" "}
                <strong>Deterministic Dry-Run</strong> with authentic NASA data right now.
              </span>
            </div>
            {selectedMode === "live" && (
              <button
                type="button"
                onClick={() => {
                  setSelectedMode("dry-run");
                  handleGenerateBriefing({ modeOverride: "dry-run" });
                }}
                disabled={isRunning}
                className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-200 font-mono text-[11px] font-semibold shrink-0 cursor-pointer"
              >
                Run Dry-Run Now
              </button>
            )}
          </div>
        )}

        {statusError && (
          <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/35 text-xs font-mono text-rose-200">
            {statusError}
          </div>
        )}
      </section>

      {/* 2. LIVE WORKFLOW EXECUTION TRACKER (REAL STREAMED BACKEND EVENTS ONLY) */}
      <section className="rounded-xl bg-slate-900/70 border border-slate-800 p-4 lg:p-5 space-y-3.5 shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-sky-400 text-[18px]">account_tree</span>
            <h2 className="font-heading font-semibold text-sm text-white">
              Two-Agent Scientific Workflow Pipeline
            </h2>
          </div>
          <span className="text-[11px] font-mono text-slate-400">
            Real streamed backend stages — never simulated
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-2.5 items-stretch">
          {stages.map((stage, idx) => (
            <div key={stage.id} className="relative flex flex-col lg:flex-row items-stretch gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedStageId(stage.id)}
                className={`flex-1 text-left p-3 rounded-xl border transition-all flex flex-col justify-between gap-2 cursor-pointer ${stageCardClasses(
                  stage.status,
                  selectedStageId === stage.id
                )}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-mono text-slate-500">0{idx + 1}</span>
                    <span
                      className={`material-symbols-outlined text-[17px] ${
                        stage.status === "completed"
                          ? "text-emerald-400"
                          : stage.status === "processing"
                          ? "text-sky-400 animate-pulse"
                          : stage.status === "failed"
                          ? "text-rose-400"
                          : "text-slate-400"
                      }`}
                    >
                      {stage.icon}
                    </span>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[9px] font-mono uppercase font-semibold border ${stageBadgeClasses(
                      stage.status
                    )}`}
                  >
                    {stage.status}
                  </span>
                </div>

                <div>
                  <div className="font-heading font-semibold text-xs text-white leading-snug">
                    {stage.title}
                  </div>
                  <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                    {stage.subtitle}
                  </div>
                </div>

                <div className="text-[10px] font-mono text-slate-400 pt-1.5 border-t border-slate-800/80 flex items-center justify-between gap-2">
                  <span className="truncate">{stage.detail}</span>
                  {typeof stage.durationMs === "number" && stage.durationMs > 0 && (
                    <span className="text-emerald-300 shrink-0">
                      {(stage.durationMs / 1000).toFixed(2)}s
                    </span>
                  )}
                </div>
              </button>

              {idx < stages.length - 1 && (
                <div className="hidden lg:flex items-center justify-center text-slate-600 shrink-0 -mx-0.5">
                  <span
                    className={`material-symbols-outlined text-[16px] ${
                      stage.status === "completed"
                        ? "text-emerald-400"
                        : stage.status === "processing"
                        ? "text-sky-400 animate-pulse"
                        : "text-slate-600"
                    }`}
                  >
                    arrow_forward
                  </span>
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="p-2.5 rounded-lg bg-slate-950/85 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] font-mono">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-sky-400 font-semibold shrink-0">{selectedStage.title}:</span>
            <span className="text-slate-300 truncate sm:whitespace-normal">
              {selectedStage.detail}
            </span>
          </div>
          {selectedStage.updatedAt && (
            <span className="text-[10px] text-slate-500 shrink-0">
              {selectedStage.updatedAt.slice(11, 19)} UTC
            </span>
          )}
        </div>

        {runError && (
          <div
            role="alert"
            className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2 font-mono text-xs font-bold text-rose-300">
                <span className="material-symbols-outlined text-[18px]">error</span>
                <span>AI Workflow Failed ({runError.code})</span>
              </div>
              <p className="text-xs text-rose-200 leading-relaxed">{runError.message}</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {runError.retryable && (
                <button
                  type="button"
                  onClick={() => handleGenerateBriefing()}
                  disabled={isRunning}
                  className="px-3.5 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/50 text-rose-100 font-mono text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[15px]">refresh</span>
                  <span>Retry</span>
                </button>
              )}
              {runError.code === "LIVE_MODEL_NOT_CONFIGURED" && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedMode("dry-run");
                    handleGenerateBriefing({ modeOverride: "dry-run" });
                  }}
                  disabled={isRunning}
                  className="px-3.5 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-200 font-mono text-xs font-semibold cursor-pointer"
                >
                  Run Deterministic Dry-Run Instead
                </button>
              )}
            </div>
          </div>
        )}
      </section>

      {/* 3. GLACIER RISK ASSESSMENT BRIEFING (SECTIONS A, B, C, D, E) */}
      {result && resultTierStyle ? (
        <section className="space-y-5">
          {/* SECTION A: CURRENT GLACIER CONDITION (PROMINENT SURVEILLANCE-HUB-MATCHED BANNER) */}
          <article
            className={`rounded-2xl bg-gradient-to-br border p-5 lg:p-6 space-y-5 shadow-2xl ${riskBannerGradient(
              result.currentCondition.riskTier
            )}`}
          >
            {/* Top Row: Prominent Risk Status + Actions */}
            <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 border-b border-slate-800/80 pb-4">
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 font-semibold">
                    A. Current Glacier Condition
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/35 text-[10px] font-mono font-semibold">
                    Exact Match: Surveillance Hub
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold uppercase border ${
                      result.mode === "live-model"
                        ? "bg-sky-500/15 text-sky-300 border-sky-500/35"
                        : "bg-amber-500/15 text-amber-300 border-amber-500/35"
                    }`}
                  >
                    {result.mode === "live-model"
                      ? `Live AI • ${result.provider} (${result.model})`
                      : "Deterministic Dry-Run (Mock LLM)"}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-slate-900/90 text-slate-300 border border-slate-700 text-[10px] font-mono uppercase">
                    {isPreviousBriefing ? "Previously Generated" : "Fresh Run"}
                  </span>
                </div>

                {/* Big Prominent Risk Status Display */}
                <div className="flex flex-wrap items-center gap-3.5">
                  <div
                    className={`px-4 py-2 rounded-xl font-mono text-2xl sm:text-3xl font-extrabold uppercase tracking-wider flex items-center gap-2.5 shadow-lg ${resultTierStyle.badge}`}
                  >
                    <span className={`w-3 h-3 rounded-full ${resultTierStyle.dot}`} />
                    <span>{result.currentCondition.riskTier}</span>
                  </div>
                  <div>
                    <h2 className="font-heading font-bold text-lg sm:text-xl text-white">
                      {result.currentCondition.scopeLabel}
                    </h2>
                    <p className="text-xs font-mono text-slate-400">
                      {result.currentCondition.glacierName} • {result.currentCondition.regionName} •{" "}
                      {result.currentCondition.coords}
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleCopyBriefing}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-mono text-slate-200 flex items-center gap-1.5 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[15px]">
                    {copied ? "check" : "content_copy"}
                  </span>
                  <span>{copied ? "Copied!" : "Copy"}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadBriefing}
                  className="px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs font-mono flex items-center gap-1.5 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[15px]">download</span>
                  <span>Download .MD</span>
                </button>
              </div>
            </div>

            {/* Required Section A Metadata Cells */}
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 font-mono text-xs">
              <div className="p-3 rounded-xl bg-slate-950/85 border border-slate-800 space-y-1">
                <span className="text-[10px] text-slate-500 uppercase block">Glacier &amp; Boundary</span>
                <span className="text-white font-semibold block">
                  {result.currentCondition.glacierName}
                </span>
                <span className="text-[10.5px] text-slate-400 block">
                  BBox: {result.currentCondition.boundingBox}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-slate-950/85 border border-slate-800 space-y-1">
                <span className="text-[10px] text-slate-500 uppercase block">
                  Assessment Generated (UTC)
                </span>
                <span className="text-white font-semibold block">
                  {result.currentCondition.assessmentGeneratedAt.slice(0, 10)}{" "}
                  {result.currentCondition.assessmentGeneratedAt.slice(11, 19)} UTC
                </span>
                <span className="text-[10.5px] text-sky-300 block">
                  Workflow time: {(result.stageDurationsMs.totalMs / 1000).toFixed(2)}s
                </span>
              </div>

              <div className="p-3 rounded-xl bg-slate-950/85 border border-slate-800 space-y-1">
                <span className="text-[10px] text-slate-500 uppercase block">
                  Latest Available Observation
                </span>
                <span className="text-white font-semibold block">
                  {result.currentCondition.latestProcessedObservationDate ?? "Unavailable"}
                </span>
                <span
                  className="text-[10.5px] text-emerald-300 block truncate"
                  title={result.currentCondition.latestProcessedObservationSource}
                >
                  {result.currentCondition.latestProcessedObservationSource}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-slate-950/85 border border-slate-800 space-y-1">
                <span className="text-[10px] text-slate-500 uppercase block">Data Freshness</span>
                <span className="text-amber-300 font-semibold block truncate" title={result.currentCondition.dataFreshnessLabel}>
                  {result.currentCondition.dataFreshnessLabel}
                </span>
                <span
                  className="text-[10.5px] text-slate-400 block truncate"
                  title={result.currentCondition.dataFreshnessDetail}
                >
                  Live CMR: {result.currentCondition.latestCmrAcquisitionDate ?? result.nasaCmrAvailability.status}
                </span>
              </div>
            </div>

            {/* Surveillance Hub 4-Sector Parity Breakdown */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] font-mono">
                <span className="text-slate-400 uppercase font-semibold">
                  Surveillance Hub Monitored Siachen Sectors (Click any sector to re-assess)
                </span>
                <span className="text-slate-400">
                  Source: <code className="text-sky-300">{result.currentCondition.sourceFunction}</code> •{" "}
                  <span className="text-amber-300">
                    {result.currentCondition.riskInputDataType} / {result.currentCondition.provisionalStatus}
                  </span>
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5">
                {result.surveillanceRisk.monitoredSites.map((site) => {
                  const st = RISK_TIER_DEFINITIONS[site.riskTier].styles;
                  const isActiveTarget = result.currentCondition.scopeId === site.id;
                  return (
                    <button
                      key={site.id}
                      type="button"
                      disabled={isRunning}
                      onClick={() => {
                        const target = site.id as SurveillanceScopeId;
                        setScopeId(target);
                        handleGenerateBriefing({ scopeOverride: target });
                      }}
                      className={`p-2.5 rounded-xl bg-slate-950/85 border text-left transition-all cursor-pointer disabled:opacity-50 ${
                        isActiveTarget ? st.borderActive : "border-slate-800 hover:border-slate-600"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-white truncate">
                          {site.name}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[9px] font-mono font-bold uppercase shrink-0 ${st.badge}`}
                        >
                          {site.riskTier}
                        </span>
                      </div>
                      <div className="text-[10px] font-mono text-slate-400 mt-1 flex items-center justify-between gap-2">
                        <span>{site.volumeTrend}</span>
                        <span>{site.displacement}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Scientific Parity & Safety Verification Checks */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 text-[10.5px] font-mono">
              {result.verificationChecks.map((chk) => (
                <div
                  key={chk.id}
                  title={chk.detail}
                  className={`px-2.5 py-2 rounded-lg border flex items-center gap-1.5 ${
                    chk.passed
                      ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-200"
                      : "bg-rose-500/10 border-rose-500/30 text-rose-200"
                  }`}
                >
                  <span className="material-symbols-outlined text-[14px] shrink-0">
                    {chk.passed ? "verified" : "warning"}
                  </span>
                  <span className="truncate">{chk.label}</span>
                </div>
              ))}
            </div>
          </article>

          {/* SECTION B + SECTION C: WHY IN THIS CONDITION & POTENTIAL CONSEQUENCES */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            {/* SECTION B: WHY IS THE GLACIER IN THIS CONDITION? (7 COLS) */}
            <article className="xl:col-span-7 rounded-xl bg-slate-900/75 border border-sky-500/30 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-sky-400 text-[20px]">
                    troubleshoot
                  </span>
                  <h3 className="font-heading font-bold text-base text-white">
                    B. Why Is the Glacier in This Condition?
                  </h3>
                </div>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30">
                  Surveillance Rules + NASA Evidence
                </span>
              </div>

              {/* Compact Indicator Trigger Cards (Directly from evaluateRiskAssessment) */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {result.surveillanceRisk.indicatorBreakdown.map((ind) => {
                  const isUnavail = ind.tier === "UNAVAILABLE";
                  const style = isUnavail
                    ? null
                    : RISK_TIER_DEFINITIONS[ind.tier as RiskTier]?.styles;
                  return (
                    <div
                      key={ind.id}
                      className="p-2.5 rounded-lg bg-slate-950/85 border border-slate-800 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-[9.5px] font-mono text-slate-400 uppercase truncate">
                          {ind.id === "lakeExpansion6mPct"
                            ? "Lake Exp. (6m)"
                            : ind.id === "retreatRateMPerYr"
                            ? "Retreat Rate"
                            : "Thinning Rate"}
                        </span>
                        <span
                          className={`px-1.5 py-0.2 rounded text-[9px] font-mono font-bold uppercase ${
                            style ? style.badge : "bg-slate-800 text-slate-400"
                          }`}
                        >
                          {ind.tier}
                        </span>
                      </div>
                      <div className="font-mono text-sm font-bold text-white">
                        {ind.value === null
                          ? "UNAVAILABLE"
                          : ind.id === "elevationThinningMPerYr"
                          ? `-${ind.value} ${ind.unit}`
                          : ind.id === "lakeExpansion6mPct"
                          ? `+${ind.value}${ind.unit}`
                          : `${ind.value} ${ind.unit}`}
                      </div>
                      <div className="text-[9.5px] font-mono text-amber-300/90 truncate" title={ind.thresholdCrossed}>
                        {result.surveillanceRisk.dataType} • {ind.thresholdCrossed}
                      </div>
                    </div>
                  );
                })}
              </div>

              <FormattedBriefingText text={result.sections.whyInThisCondition} />
            </article>

            {/* SECTION C: POTENTIAL CONSEQUENCES (5 COLS) */}
            <article className="xl:col-span-5 rounded-xl bg-slate-900/75 border border-amber-500/35 p-5 space-y-4 flex flex-col justify-between">
              <div className="space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-amber-400 text-[20px]">
                      warning
                    </span>
                    <h3 className="font-heading font-bold text-base text-white">
                      C. Potential Consequences
                    </h3>
                  </div>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
                    Possibilities • Not Confirmed
                  </span>
                </div>

                <FormattedBriefingText text={result.sections.potentialConsequences} />
              </div>

              <div className="p-3 rounded-lg bg-slate-950/90 border border-amber-500/25 text-[11px] text-amber-200/90 leading-relaxed">
                <strong className="font-mono text-[10px] uppercase text-amber-300 block mb-0.5">
                  Scientific Framing Note
                </strong>
                All consequences above describe potential physical risk pathways that warrant
                monitoring and verification — they are <strong>not</strong> confirmed glacier
                collapses or validated GLOF forecasts.
              </div>
            </article>
          </div>

          {/* SECTION D: AI RECOMMENDATIONS AND PREVENTIVE ACTIONS (PRIORITY FULL-WIDTH CARD) */}
          <article className="rounded-xl bg-gradient-to-br from-emerald-950/30 via-slate-900/85 to-slate-950 border border-emerald-500/40 p-5 lg:p-6 space-y-4 shadow-xl">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <span className="p-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 flex items-center justify-center">
                  <span className="material-symbols-outlined text-[20px]">shield_with_heart</span>
                </span>
                <div>
                  <h3 className="font-heading font-bold text-base sm:text-lg text-white">
                    D. AI Recommendations and Preventive Actions
                  </h3>
                  <p className="text-[11px] font-mono text-emerald-300/90">
                    Evidence-linked actions for glaciologists &amp; authorities to reduce future risk
                  </p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-slate-950/90 border border-slate-700 text-[10px] font-mono text-slate-300 shrink-0">
                Decision-Support Only • No Evacuation Orders
              </span>
            </div>

            <FormattedBriefingText text={result.sections.recommendationsAndActions} />
          </article>

          {/* SECTION E: DATA RELIABILITY AND EVIDENCE */}
          <article className="rounded-xl bg-slate-900/75 border border-slate-800 p-5 lg:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-cyan-400 text-[20px]">
                  fact_check
                </span>
                <h3 className="font-heading font-bold text-base text-white">
                  E. Data Reliability and Evidence
                </h3>
              </div>
              <div className="flex flex-wrap items-center gap-2 font-mono text-[10.5px]">
                <span
                  className={`px-2.5 py-0.5 rounded-full font-bold uppercase border ${
                    result.reliabilityEvidence.confidenceLevel === "High"
                      ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/35"
                      : result.reliabilityEvidence.confidenceLevel === "Moderate"
                      ? "bg-sky-500/15 text-sky-300 border-sky-500/35"
                      : "bg-amber-500/15 text-amber-300 border-amber-500/35"
                  }`}
                >
                  Confidence: {result.reliabilityEvidence.confidenceLevel}
                </span>
                <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800 text-slate-300">
                  {result.auditedRecordCount} NASA Records • CMR {result.nasaCmrAvailability.status}
                </span>
              </div>
            </div>

            {/* Confidence Explanation Banner */}
            <div className="p-3.5 rounded-xl bg-slate-950/85 border border-slate-800 text-xs text-slate-300 leading-relaxed">
              <strong className="text-white font-semibold">Confidence Rationale: </strong>
              {result.reliabilityEvidence.confidenceExplanation}
            </div>

            {/* Structured Reliability Matrix */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
              <div className="p-4 rounded-xl bg-slate-950/75 border border-slate-800 space-y-2.5">
                <h4 className="font-mono text-[11px] uppercase text-emerald-300 font-semibold flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[15px]">satellite_alt</span>
                  NASA Data Sources &amp; Observation Dates
                </h4>
                <ul className="list-disc pl-4 space-y-1 text-slate-300 leading-relaxed">
                  {result.reliabilityEvidence.nasaSourcesUsed.map((src) => (
                    <li key={src}>{src}</li>
                  ))}
                </ul>
                <div className="pt-2 border-t border-slate-800/80 space-y-1 font-mono text-[11px] text-slate-400">
                  {result.reliabilityEvidence.observationDates.map((d) => (
                    <div key={d}>• {d}</div>
                  ))}
                </div>
              </div>

              <div className="p-4 rounded-xl bg-slate-950/75 border border-slate-800 space-y-2.5">
                <h4 className="font-mono text-[11px] uppercase text-sky-300 font-semibold flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[15px]">inventory_2</span>
                  Available Measurements (Verified vs. Synthetic)
                </h4>
                <ul className="list-disc pl-4 space-y-1.5 text-slate-300 leading-relaxed">
                  {result.reliabilityEvidence.availableMeasurements.map((m) => (
                    <li key={m}>{m}</li>
                  ))}
                </ul>
              </div>

              <div className="p-4 rounded-xl bg-slate-950/75 border border-amber-500/25 space-y-2.5">
                <h4 className="font-mono text-[11px] uppercase text-amber-300 font-semibold flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[15px]">help_outline</span>
                  Missing or Disabled Measurements
                </h4>
                <ul className="list-disc pl-4 space-y-1.5 text-slate-300 leading-relaxed">
                  {result.reliabilityEvidence.missingMeasurements.map((m) => (
                    <li key={m}>{m}</li>
                  ))}
                </ul>
              </div>

              <div className="p-4 rounded-xl bg-slate-950/75 border border-slate-800 space-y-2.5">
                <h4 className="font-mono text-[11px] uppercase text-rose-300 font-semibold flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[15px]">report</span>
                  Data Quality Limitations
                </h4>
                <ul className="list-disc pl-4 space-y-1.5 text-slate-300 leading-relaxed">
                  {result.reliabilityEvidence.dataQualityLimitations.map((lim) => (
                    <li key={lim}>{lim}</li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Agent 2 Reliability Narrative + Execution Provenance Footer */}
            <div className="pt-3 border-t border-slate-800 space-y-3">
              <FormattedBriefingText text={result.sections.dataReliabilityAndEvidence} />
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2 pt-2 border-t border-slate-800/80 font-mono text-[10.5px] text-slate-400">
                <div>
                  <span className="text-slate-500 block">MCP Tools</span>
                  <span className="text-sky-300">{result.mcpToolsAccessed.join(", ")}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Derived File Compiled</span>
                  <span className="text-slate-200">
                    {result.datasetGeneratedAt.slice(0, 19).replace("T", " ")} UTC
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">NASA CMR Cross-Check</span>
                  <span className="text-emerald-300">
                    {result.nasaCmrAvailability.status}
                    {result.nasaCmrAvailability.totalHits !== null
                      ? ` (${result.nasaCmrAvailability.totalHits} hits)`
                      : ""}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Agents Executed</span>
                  <span className="text-slate-200">
                    {result.registeredAgents.length} ({(result.stageDurationsMs.totalMs / 1000).toFixed(2)}s)
                  </span>
                </div>
              </div>
            </div>
          </article>

          {/* EXPANDABLE INDIVIDUAL AGENT OUTPUTS */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-mono uppercase text-slate-400 font-semibold">
              Inspect Individual Mastra Agent Outputs
            </h3>

            <div className="rounded-xl bg-slate-900/70 border border-slate-800 overflow-hidden">
              <button
                type="button"
                onClick={() => setShowAuditorOutput((v) => !v)}
                className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-slate-800/40 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <span className="material-symbols-outlined text-sky-400 text-[18px]">
                    fact_check
                  </span>
                  <span className="text-xs sm:text-sm font-semibold text-white">
                    Agent 1: Siachen Telemetry Auditor Output
                  </span>
                  <span className="text-[10px] font-mono text-slate-400">
                    ({(result.stageDurationsMs.telemetryAuditorMs / 1000).toFixed(2)}s)
                  </span>
                </div>
                <span className="text-xs font-mono text-sky-400">
                  {showAuditorOutput ? "Hide ▲" : "Expand ▼"}
                </span>
              </button>
              {showAuditorOutput && (
                <div className="px-5 py-4 border-t border-slate-800 bg-slate-950/60">
                  <FormattedBriefingText text={result.auditorNotes} />
                </div>
              )}
            </div>

            <div className="rounded-xl bg-slate-900/70 border border-slate-800 overflow-hidden">
              <button
                type="button"
                onClick={() => setShowAnalystOutput((v) => !v)}
                className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-slate-800/40 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <span className="material-symbols-outlined text-purple-400 text-[18px]">
                    psychology
                  </span>
                  <span className="text-xs sm:text-sm font-semibold text-white">
                    Agent 2: Siachen Cryosphere Risk Analyst Raw Draft
                  </span>
                  <span className="text-[10px] font-mono text-slate-400">
                    ({(result.stageDurationsMs.cryosphereRiskAnalystMs / 1000).toFixed(2)}s)
                  </span>
                </div>
                <span className="text-xs font-mono text-sky-400">
                  {showAnalystOutput ? "Hide ▲" : "Expand ▼"}
                </span>
              </button>
              {showAnalystOutput && (
                <div className="px-5 py-4 border-t border-slate-800 bg-slate-950/60">
                  <FormattedBriefingText text={result.analystDraft} />
                </div>
              )}
            </div>
          </div>
        </section>
      ) : (
        <section className="rounded-xl bg-slate-900/50 border border-dashed border-slate-800 p-8 text-center space-y-3">
          <span className="material-symbols-outlined text-sky-400 text-[34px]">neurology</span>
          <h2 className="font-heading font-semibold text-base text-white">
            Generate a Siachen Glacier Risk Assessment &amp; Recommendation Briefing
          </h2>
          <p className="text-xs text-slate-400 max-w-xl mx-auto leading-relaxed">
            Click <strong className="text-white">Generate AI Briefing</strong> above to audit
            Siachen&apos;s NASA Landsat HLSL30 &amp; ICESat-2 ATL06 observations, sync with the
            Surveillance Hub&apos;s exact risk tier, explain why the glacier holds its condition,
            and review actionable preventive recommendations.
          </p>
        </section>
      )}

      {/* 4. TWO-AGENT ARCHITECTURE & GLACIER SUPPORT REGISTRY */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-7 grid grid-cols-1 md:grid-cols-2 gap-4">
          {(statusInfo?.registeredAgents ?? []).map((agent, index) => {
            const liveStage = index === 0 ? auditorStage : analystStage;
            return (
              <div
                key={agent.id}
                className="rounded-xl bg-slate-900/70 border border-slate-800 p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`p-1.5 rounded-lg border ${
                          index === 0
                            ? "bg-sky-500/15 border-sky-500/30 text-sky-300"
                            : "bg-purple-500/15 border-purple-500/30 text-purple-300"
                        }`}
                      >
                        <span className="material-symbols-outlined text-[17px]">
                          {index === 0 ? "fact_check" : "psychology"}
                        </span>
                      </span>
                      <div>
                        <h3 className="font-heading font-semibold text-sm text-white">
                          {agent.name}
                        </h3>
                        <span className="text-[10px] font-mono text-slate-400">
                          Agent {index + 1} • {agent.role}
                        </span>
                      </div>
                    </div>
                    {liveStage && (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[9px] font-mono uppercase border ${stageBadgeClasses(
                          liveStage.status
                        )}`}
                      >
                        {liveStage.status}
                      </span>
                    )}
                  </div>

                  <ul className="space-y-1.5 text-xs text-slate-300 list-disc pl-4 leading-relaxed">
                    {agent.responsibilities.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>

                <div className="pt-2 border-t border-slate-800 text-[10px] font-mono text-slate-500 flex items-center justify-between">
                  <span>{agent.id}</span>
                  <span>{index === 0 ? "MCP Scientific Tools" : "Surveillance Hub + Audit"}</span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Multi-Glacier Extensibility Registry (Honest Scope) */}
        <div className="xl:col-span-5 rounded-xl bg-slate-900/70 border border-slate-800 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-emerald-400 text-[18px]">
                public
              </span>
              <h3 className="font-heading font-semibold text-sm text-white">
                Glacier AI Dataset Support Registry
              </h3>
            </div>
            <span className="text-[10px] font-mono text-slate-400">1 Active / 4 Extensible</span>
          </div>

          <div className="space-y-2">
            {(statusInfo?.glacierRegistry ?? []).map((g) => (
              <div
                key={g.glacierId}
                className="p-2.5 rounded-lg bg-slate-950/80 border border-slate-800 flex items-start justify-between gap-2 text-[11px]"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-white truncate">{g.name}</div>
                  <div className="font-mono text-[10px] text-slate-400">
                    {g.region} • BBox {g.boundingBox}
                  </div>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-[9px] font-mono uppercase font-semibold shrink-0 border ${
                    g.supportedForAi
                      ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/35"
                      : "bg-slate-900 text-slate-400 border-slate-700"
                  }`}
                >
                  {g.supportedForAi ? "Verified Dataset" : "Metadata Only"}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
