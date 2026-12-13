"use client";

import React, { useState, useMemo, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  MONITORED_SITES,
  RISK_TIER_DEFINITIONS,
  evaluateRiskAssessment,
  type MonitoredSite,
  type RiskTier,
} from "@/lib/gmews-data";

interface VerificationLogEntry {
  id: string;
  siteId: string;
  siteName: string;
  action: "Verified by Glaciologist" | "High-Res Tasking Requested" | "Field Advisory Note";
  note: string;
  timestamp: string;
}

interface SiteVerificationState {
  verifiedByGlaciologist: boolean;
  verifiedAt?: string;
  taskingRequested: boolean;
  taskingRequestedAt?: string;
}

interface PersistedVerificationData {
  sites: Record<string, SiteVerificationState>;
  logs: VerificationLogEntry[];
}

const STORAGE_KEY = "gmews_expert_verification_v1";

const DEFAULT_LOGS: VerificationLogEntry[] = [
  {
    id: "log-init-1",
    siteId: "teram_shehr",
    siteName: "Teram Shehr Subglacial Basin",
    action: "Field Advisory Note",
    note: "Provisional scenario escalated to Critical (+42.0% 6-month lake expansion, -2.8 m/yr thinning). Pending specialist review and authenticated HLSL30/ATL06 raster extraction.",
    timestamp: "2026-12-13 06:00 UTC",
  },
];

const DEFAULT_STATE: PersistedVerificationData = {
  sites: {},
  logs: DEFAULT_LOGS,
};

const DEFAULT_SERIALIZED = JSON.stringify(DEFAULT_STATE);
const verificationListeners = new Set<() => void>();

function subscribeVerification(cb: () => void) {
  verificationListeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) cb();
  };
  if (typeof window !== "undefined") {
    window.addEventListener("storage", onStorage);
  }
  return () => {
    verificationListeners.delete(cb);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", onStorage);
    }
  };
}

function getVerificationSnapshot(): string {
  try {
    return window.localStorage.getItem(STORAGE_KEY) ?? DEFAULT_SERIALIZED;
  } catch {
    return DEFAULT_SERIALIZED;
  }
}

function getVerificationServerSnapshot(): string {
  return DEFAULT_SERIALIZED;
}

function writeVerificationState(next: PersistedVerificationData) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore quota/sandbox errors
  }
  verificationListeners.forEach((cb) => cb());
}

const TIER_ORDER: RiskTier[] = ["Normal", "Watch", "Warning", "Critical"];

