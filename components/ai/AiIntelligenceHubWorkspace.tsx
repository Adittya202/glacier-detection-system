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
import type {
  AiBriefingResult,
  AiBriefingStatusResponse,
  BriefingStreamEvent,
  StageStatus,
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
    title: "NASA Satellite Data",
    shortTitle: "NASA Data",
    subtitle: "HLSL30 GeoTIFF + ATL06 HDF5 + Live CMR",
    icon: "satellite_alt",
    status: "pending",
    detail: "Waiting to read audited Siachen dataset and live NASA CMR catalog.",
  },
  {
    id: "mcp_retrieval",
    title: "MCP Scientific Data Retrieval",
    shortTitle: "MCP Tools",
    subtitle: "3 read-only JSON-RPC MCP tools",
    icon: "hub",
    status: "pending",
    detail: "Waiting to invoke get_siachen_dataset_status, get_siachen_derived_records, and search_nasa_cmr_granules.",
  },
  {
    id: "telemetry_auditor",
    title: "Telemetry Auditor Agent",
    shortTitle: "Telemetry Auditor",
    subtitle: "Mastra Agent #1 • Quality & Caveat Audit",
    icon: "fact_check",
    status: "pending",
    detail: "Waiting for MCP observations to audit data quality, cloud cover, and metadata boundaries.",
  },
  {
    id: "risk_analyst",
    title: "Cryosphere Risk Analyst Agent",
    shortTitle: "Risk Analyst",
    subtitle: "Mastra Agent #2 • Scientific Synthesis",
    icon: "psychology",
    status: "pending",
    detail: "Waiting for audited telemetry notes to synthesize a bounded 7-section briefing.",
  },
  {
    id: "ai_briefing",
    title: "AI Scientific Briefing",
    shortTitle: "AI Briefing",
    subtitle: "Verified Report & Caveat Enforcement",
    icon: "summarize",
    status: "pending",
    detail: "Waiting to assemble verified briefing sections and safety boundaries.",
  },
];

const LAST_BRIEFING_STORAGE_KEY = "gmews_last_ai_briefing_v1";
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