export default function RiskAssessmentWorkspace() {
  const siteList: MonitoredSite[] = useMemo(() => Object.values(MONITORED_SITES), []);
  const [selectedSiteId, setSelectedSiteId] = useState<string>("teram_shehr");
  const selectedSite = MONITORED_SITES[selectedSiteId] ?? siteList[0];

  // Interactive what-if threshold simulator (including explicit missing/null toggles)
  const [simMode, setSimMode] = useState<boolean>(false);
  const [simLakePct, setSimLakePct] = useState<number>(selectedSite.metrics.lakeExpansion6mPct ?? 15);
  const [simRetreatM, setSimRetreatM] = useState<number>(selectedSite.metrics.retreatRateMPerYr ?? 25);
  const [simThinningM, setSimThinningM] = useState<number>(
    selectedSite.metrics.elevationThinningMPerYr ?? 1.5
  );
  const [lakeMissing, setLakeMissing] = useState<boolean>(false);
  const [retreatMissing, setRetreatMissing] = useState<boolean>(false);
  const [thinningMissing, setThinningMissing] = useState<boolean>(false);

  const handleSelectSite = (siteId: string) => {
    setSelectedSiteId(siteId);
    const next = MONITORED_SITES[siteId];
    if (next) {
      setSimLakePct(next.metrics.lakeExpansion6mPct ?? 0);
      setSimRetreatM(next.metrics.retreatRateMPerYr ?? 0);
      setSimThinningM(next.metrics.elevationThinningMPerYr ?? 0);
      setLakeMissing(next.metrics.lakeExpansion6mPct === null);
      setRetreatMissing(next.metrics.retreatRateMPerYr === null);
      setThinningMissing(next.metrics.elevationThinningMPerYr === null);
    }
  };

  // Hydration-safe persisted verification store (no setState inside useEffect)
  const rawSerialized = useSyncExternalStore(
    subscribeVerification,
    getVerificationSnapshot,
    getVerificationServerSnapshot
  );

  const verificationState: PersistedVerificationData = useMemo(() => {
    try {
      const parsed = JSON.parse(rawSerialized) as PersistedVerificationData;
      if (parsed && parsed.sites && Array.isArray(parsed.logs)) {
        return parsed;
      }
    } catch {
      // Fallback
    }
    return DEFAULT_STATE;
  }, [rawSerialized]);

  const [advisoryNote, setAdvisoryNote] = useState<string>("");
  const [actionToast, setActionToast] = useState<string | null>(null);

  const triggerToast = (msg: string) => {
    setActionToast(msg);
    setTimeout(() => setActionToast(null), 3000);
  };

  const activeInput = useMemo(
    () =>
      simMode
        ? {
            lakeExpansion6mPct: lakeMissing ? null : simLakePct,
            retreatRateMPerYr: retreatMissing ? null : simRetreatM,
            elevationThinningMPerYr: thinningMissing ? null : simThinningM,
            dataType: "SYNTHETIC" as const,
            uncertaintyNote: "Interactive What-If simulation inputs (not satellite observations).",
          }
        : {
            lakeExpansion6mPct: selectedSite.metrics.lakeExpansion6mPct,
            retreatRateMPerYr: selectedSite.metrics.retreatRateMPerYr,
            elevationThinningMPerYr: selectedSite.metrics.elevationThinningMPerYr,
            dataType: selectedSite.dataType,
            uncertaintyNote: selectedSite.provenanceNote,
          },
    [
      simMode,
      lakeMissing,
      simLakePct,
      retreatMissing,
      simRetreatM,
      thinningMissing,
      simThinningM,
      selectedSite,
    ]
  );

  const evaluation = useMemo(() => evaluateRiskAssessment(activeInput), [activeInput]);

  const currentSiteVerification: SiteVerificationState = verificationState.sites[selectedSite.id] ?? {
    verifiedByGlaciologist: false,
    taskingRequested: false,
  };

  const nowUtcLabel = () => {
    const d = new Date();
    return `${d.toISOString().slice(0, 16).replace("T", " ")} UTC`;
  };

  const handleMarkVerified = () => {
    const ts = nowUtcLabel();
    const nextVerified = !currentSiteVerification.verifiedByGlaciologist;
    const nextState: PersistedVerificationData = {
      sites: {
        ...verificationState.sites,
        [selectedSite.id]: {
          ...currentSiteVerification,
          verifiedByGlaciologist: nextVerified,
          verifiedAt: nextVerified ? ts : undefined,
        },
      },
      logs: [
        {
          id: `log-${Date.now()}`,
          siteId: selectedSite.id,
          siteName: selectedSite.name,
          action: "Verified by Glaciologist",
          note: nextVerified
            ? `Glaciologist reviewed provisional ${evaluation.tier} tier indicators for ${selectedSite.name} (${evaluation.availableIndicatorCount}/3 indicators present, confidence: ${evaluation.confidence}).`
            : `Verification status cleared for ${selectedSite.name} pending additional satellite review.`,
          timestamp: ts,
        },
        ...verificationState.logs,
      ],
    };
    writeVerificationState(nextState);
    triggerToast(
      nextVerified
        ? `Marked ${selectedSite.name} as Verified by Glaciologist.`
        : `Cleared verification badge for ${selectedSite.name}.`
    );
  };

  const handleRequestTasking = () => {
    const ts = nowUtcLabel();
    const nextState: PersistedVerificationData = {
      sites: {
        ...verificationState.sites,
        [selectedSite.id]: {
          ...currentSiteVerification,
          taskingRequested: true,
          taskingRequestedAt: ts,
        },
      },
      logs: [
        {
          id: `log-${Date.now()}`,
          siteId: selectedSite.id,
          siteName: selectedSite.name,
          action: "High-Res Tasking Requested",
          note: `Logged request for follow-up optical & ICESat-2 review at ${selectedSite.coords}.`,
          timestamp: ts,
        },
        ...verificationState.logs,
      ],
    };
    writeVerificationState(nextState);
    triggerToast(`High-resolution tasking request logged for ${selectedSite.name}.`);
  };

  const handleLogAdvisoryNote = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = advisoryNote.trim();
    if (!trimmed) return;
    const ts = nowUtcLabel();
    const nextState: PersistedVerificationData = {
      ...verificationState,
      logs: [
        {
          id: `log-${Date.now()}`,
          siteId: selectedSite.id,
          siteName: selectedSite.name,
          action: "Field Advisory Note",
          note: trimmed,
          timestamp: ts,
        },
        ...verificationState.logs,
      ],
    };
    writeVerificationState(nextState);
    setAdvisoryNote("");
    triggerToast("Field advisory note recorded in local verification log.");
  };

  return (
    <div
      id="alerts"
      className="flex-1 flex flex-col h-[calc(100vh-52px)] overflow-y-auto bg-[#080c14] text-slate-200 p-4 lg:p-6 space-y-6"
    >
      {/* HEADER BAR */}
      <section className="rounded-xl bg-slate-900/70 border border-slate-800 p-4 lg:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 backdrop-blur-md">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="material-symbols-outlined text-rose-400 text-[20px]">crisis_alert</span>
            <h1 className="font-heading font-bold text-lg text-white tracking-tight">
              Automated Risk Assessment &amp; Expert Verification
            </h1>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-mono uppercase font-semibold ${evaluation.definition.styles.badge}`}
            >
              Active Tier: {evaluation.tier}
            </span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono uppercase bg-amber-500/15 text-amber-300 border border-amber-500/30">
              {evaluation.provisionalStatus}
            </span>
          </div>
          <p className="text-xs text-slate-400">{evaluation.provisionalNotice}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/time-series"
            className="px-3 py-1.5 rounded-lg bg-slate-950/80 hover:bg-slate-800 border border-slate-700/80 text-xs font-mono text-slate-300 flex items-center gap-1.5 transition-colors"
          >
            <span className="material-symbols-outlined text-[15px] text-sky-400">stacked_line_chart</span>
            <span>6-Month Trends</span>
          </Link>
          <Link
            href="/glof-modeling"
            className="px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs font-mono flex items-center gap-1.5 transition-colors"
          >
            <span className="material-symbols-outlined text-[15px]">schema</span>
            <span>Experimental GLOF Sim</span>
          </Link>
        </div>
      </section>

      {/* SECTION 1: MULTI-TIER WARNING FRAMEWORK BANNER */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-heading font-semibold text-sm text-white uppercase tracking-wider flex items-center gap-2">
            <span className="material-symbols-outlined text-sky-400 text-[18px]">shield</span>
            Multi-Tier Warning Framework (Provisional Bounds)
          </h2>
          <span className="text-[11px] font-mono text-slate-400">
            Aggregation: max(tier_i) over non-null indicators • Missing values excluded (never coerced to 0)
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {TIER_ORDER.map((tier) => {
            const def = RISK_TIER_DEFINITIONS[tier];
            const isCurrent = evaluation.tier === tier;
            return (
              <div
                key={tier}
                className={`rounded-xl bg-slate-900/75 border p-4 flex flex-col justify-between gap-3 relative overflow-hidden transition-all ${
                  isCurrent ? def.styles.borderActive : "border-slate-800"
                }`}
              >
                <div className={`absolute top-0 left-0 right-0 h-1 ${def.styles.accentBar}`} />
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between">
                    <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold uppercase ${def.styles.badge}`}>
                      {tier}
                    </span>
                    {isCurrent && (
                      <span className="text-[10px] font-mono text-white bg-slate-800 px-2 py-0.5 rounded border border-slate-700">
                        Active
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-medium text-slate-200">{def.summary}</p>
                </div>

                <div className="space-y-1.5 pt-2 border-t border-slate-800/80 text-[11px] font-mono text-slate-400">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Lake (6m):</span>
                    <span className="text-slate-200 text-right">{def.thresholds.lakeExpansion6mPct}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Retreat:</span>
                    <span className="text-slate-200 text-right">{def.thresholds.retreatRateMPerYr}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">ICESat-2:</span>
                    <span className="text-slate-200 text-right">{def.thresholds.elevationThinningMPerYr}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* SECTION 2: AUTOMATED THRESHOLD EVALUATOR + EXPERT VERIFICATION PANEL */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* LEFT (7 COLS): AUTOMATED THRESHOLD EVALUATOR */}
        <div className="xl:col-span-7 rounded-xl bg-slate-900/70 border border-slate-800 p-5 space-y-5 shadow-lg">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
            <div>
              <h2 className="font-heading font-semibold text-base text-white flex items-center gap-2">
                <span className="material-symbols-outlined text-amber-400 text-[18px]">rule</span>
                Centralized Risk Evaluation Engine
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Inspect Siachen Basin demonstration scenarios or toggle What-If sliders (including missing-data handling).
              </p>
            </div>

            <button
              onClick={() => setSimMode(!simMode)}
              className={`px-3 py-1.5 rounded-lg text-xs font-mono border transition-colors ${
                simMode
                  ? "bg-sky-500/20 text-sky-300 border-sky-500/40 font-semibold"
                  : "bg-slate-950/80 text-slate-400 border-slate-800 hover:text-white"
              }`}
            >
              {simMode ? "What-If Mode: ON" : "Test Thresholds & Missing Data"}
            </button>
          </div>

          {/* Monitored Site Selector */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {siteList.map((site) => {
              const isSelected = site.id === selectedSite.id;
              const tierStyle = RISK_TIER_DEFINITIONS[site.riskTier].styles;
              const siteVer = verificationState.sites[site.id];
              return (
                <button
                  key={site.id}
                  onClick={() => handleSelectSite(site.id)}
                  className={`p-3 rounded-xl border text-left transition-all flex flex-col gap-1.5 ${
                    isSelected
                      ? "bg-slate-800/80 border-sky-500 ring-1 ring-sky-500/40"
                      : "bg-slate-950/60 border-slate-800 hover:border-slate-700"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-white truncate">{site.name}</span>
                    <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-mono uppercase font-semibold ${tierStyle.badge}`}>
                      {site.riskTier}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
                    <span>{site.coords} • {site.dataType}</span>
                    {siteVer?.verifiedByGlaciologist && (
                      <span className="text-emerald-400 flex items-center gap-0.5">
                        <span className="material-symbols-outlined text-[12px]">verified</span>
                        Verified
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Optional What-If Sliders + Missing Data Toggles */}
          {simMode && (
            <div className="p-4 rounded-xl bg-slate-950/90 border border-sky-500/30 space-y-3 text-xs font-mono">
              <div className="flex items-center justify-between text-sky-300">
                <span className="uppercase font-semibold">Interactive Threshold &amp; Missing-Data Simulator</span>
                <button
                  onClick={() => handleSelectSite(selectedSite.id)}
                  className="text-[10px] text-slate-400 hover:text-white underline"
                >
                  Reset to Site Scenario
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="text-slate-400">
                      Lake: {lakeMissing ? "N/A (null)" : `+${simLakePct.toFixed(1)}%`}
                    </span>
                    <button
                      type="button"
                      onClick={() => setLakeMissing(!lakeMissing)}
                      className={`px-1.5 py-0.2 rounded border text-[9px] ${
                        lakeMissing ? "border-amber-500/50 text-amber-300 bg-amber-500/10" : "border-slate-700 text-slate-400"
                      }`}
                    >
                      {lakeMissing ? "Missing" : "Set Null"}
                    </button>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="45"
                    step="0.5"
                    disabled={lakeMissing}
                    value={simLakePct}
                    onChange={(e) => setSimLakePct(Number(e.target.value))}
                    className="w-full accent-sky-400 disabled:opacity-30"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="text-slate-400">
                      Retreat: {retreatMissing ? "N/A (null)" : `${simRetreatM.toFixed(1)} m/yr`}
                    </span>
                    <button
                      type="button"
                      onClick={() => setRetreatMissing(!retreatMissing)}
                      className={`px-1.5 py-0.2 rounded border text-[9px] ${
                        retreatMissing ? "border-amber-500/50 text-amber-300 bg-amber-500/10" : "border-slate-700 text-slate-400"
                      }`}
                    >
                      {retreatMissing ? "Missing" : "Set Null"}
                    </button>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="65"
                    step="0.5"
                    disabled={retreatMissing}
                    value={simRetreatM}
                    onChange={(e) => setSimRetreatM(Number(e.target.value))}
                    className="w-full accent-sky-400 disabled:opacity-30"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="text-slate-400">
                      ICESat-2: {thinningMissing ? "N/A (null)" : `-${simThinningM.toFixed(2)} m/yr`}
                    </span>
                    <button
                      type="button"
                      onClick={() => setThinningMissing(!thinningMissing)}
                      className={`px-1.5 py-0.2 rounded border text-[9px] ${
                        thinningMissing ? "border-amber-500/50 text-amber-300 bg-amber-500/10" : "border-slate-700 text-slate-400"
                      }`}
                    >
                      {thinningMissing ? "Missing" : "Set Null"}
                    </button>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="3.5"
                    step="0.05"
                    disabled={thinningMissing}
                    value={simThinningM}
                    onChange={(e) => setSimThinningM(Number(e.target.value))}
                    className="w-full accent-sky-400 disabled:opacity-30"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Individual Indicator Evaluation Cards */}
          <div className="space-y-3">
            {evaluation.indicatorBreakdown.map((ind) => {
              const isUnavailable = ind.tier === "UNAVAILABLE";
              const rowStyle = isUnavailable ? null : RISK_TIER_DEFINITIONS[ind.tier as RiskTier].styles;
              const maxScale =
                ind.id === "lakeExpansion6mPct" ? 40 : ind.id === "retreatRateMPerYr" ? 60 : 3.2;
              const pct = ind.value !== null ? Math.min(100, (ind.value / maxScale) * 100) : 0;

              return (
                <div
                  key={ind.id}
                  className="p-3.5 rounded-xl bg-slate-950/80 border border-slate-800 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-white">{ind.label}</span>
                    <div className="flex items-center gap-2 font-mono">
                      <span className={`text-sm font-bold ${rowStyle ? rowStyle.text : "text-slate-500"}`}>
                        {ind.value === null
                          ? "UNAVAILABLE"
                          : ind.id === "elevationThinningMPerYr"
                          ? `-${ind.value.toFixed(2)} ${ind.unit}`
                          : ind.id === "lakeExpansion6mPct"
                          ? `+${ind.value.toFixed(1)}${ind.unit}`
                          : `${ind.value.toFixed(1)} ${ind.unit}`}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[9.5px] uppercase font-semibold ${
                          rowStyle
                            ? rowStyle.badge
                            : "bg-slate-800 text-slate-400 border border-slate-700"
                        }`}
                      >
                        {isUnavailable ? "Excluded (Null)" : ind.tier}
                      </span>
                    </div>
                  </div>

                  <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        rowStyle ? rowStyle.accentBar : "bg-slate-700"
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  <div className="text-[10px] font-mono text-slate-500">{ind.thresholdCrossed}</div>
                </div>
              );
            })}
          </div>

          {/* Transparent Audit Payload Summary */}
          <div className="p-4 rounded-xl bg-slate-950/90 border border-slate-800 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-mono uppercase text-slate-400 font-semibold">
                Evaluated Escalation Rationale
              </span>
              <div className="flex items-center gap-2 font-mono text-[10px]">
                <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                  Confidence: {evaluation.confidence}
                </span>
                <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300">
                  {evaluation.dataType}
                </span>
                <span className={`px-2 py-0.5 rounded-full font-bold uppercase ${evaluation.definition.styles.badge}`}>
                  Result: {evaluation.tier}
                </span>
              </div>
            </div>

            {evaluation.insufficientEvidence && (
              <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 font-mono">
                Insufficient Evidence: 0/3 indicators available. Tier defaults to Normal with Low confidence.
              </div>
            )}

            <p className="text-xs text-slate-300">{evaluation.explanation}</p>
            <ul className="space-y-1 text-xs font-mono text-slate-300 list-disc pl-4">
              {evaluation.triggeredRules.map((rule) => (
                <li key={rule}>{rule}</li>
              ))}
            </ul>
            <div className="text-[10.5px] font-mono text-slate-400 pt-2 border-t border-slate-800/80 space-y-1">
              <div>Rule: {evaluation.aggregationRule}</div>
              <div>Uncertainty: {evaluation.uncertaintyNote}</div>
              <div>Protocol: {evaluation.definition.actionGuidance}</div>
            </div>
          </div>
        </div>

        {/* RIGHT (5 COLS): HUMAN-IN-THE-LOOP EXPERT VERIFICATION PANEL */}
        <div className="xl:col-span-5 rounded-xl bg-slate-900/70 border border-slate-800 p-5 flex flex-col gap-5 shadow-lg">
          <div className="border-b border-slate-800 pb-4 space-y-2">
            <h2 className="font-heading font-semibold text-base text-white flex items-center gap-2">
              <span className="material-symbols-outlined text-emerald-400 text-[18px]">verified_user</span>
              Human-in-the-Loop Expert Verification
            </h2>

            <div className="p-3 rounded-lg bg-sky-500/10 border border-sky-500/30 text-[11px] text-sky-200 leading-relaxed">
              <strong className="text-sky-300">Decision-Support Policy:</strong> Satellite
              observations alone cannot confirm an imminent glacier collapse or predict exact GLOF
              timing. GMEWS thresholds are provisional and designed strictly to support{" "}
              <strong>expert glaciologist verification</strong>, never automated evacuation orders.
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-950/80 border border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-[10px] font-mono text-slate-500 uppercase block">Reviewing Target</span>
                <span className="text-sm font-semibold text-white">{selectedSite.name}</span>
              </div>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold uppercase ${
                  currentSiteVerification.verifiedByGlaciologist
                    ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/35"
                    : "bg-amber-500/15 text-amber-300 border border-amber-500/35"
                }`}
              >
                {currentSiteVerification.verifiedByGlaciologist ? "Verified" : "Pending Verification"}
              </span>
            </div>

            {actionToast && (
              <div className="p-2 rounded-lg bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-xs font-mono">
                {actionToast}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                onClick={handleMarkVerified}
                className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 ${
                  currentSiteVerification.verifiedByGlaciologist
                    ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-500/30"
                    : "bg-emerald-500 hover:bg-emerald-400 text-slate-950"
                }`}
              >
                <span className="material-symbols-outlined text-[16px]">verified</span>
                <span>
                  {currentSiteVerification.verifiedByGlaciologist
                    ? "Verified by Glaciologist"
                    : "Mark Verified by Glaciologist"}
                </span>
              </button>

              <button
                onClick={handleRequestTasking}
                className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 border ${
                  currentSiteVerification.taskingRequested
                    ? "bg-sky-500/20 text-sky-300 border-sky-500/40"
                    : "bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700"
                }`}
              >
                <span className="material-symbols-outlined text-[16px]">satellite_alt</span>
                <span>
                  {currentSiteVerification.taskingRequested
                    ? "High-Res Tasking Queued"
                    : "Request High-Res Tasking"}
                </span>
              </button>
            </div>

            <form onSubmit={handleLogAdvisoryNote} className="space-y-2 pt-2 border-t border-slate-800">
              <label className="text-[10px] font-mono text-slate-400 uppercase block">
                Log Field Advisory Note
              </label>
              <textarea
                rows={2}
                value={advisoryNote}
                onChange={(e) => setAdvisoryNote(e.target.value)}
                placeholder={`Enter specialist verification notes for ${selectedSite.name}...`}
                className="w-full p-2.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-sky-500"
              />
              <button
                type="submit"
                disabled={!advisoryNote.trim()}
                className="w-full py-2 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-slate-950 font-semibold text-xs font-mono transition-colors"
              >
                Log Field Advisory Note
              </button>
            </form>
          </div>

          <div className="flex-1 flex flex-col gap-2 min-h-[200px]">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-mono uppercase text-slate-400 font-semibold">
                Verification &amp; Advisory Log ({verificationState.logs.length})
              </span>
              <span className="text-[10px] font-mono text-slate-500">Browser localStorage</span>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 max-h-64 pr-1">
              {verificationState.logs.map((entry) => (
                <div
                  key={entry.id}
                  className="p-3 rounded-lg bg-slate-950/75 border border-slate-800 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                    <span
                      className={`px-1.5 py-0.5 rounded font-semibold ${
                        entry.action === "Verified by Glaciologist"
                          ? "bg-emerald-500/20 text-emerald-300"
                          : entry.action === "High-Res Tasking Requested"
                          ? "bg-sky-500/20 text-sky-300"
                          : "bg-amber-500/20 text-amber-300"
                      }`}
                    >
                      {entry.action}
                    </span>
                    <span className="text-slate-500">{entry.timestamp}</span>
                  </div>
                  <div className="text-[11px] font-semibold text-slate-200">{entry.siteName}</div>
                  <p className="text-[11px] text-slate-400 leading-relaxed">{entry.note}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