/** Safe lightweight Markdown renderer (paragraphs, bullets, numbered lists, inline bold/code). Zero raw JSON. */
function FormattedBriefingText({ text }: { text: string }) {
  const lines = text.split(/\r?\n/);
  const blocks: React.ReactNode[] = [];
  let listItems: string[] = [];
  let listType: "ul" | "ol" | null = null;

  const renderInline = (line: string, keyPrefix: string) => {
    const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
    return parts.map((part, idx) => {
      if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
        return (
          <strong key={`${keyPrefix}-${idx}`} className="font-semibold text-white">
            {part.slice(2, -2)}
          </strong>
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
        <ol key={`ol-${keyIdx}`} className="list-decimal pl-5 space-y-1.5 text-slate-300">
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
        <h4 key={`h-${idx}`} className="font-heading font-semibold text-sm text-sky-300 pt-1">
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

  return [
    "# GMEWS AI Intelligence Hub — Siachen Cryosphere Scientific Briefing",
    "",
    `- **Execution Mode:** ${modeLabel}${isPrevious ? " [Previously Generated]" : " [Fresh Run]"}`,
    `- **Workflow ID:** ${result.workflowId}`,
    `- **Run ID:** ${result.runId}`,
    `- **Generated At (UTC):** ${result.generatedAt}`,
    `- **Derived Dataset Generated At (UTC):** ${result.datasetGeneratedAt}`,
    `- **Registered Agents (${result.registeredAgents.length}):** ${result.registeredAgents.join(", ")}`,
    `- **MCP Tools Accessed:** ${result.mcpToolsAccessed.join(", ")} (${result.mcpTransport})`,
    `- **Derived Records Analyzed:** ${result.auditedRecordCount}`,
    `- **NASA CMR Catalog Status:** ${result.nasaCmrAvailability.status} (${result.nasaCmrAvailability.dataset}${
      result.nasaCmrAvailability.totalHits !== null
        ? `, ${result.nasaCmrAvailability.totalHits} hits`
        : ""
    })`,
    "",
    "---",
    "",
    "## 1. Executive Summary",
    result.sections.executiveSummary,
    "",
    "## 2. Satellite Observations",
    result.sections.satelliteObservations,
    "",
    "## 3. Significant Findings",
    result.sections.significantFindings,
    "",
    "## 4. Data Quality and Limitations",
    result.sections.dataQualityAndLimitations,
    "",
    "## 5. Scientific Interpretation",
    result.sections.scientificInterpretation,
    "",
    "## 6. Recommendations for Further Investigation",
    result.sections.recommendations,
    "",
    "## 7. Data Provenance",
    result.sections.dataProvenance,
    "",
    "---",
    "",
    "## Agent Audit Appendix",
    "",
    "### Telemetry Auditor Agent Output",
    result.auditorNotes,
    "",
    "### Cryosphere Risk Analyst Agent Output",
    result.analystDraft,
    "",
    "> **Scientific & Safety Notice:** This briefing interprets bounded NASA Earth observation evidence. It does not invent measurements, forecast unvalidated floods, or issue operational civil evacuation warnings.",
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

export default function AiIntelligenceHubWorkspace() {
  const today = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const defaultStart = useMemo(() => `${today.slice(0, 4)}-01-01`, [today]);

  const [statusInfo, setStatusInfo] = useState<AiBriefingStatusResponse | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [statusError, setStatusError] = useState<string | null>(null);

  // Query parameters
  const [startDate, setStartDate] = useState(defaultStart);
  const [endDate, setEndDate] = useState(today);
  const [recordYear, setRecordYear] = useState<string>("all");
  const [cmrDataset, setCmrDataset] = useState<"atl06" | "hlsl30" | "atl08" | "mod10a1">("atl06");
  const [selectedMode, setSelectedMode] = useState<"live" | "dry-run">("live");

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
      if (parsed && parsed.ok && parsed.sections && parsed.generatedAt) {
        return parsed;
      }
    } catch {
      // Ignore malformed stored briefing
    }
    return null;
  }, [rawSavedBriefing]);
  const result = freshResult ?? savedResult;
  const isPreviousBriefing = freshResult === null && savedResult !== null;
  const [copied, setCopied] = useState(false);
  const [showAuditorOutput, setShowAuditorOutput] = useState(false);
  const [showAnalystOutput, setShowAnalystOutput] = useState(false);

  const abortRef = useRef<AbortController | null>(null);

  // Load real backend status & any previously saved briefing in browser sessionStorage
  useEffect(() => {
    let cancelled = false;
    fetch("/api/ai/briefing", { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok) {
          setStatusError(data?.error || `Status check failed (HTTP ${res.status}).`);
          return;
        }
        const typed = data as AiBriefingStatusResponse;
        setStatusInfo(typed);
        setSelectedMode(typed.defaultMode);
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
    async (modeOverride?: "live" | "dry-run") => {
      const modeToRun = modeOverride ?? selectedMode;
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
            startDate,
            endDate,
            recordYear: recordYear === "all" ? undefined : Number(recordYear),
            cmrDataset,
            mode: modeToRun,
            stream: true,
          }),
        });

        // Pre-stream validation / auth / rate-limit / unconfigured errors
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
    [selectedMode, startDate, endDate, recordYear, cmrDataset, updateStage]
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
      // Fallback ignored if clipboard blocked
    }
  };

  const handleDownloadBriefing = () => {
    if (!result) return;
    const md = buildDownloadableMarkdown(result, isPreviousBriefing);
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `GMEWS-AI-Siachen-Briefing-${result.generatedAt.slice(0, 10)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const selectedStage = useMemo(
    () => stages.find((s) => s.id === selectedStageId) ?? stages[0],
    [stages, selectedStageId]
  );

  const auditorStage = stages.find((s) => s.id === "telemetry_auditor");
  const analystStage = stages.find((s) => s.id === "risk_analyst");

  return (
    <div className="flex-1 flex flex-col h-[calc(100vh-52px)] overflow-y-auto bg-[#080c14] text-slate-200 p-4 lg:p-6 space-y-6">
      {/* 1. HERO HEADER & PLAIN-LANGUAGE AI EXPLANATION */}
      <section className="rounded-xl bg-gradient-to-br from-slate-900/90 via-slate-900/75 to-sky-950/35 border border-slate-800 p-5 lg:p-6 shadow-xl space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-start justify-between gap-4">
          <div className="space-y-2 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="p-1.5 rounded-lg bg-sky-500/15 border border-sky-500/35 text-sky-300 flex items-center justify-center">
                <span className="material-symbols-outlined text-[20px]">auto_awesome</span>
              </span>
              <h1 className="font-heading font-bold text-xl text-white tracking-tight">
                AI Intelligence Hub
              </h1>
              <span className="px-2 py-0.5 rounded-full bg-purple-500/15 text-purple-300 border border-purple-500/35 text-[10px] font-mono uppercase font-semibold">
                Mastra + MCP Multi-Agent Workflow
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
                    : "Server AI Key Not Set • Dry-Run Available"}
                </span>
              )}
            </div>

            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Instead of a generic chatbot that guesses numbers, GMEWS runs a{" "}
              <strong className="text-white">two-agent scientific workflow</strong> built with{" "}
              <strong className="text-sky-300">Mastra</strong>,{" "}
              <strong className="text-sky-300">Google Gemini</strong>, and our custom read-only{" "}
              <strong className="text-emerald-300">Model Context Protocol (MCP)</strong> server. First,
              our MCP tools pull audited NASA Landsat &amp; ICESat-2 measurements plus live NASA CMR
              catalog metadata for Siachen Glacier. Next, the{" "}
              <strong className="text-white">Telemetry Auditor Agent</strong> verifies data quality
              and cloud/altimetry caveats, and hands its findings to the{" "}
              <strong className="text-white">Cryosphere Risk Analyst Agent</strong> to produce a
              structured, evidence-bounded scientific briefing.
            </p>
          </div>

          {/* Primary Action & Quick Links */}
          <div className="flex flex-col sm:flex-row xl:flex-col items-stretch sm:items-center xl:items-end gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => handleGenerateBriefing()}
              disabled={isRunning || statusLoading}
              className="px-5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 disabled:cursor-not-allowed text-slate-950 font-heading font-bold text-sm flex items-center justify-center gap-2 transition-all shadow-[0_0_24px_rgba(14,165,233,0.3)] cursor-pointer"
            >
              <span
                className={`material-symbols-outlined text-[19px] ${isRunning ? "animate-spin" : ""}`}
              >
                {isRunning ? "progress_activity" : "neurology"}
              </span>
              <span>
                {isRunning
                  ? "Running Multi-Agent Workflow..."
                  : selectedMode === "live"
                  ? "Generate AI Briefing"
                  : "Generate Dry-Run Briefing"}
              </span>
            </button>

            <div className="flex items-center gap-2 text-[11px] font-mono">
              <Link
                href="/time-series"
                className="px-2.5 py-1 rounded-lg bg-slate-950/80 hover:bg-slate-800 border border-slate-800 text-slate-300 transition-colors"
              >
                Inspect Raw NASA Data
              </Link>
              <Link
                href="/observations"
                className="px-2.5 py-1 rounded-lg bg-slate-950/80 hover:bg-slate-800 border border-slate-800 text-slate-300 transition-colors"
              >
                Live CMR Explorer
              </Link>
            </div>
          </div>
        </div>

        {/* Execution Configuration Controls */}
        <div className="pt-4 border-t border-slate-800/80 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs font-mono">
          <label className="space-y-1">
            <span className="text-[10px] text-slate-400 uppercase block">Execution Mode</span>
            <select
              aria-label="AI Execution Mode"
              value={selectedMode}
              onChange={(e) => setSelectedMode(e.target.value as "live" | "dry-run")}
              disabled={isRunning}
              className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-100 focus:outline-none focus:border-sky-500"
            >
              <option value="live">
                Live AI ({statusInfo?.liveAiConfigured ? statusInfo.provider : "Requires GOOGLE_API_KEY"})
              </option>
              <option value="dry-run">Deterministic Dry-Run (Mock LLM, Real NASA Data)</option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-[10px] text-slate-400 uppercase block">Derived Records Filter</span>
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
            <span className="text-[10px] text-slate-400 uppercase block">Live NASA CMR Check</span>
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

        {statusInfo && !statusInfo.liveAiConfigured && (
          <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-start gap-2">
              <span className="material-symbols-outlined text-[17px] text-amber-300 shrink-0 mt-0.5">
                key_off
              </span>
              <span>
                <strong>Live Google Gemini key not configured on this server.</strong> Set{" "}
                <code className="font-mono text-white">GOOGLE_API_KEY</code> (or{" "}
                <code className="font-mono text-white">GEMINI_API_KEY</code>) in{" "}
                <code className="font-mono text-white">.env.local</code> or Vercel Environment
                Variables to enable live Gemini runs. You can still run the{" "}
                <strong>Deterministic Dry-Run</strong> mode right now using real NASA-derived
                records and live CMR checks.
              </span>
            </div>
            {selectedMode === "live" && (
              <button
                type="button"
                onClick={() => {
                  setSelectedMode("dry-run");
                  handleGenerateBriefing("dry-run");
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

      {/* 2. INTERACTIVE LIVE WORKFLOW VISUALIZATION (REAL BACKEND EVENTS ONLY) */}
      <section className="rounded-xl bg-slate-900/70 border border-slate-800 p-5 space-y-4 shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-sky-400 text-[19px]">account_tree</span>
            <h2 className="font-heading font-semibold text-sm sm:text-base text-white">
              Live Multi-Agent Pipeline Execution
            </h2>
          </div>
          <span className="text-[11px] font-mono text-slate-400">
            Status reflects real streamed backend events — never simulated
          </span>
        </div>

        {/* 5-Stage Interactive Flow Diagram */}
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-3 items-stretch">
          {stages.map((stage, idx) => (
            <div key={stage.id} className="relative flex flex-col lg:flex-row items-stretch gap-2">
              <button
                type="button"
                onClick={() => setSelectedStageId(stage.id)}
                className={`flex-1 text-left p-3.5 rounded-xl border transition-all flex flex-col justify-between gap-2.5 cursor-pointer ${stageCardClasses(
                  stage.status,
                  selectedStageId === stage.id
                )}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono text-slate-500">0{idx + 1}</span>
                    <span
                      className={`material-symbols-outlined text-[18px] ${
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
                    className={`px-2 py-0.5 rounded-full text-[9.5px] font-mono uppercase font-semibold border ${stageBadgeClasses(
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

                <div className="text-[10px] font-mono text-slate-400 pt-2 border-t border-slate-800/80 flex items-center justify-between gap-2">
                  <span className="truncate">{stage.detail}</span>
                  {typeof stage.durationMs === "number" && stage.durationMs > 0 && (
                    <span className="text-emerald-300 shrink-0">
                      {(stage.durationMs / 1000).toFixed(2)}s
                    </span>
                  )}
                </div>
              </button>

              {idx < stages.length - 1 && (
                <div className="hidden lg:flex items-center justify-center text-slate-600 shrink-0 -mx-1">
                  <span
                    className={`material-symbols-outlined text-[18px] ${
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

        {/* Selected Stage Live Event Detail Strip */}
        <div className="p-3 rounded-lg bg-slate-950/85 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs font-mono">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-sky-400 font-semibold shrink-0">{selectedStage.title}:</span>
            <span className="text-slate-300 truncate sm:whitespace-normal">
              {selectedStage.detail}
            </span>
          </div>
          {selectedStage.updatedAt && (
            <span className="text-[10px] text-slate-500 shrink-0">
              Updated {selectedStage.updatedAt.slice(11, 19)} UTC
            </span>
          )}
        </div>

        {/* Real Error Banner with Retry (Never Silently Substitutes Mock AI) */}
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
                    handleGenerateBriefing("dry-run");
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

      {/* 3. TWO AI AGENTS & SCIENTIFIC DATA PROVENANCE */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Two Specialized Agents */}
        <div className="xl:col-span-7 grid grid-cols-1 md:grid-cols-2 gap-4">
          {(statusInfo?.registeredAgents ?? [
            {
              id: "siachen-telemetry-auditor",
              name: "Siachen Telemetry Auditor",
              role: "Evidence Verification & Data Quality Auditor",
              responsibilities: [
                "Audits NASA-derived Landsat HLSL30 GeoTIFF epochs and ICESat-2 ATL06 tracks retrieved via MCP.",
                "Distinguishes public NASA CMR catalog availability from downloaded/processed science files.",
                "Preserves thinning-rate and cloud-coverage caveats verbatim.",
              ],
            },
            {
              id: "siachen-cryosphere-risk-analyst",
              name: "Siachen Cryosphere Risk Analyst",
              role: "Scientific Synthesis & Bounded Briefing Author",
              responsibilities: [
                "Synthesizes audited findings into 7 readable scientific sections.",
                "Enforces exact WGS84 bounding-box and EPSG:32643 dataset boundaries.",
                "Never fabricates measurements, flood predictions, or unvalidated evacuation orders.",
              ],
            },
          ]).map((agent, index) => {
            const liveStage = index === 0 ? auditorStage : analystStage;
            return (
              <div
                key={agent.id}
                className="rounded-xl bg-slate-900/70 border border-slate-800 p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`p-1.5 rounded-lg border ${
                          index === 0
                            ? "bg-sky-500/15 border-sky-500/30 text-sky-300"
                            : "bg-purple-500/15 border-purple-500/30 text-purple-300"
                        }`}
                      >
                        <span className="material-symbols-outlined text-[18px]">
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

                <div className="pt-2.5 border-t border-slate-800 text-[10px] font-mono text-slate-500 flex items-center justify-between">
                  <span>ID: {agent.id}</span>
                  <span>{index === 0 ? "MCP Tools Bound" : "Receives Audited Evidence"}</span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Scientific Data Sources & MCP Provenance */}
        <div className="xl:col-span-5 rounded-xl bg-slate-900/70 border border-slate-800 p-4 space-y-3 flex flex-col justify-between">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-emerald-400 text-[18px]">
                  verified
                </span>
                <h3 className="font-heading font-semibold text-sm text-white">
                  Scientific Sources &amp; MCP Boundary
                </h3>
              </div>
              <span
                className={`px-2 py-0.5 rounded text-[9.5px] font-mono uppercase ${
                  statusInfo?.datasetStatus.available
                    ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                    : "bg-amber-500/15 text-amber-300 border border-amber-500/30"
                }`}
              >
                {statusInfo?.datasetStatus.available ? "Dataset Ready" : "Checking"}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 font-mono text-[11px]">
              <div className="p-2.5 rounded-lg bg-slate-950/80 border border-slate-800">
                <span className="text-[9px] text-slate-500 uppercase block">Derived File</span>
                <span className="text-sky-300 truncate block">
                  {statusInfo?.datasetStatus.sourceFile ?? "data/nasa-derived-siachen.json"}
                </span>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-950/80 border border-slate-800">
                <span className="text-[9px] text-slate-500 uppercase block">Audited Records</span>
                <span className="text-white">
                  {statusInfo?.datasetStatus.landsatEpochs ?? 6} HLSL30 •{" "}
                  {statusInfo?.datasetStatus.icesat2Tracks ?? 3} ATL06
                </span>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-950/80 border border-slate-800 col-span-2">
                <span className="text-[9px] text-slate-500 uppercase block">
                  Fixed Spatial Boundary &amp; CRS
                </span>
                <span className="text-slate-200 text-[10.5px]">
                  {statusInfo?.datasetStatus.boundingBox ?? "76.75,35.15,77.45,35.75"} •{" "}
                  {statusInfo?.datasetStatus.crs ?? "EPSG:32643 (WGS84 / UTM 43N)"}
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-[10px] font-mono text-slate-400 uppercase block">
                Read-Only MCP Tools Exposed
              </span>
              <div className="flex flex-wrap gap-1.5">
                {(statusInfo?.mcpTools ?? []).map((t) => (
                  <span
                    key={t.name}
                    title={t.purpose}
                    className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800 text-[10px] font-mono text-sky-300"
                  >
                    {t.name}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/25 text-[11px] text-amber-200 leading-relaxed">
            <strong className="font-mono text-[10px] text-amber-300 uppercase block">
              Active Scientific Guardrail
            </strong>
            Thinning rate (<code className="font-mono">dh/dt</code>) remains{" "}
            <code className="font-mono text-white">
              {statusInfo?.datasetStatus.thinningRateStatus ??
                "DISABLED_NO_SLOPE_COREGISTRATION_OR_REF_DEM"}
            </code>{" "}
            and synthetic site scenarios are strictly excluded from AI MCP reads.
          </div>
        </div>
      </section>

      {/* 4. GENERATED BRIEFING OUTPUT + AUTHENTIC EXECUTION EVIDENCE */}
      {result ? (
        <section className="space-y-5">
          {/* Authentic Execution Mode Banner & Actions */}
          <div
            className={`rounded-xl border p-4 lg:p-5 space-y-4 shadow-xl ${
              result.mode === "live-model"
                ? "bg-slate-900/80 border-emerald-500/40"
                : "bg-slate-900/80 border-amber-500/40"
            }`}
          >
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-800 pb-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase border ${
                      result.mode === "live-model"
                        ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
                        : "bg-amber-500/20 text-amber-300 border-amber-500/40"
                    }`}
                  >
                    {result.mode === "live-model"
                      ? `LIVE AI RESULT • ${result.provider}`
                      : "DETERMINISTIC DRY-RUN • MOCK MODEL (NOT LIVE AI)"}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-mono uppercase border ${
                      isPreviousBriefing
                        ? "bg-slate-800 text-slate-300 border-slate-700"
                        : "bg-sky-500/15 text-sky-300 border-sky-500/35"
                    }`}
                  >
                    {isPreviousBriefing
                      ? "Previously Generated (Session Cache)"
                      : "Freshly Generated"}
                  </span>
                </div>
                <h2 className="font-heading font-bold text-lg text-white">
                  Siachen Glacier AI Scientific Intelligence Briefing
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyBriefing}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-mono text-slate-200 flex items-center gap-1.5 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[15px]">
                    {copied ? "check" : "content_copy"}
                  </span>
                  <span>{copied ? "Copied!" : "Copy Briefing"}</span>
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

            {/* Authentic AI Execution Evidence Strip (All 7 Required Fields) */}
            <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-2.5 font-mono text-[11px]">
              <div className="p-2.5 rounded-lg bg-slate-950/85 border border-slate-800">
                <span className="text-[9px] text-slate-500 uppercase block">Provider &amp; Model</span>
                <span className="text-white font-semibold block truncate" title={`${result.provider} (${result.model})`}>
                  {result.provider}
                </span>
                <span className="text-[10px] text-sky-300 block truncate">{result.model}</span>
              </div>

              <div className="p-2.5 rounded-lg bg-slate-950/85 border border-slate-800">
                <span className="text-[9px] text-slate-500 uppercase block">Execution Mode</span>
                <span
                  className={`font-semibold block ${
                    result.mode === "live-model" ? "text-emerald-300" : "text-amber-300"
                  }`}
                >
                  {result.mode === "live-model" ? "Live Model" : "Dry-Run"}
                </span>
                <span className="text-[10px] text-slate-400">
                  {(result.stageDurationsMs.totalMs / 1000).toFixed(2)}s total
                </span>
              </div>

              <div className="p-2.5 rounded-lg bg-slate-950/85 border border-slate-800">
                <span className="text-[9px] text-slate-500 uppercase block">Registered Agents</span>
                <span className="text-white font-semibold block">
                  {result.registeredAgents.length} Agents
                </span>
                <span className="text-[10px] text-slate-400 truncate block">
                  Auditor → Analyst
                </span>
              </div>

              <div className="p-2.5 rounded-lg bg-slate-950/85 border border-slate-800">
                <span className="text-[9px] text-slate-500 uppercase block">MCP Tools Accessed</span>
                <span className="text-emerald-300 font-semibold block">
                  {result.mcpToolsAccessed.length} Tools
                </span>
                <span className="text-[10px] text-slate-400 truncate block" title={result.mcpToolsAccessed.join(", ")}>
                  {result.mcpTransport}
                </span>
              </div>

              <div className="p-2.5 rounded-lg bg-slate-950/85 border border-slate-800">
                <span className="text-[9px] text-slate-500 uppercase block">Records Analyzed</span>
                <span className="text-sky-300 font-semibold block">
                  {result.auditedRecordCount} Records
                </span>
                <span className="text-[10px] text-slate-400">HLSL30 + ATL06</span>
              </div>

              <div className="p-2.5 rounded-lg bg-slate-950/85 border border-slate-800">
                <span className="text-[9px] text-slate-500 uppercase block">NASA CMR Catalog</span>
                <span
                  className={`font-semibold block ${
                    result.nasaCmrAvailability.status === "LIVE"
                      ? "text-emerald-300"
                      : result.nasaCmrAvailability.status === "NO_MATCHES"
                      ? "text-sky-300"
                      : "text-amber-300"
                  }`}
                >
                  {result.nasaCmrAvailability.status}
                </span>
                <span className="text-[10px] text-slate-400 truncate block">
                  {result.nasaCmrAvailability.totalHits !== null
                    ? `${result.nasaCmrAvailability.totalHits} hits (${result.nasaCmrAvailability.dataset})`
                    : result.nasaCmrAvailability.dataset}
                </span>
              </div>

              <div className="p-2.5 rounded-lg bg-slate-950/85 border border-slate-800">
                <span className="text-[9px] text-slate-500 uppercase block">Generated (UTC)</span>
                <span className="text-white font-semibold block">
                  {result.generatedAt.slice(0, 10)}
                </span>
                <span className="text-[10px] text-slate-400">
                  {result.generatedAt.slice(11, 19)} UTC
                </span>
              </div>
            </div>

            {/* Scientific Integrity Verification Badges */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-[11px] font-mono">
              {result.verificationChecks.map((chk) => (
                <div
                  key={chk.id}
                  title={chk.detail}
                  className={`px-3 py-2 rounded-lg border flex items-center gap-2 ${
                    chk.passed
                      ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-200"
                      : "bg-rose-500/10 border-rose-500/30 text-rose-200"
                  }`}
                >
                  <span className="material-symbols-outlined text-[15px] shrink-0">
                    {chk.passed ? "verified" : "warning"}
                  </span>
                  <span className="truncate">{chk.label}</span>
                </div>
              ))}
            </div>
          </div>

          {/* 7 Structured Readable Report Sections (Zero Raw JSON) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* 1. Executive Summary (Full Width) */}
            <article className="lg:col-span-2 rounded-xl bg-slate-900/75 border border-sky-500/30 p-5 space-y-2.5">
              <div className="flex items-center gap-2 border-b border-slate-800 pb-2.5">
                <span className="material-symbols-outlined text-sky-400 text-[19px]">
                  description
                </span>
                <h3 className="font-heading font-semibold text-base text-white">
                  1. Executive Summary
                </h3>
              </div>
              <FormattedBriefingText text={result.sections.executiveSummary} />
            </article>

            {/* 2. Satellite Observations */}
            <article className="rounded-xl bg-slate-900/75 border border-slate-800 p-5 space-y-2.5">
              <div className="flex items-center gap-2 border-b border-slate-800 pb-2.5">
                <span className="material-symbols-outlined text-emerald-400 text-[19px]">
                  satellite_alt
                </span>
                <h3 className="font-heading font-semibold text-base text-white">
                  2. Satellite Observations
                </h3>
              </div>
              <FormattedBriefingText text={result.sections.satelliteObservations} />
            </article>

            {/* 3. Significant Findings */}
            <article className="rounded-xl bg-slate-900/75 border border-slate-800 p-5 space-y-2.5">
              <div className="flex items-center gap-2 border-b border-slate-800 pb-2.5">
                <span className="material-symbols-outlined text-cyan-400 text-[19px]">
                  insights
                </span>
                <h3 className="font-heading font-semibold text-base text-white">
                  3. Significant Findings
                </h3>
              </div>
              <FormattedBriefingText text={result.sections.significantFindings} />
            </article>

            {/* 4. Data Quality and Limitations */}
            <article className="rounded-xl bg-slate-900/75 border border-amber-500/35 p-5 space-y-2.5">
              <div className="flex items-center gap-2 border-b border-slate-800 pb-2.5">
                <span className="material-symbols-outlined text-amber-400 text-[19px]">
                  warning
                </span>
                <h3 className="font-heading font-semibold text-base text-white">
                  4. Data Quality and Limitations
                </h3>
              </div>
              <FormattedBriefingText text={result.sections.dataQualityAndLimitations} />
            </article>

            {/* 5. Scientific Interpretation */}
            <article className="rounded-xl bg-slate-900/75 border border-slate-800 p-5 space-y-2.5">
              <div className="flex items-center gap-2 border-b border-slate-800 pb-2.5">
                <span className="material-symbols-outlined text-purple-400 text-[19px]">
                  science
                </span>
                <h3 className="font-heading font-semibold text-base text-white">
                  5. Scientific Interpretation
                </h3>
              </div>
              <FormattedBriefingText text={result.sections.scientificInterpretation} />
            </article>

            {/* 6. Recommendations for Further Investigation */}
            <article className="rounded-xl bg-slate-900/75 border border-slate-800 p-5 space-y-2.5">
              <div className="flex items-center gap-2 border-b border-slate-800 pb-2.5">
                <span className="material-symbols-outlined text-sky-400 text-[19px]">
                  checklist
                </span>
                <h3 className="font-heading font-semibold text-base text-white">
                  6. Recommendations for Further Investigation
                </h3>
              </div>
              <FormattedBriefingText text={result.sections.recommendations} />
            </article>

            {/* 7. Data Provenance */}
            <article className="rounded-xl bg-slate-900/75 border border-slate-800 p-5 space-y-2.5">
              <div className="flex items-center gap-2 border-b border-slate-800 pb-2.5">
                <span className="material-symbols-outlined text-emerald-400 text-[19px]">
                  verified_user
                </span>
                <h3 className="font-heading font-semibold text-base text-white">
                  7. Data Provenance
                </h3>
              </div>
              <FormattedBriefingText text={result.sections.dataProvenance} />
              <div className="pt-2 border-t border-slate-800 text-[10.5px] font-mono text-slate-400 space-y-1">
                <div>Tools Accessed: {result.mcpToolsAccessed.join(" • ")}</div>
                <div>
                  Dataset Generated: {result.datasetGeneratedAt.slice(0, 19).replace("T", " ")} UTC
                </div>
                {result.nasaCmrAvailability.granuleIds.length > 0 && (
                  <div className="truncate" title={result.nasaCmrAvailability.granuleIds.join(", ")}>
                    Sample CMR Granules: {result.nasaCmrAvailability.granuleIds.slice(0, 3).join(", ")}
                  </div>
                )}
              </div>
            </article>
          </div>

          {/* Expandable Individual Agent Outputs */}
          <div className="space-y-3">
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
            Ready to Run the Multi-Agent Scientific Workflow
          </h2>
          <p className="text-xs text-slate-400 max-w-xl mx-auto leading-relaxed">
            Click <strong className="text-white">Generate AI Briefing</strong> above to execute the
            MCP scientific retrieval tools, Telemetry Auditor Agent, and Cryosphere Risk Analyst Agent
            live against Siachen Glacier&apos;s NASA-derived observations and public CMR catalog.
          </p>
        </section>
      )}
    </div>
  );
}
