"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import Link from "next/link";
import {
  GLACIER_CATALOG,
  MONITORED_SITES,
  RISK_TIER_DEFINITIONS,
  type NasaGranuleRecord,
  type RiskTier,
} from "@/lib/gmews-data";
import { getSiachenSurveillanceRiskSnapshot } from "@/lib/surveillance-risk";

interface SystemStatusPayload {
  status: "OPERATIONAL" | "DEGRADED" | "OFFLINE";
  retrievalStatus: "LIVE" | "CACHED" | "UNAVAILABLE";
  checkedAt: string;
  latestAcquisitionDate: string | null;
  totalVerifiedGranules: number;
  authConfigured: boolean;
}

export default function CleanDashboardWorkspace() {
  // 1. Schematic Visualization Modes
  const [activeLayer, setActiveLayer] = useState<"optical" | "ndsi" | "ndwi" | "dem">("optical");

  // 2. Map Pan & Zoom
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [dragStart, setDragStart] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  // 3. Selected Glacier Site for Floating Inspector
  const [selectedSiteId, setSelectedSiteId] = useState<string>("teram_shehr");
  const selectedSite = MONITORED_SITES[selectedSiteId] || MONITORED_SITES.teram_shehr;
  const selectedTierStyle = RISK_TIER_DEFINITIONS[selectedSite.riskTier].styles;

  // 4. Timeline Scrubber & Animation
  const [epochYear, setEpochYear] = useState<number>(2024.5);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [compareMode, setCompareMode] = useState<"none" | "t12" | "baseline20">("none");

  // 5. Alert Filters (Unified 4-Tier)
  const [alertFilter, setAlertFilter] = useState<"All" | RiskTier>("All");

  // 6. Real NASA System Status & Granule Feed
  const [systemStatus, setSystemStatus] = useState<SystemStatusPayload | null>(null);
  const [granules, setGranules] = useState<NasaGranuleRecord[]>([]);
  const [granuleStatus, setGranuleStatus] = useState<"LIVE" | "CACHED" | "UNAVAILABLE">("UNAVAILABLE");
  const [feedError, setFeedError] = useState<string | null>(null);
  const [isProbing, setIsProbing] = useState<boolean>(false);
  const [feedDataset, setFeedDataset] = useState<"all" | "Landsat 8/9" | "ICESat-2" | "MODIS">("all");

  // 7. Interactive Map Overlays
  const [showBasinPolygons, setShowBasinPolygons] = useState<boolean>(true);
  const [showFlowVectors, setShowFlowVectors] = useState<boolean>(true);

  const allSites = useMemo(() => Object.values(MONITORED_SITES), []);
  const basinRiskSnapshot = useMemo(
    () => getSiachenSurveillanceRiskSnapshot("siachen_basin"),
    []
  );
  const highestTierStyle = RISK_TIER_DEFINITIONS[basinRiskSnapshot.highestBasinTier].styles;
  const tierCounts = useMemo(
    () => ({
      All: allSites.length,
      Critical: basinRiskSnapshot.tierCounts.Critical,
      Warning: basinRiskSnapshot.tierCounts.Warning,
      Watch: basinRiskSnapshot.tierCounts.Watch,
      Normal: basinRiskSnapshot.tierCounts.Normal,
    }),
    [allSites, basinRiskSnapshot]
  );

  const visibleAlertSites = useMemo(
    () => (alertFilter === "All" ? allSites : allSites.filter((s) => s.riskTier === alertFilter)),
    [allSites, alertFilter]
  );

  const probeStatus = useCallback(async () => {
    setIsProbing(true);
    try {
      const res = await fetch("/api/system-status");
      if (res.ok) {
        const data = (await res.json()) as SystemStatusPayload;
        setSystemStatus(data);
      }
    } catch {
      // Leave previous state or offline indicator
    } finally {
      setIsProbing(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/system-status")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data) setSystemStatus(data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams({
      dataset: feedDataset,
      startDate: "2025-01-01",
      endDate: "2026-12-31",
      pageSize: "6",
    });
    fetch(`/api/nasa-search?${params.toString()}`)
      .then(async (res) => {
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok) {
          setFeedError(data.error || `HTTP ${res.status}`);
          setGranules([]);
          setGranuleStatus("UNAVAILABLE");
        } else {
          setFeedError(null);
          setGranules(data.granules ?? []);
          setGranuleStatus(data.status ?? "UNAVAILABLE");
        }
      })
      .catch(() => {
        if (!cancelled) {
          setFeedError("NASA CMR probe unreachable");
          setGranules([]);
          setGranuleStatus("UNAVAILABLE");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [feedDataset]);

  // Timeline Auto-play Loop
  useEffect(() => {
    if (!isPlaying) return;
    const interval = setInterval(() => {
      setEpochYear((prev) => {
        const next = Number((prev + 0.5).toFixed(1));
        return next > 2026.5 ? 2017.0 : next;
      });
    }, 650);
    return () => clearInterval(interval);
  }, [isPlaying]);

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    setIsDragging(true);
    setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    setPan({ x: e.clientX - dragStart.x, y: e.clientY - dragStart.y });
  };

  const handleMouseUp = () => setIsDragging(false);

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.15 : 0.88;
    setZoom((prev) => Math.min(Math.max(prev * factor, 0.75), 3.5));
  };

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  return (
    <div className="flex-1 flex flex-col overflow-y-auto p-4 lg:p-6 gap-6 bg-surface-base select-none">
      {/* 1. HONEST TOP METRIC CARDS (ZERO FABRICATED UPTIME OR THROUGHPUT) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 shrink-0">
        {/* Card 1: Cataloged Glaciers */}
        <div
          onClick={() => setShowFlowVectors(!showFlowVectors)}
          className="p-4 rounded-2xl bg-surface-card border border-slate-800 hover:border-sky-500/40 transition-all cursor-pointer shadow-sm group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-400 font-medium">Cataloged Glacier Assets</span>
            <span className="p-1.5 rounded-lg bg-sky-500/10 text-sky-400 border border-sky-500/20">
              <span className="material-symbols-outlined text-[16px]">terrain</span>
            </span>
          </div>
          <div className="flex items-baseline gap-2 mt-2">
            <span className="font-mono text-2xl font-bold text-white tracking-tight">
              {GLACIER_CATALOG.length} Sites
            </span>
            <span className="text-[10px] font-mono text-slate-400 px-1.5 py-0.5 rounded bg-slate-800">
              5 Regions Verified
            </span>
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-400 mt-2 pt-2 border-t border-slate-800/80">
            <span>Siachen + 4 Reference Basins</span>
            <span className="font-mono text-sky-400">Toggle Vectors</span>
          </div>
        </div>

        {/* Card 2: Verified NASA CMR Granules */}
        <div
          onClick={() => setShowBasinPolygons(!showBasinPolygons)}
          className="p-4 rounded-2xl bg-surface-card border border-slate-800 hover:border-emerald-500/40 transition-all cursor-pointer shadow-sm group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-400 font-medium">NASA CMR Granules (Siachen)</span>
            <span className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              <span className="material-symbols-outlined text-[16px]">satellite_alt</span>
            </span>
          </div>
          <div className="flex items-baseline gap-2 mt-2">
            <span className="font-mono text-2xl font-bold text-white tracking-tight">
              {systemStatus ? systemStatus.totalVerifiedGranules.toLocaleString() : "..."}
            </span>
            <span className="text-[10px] font-mono text-emerald-300 px-1.5 py-0.5 rounded bg-emerald-500/15">
              {systemStatus ? systemStatus.retrievalStatus : "PROBING"}
            </span>
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-400 mt-2 pt-2 border-t border-slate-800/80">
            <span>HLSL30 • ATL06 • MOD10A1</span>
            <span className="font-mono text-slate-300">2024–2026 CMR</span>
          </div>
        </div>

        {/* Card 3: Provisional Risk Tier */}
        <div
          onClick={() => setSelectedSiteId(basinRiskSnapshot.drivingSiteId)}
          className="p-4 rounded-2xl bg-surface-card border border-slate-800 hover:border-rose-500/40 transition-all cursor-pointer shadow-sm group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-400 font-medium">Highest Provisional Tier</span>
            <span className="p-1.5 rounded-lg bg-rose-500/10 text-rose-400 border border-rose-500/20">
              <span className="material-symbols-outlined text-[16px]">crisis_alert</span>
            </span>
          </div>
          <div className="flex items-baseline gap-2 mt-2">
            <span className={`font-mono text-2xl font-bold tracking-tight uppercase ${highestTierStyle.text}`}>
              {basinRiskSnapshot.highestBasinTier}
            </span>
            <span className="text-[10px] font-mono text-amber-300 px-1.5 py-0.5 rounded bg-amber-500/15">
              PROVISIONAL
            </span>
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-400 mt-2 pt-2 border-t border-slate-800/80">
            <span>{tierCounts.Critical} Critical Scenario</span>
            <span className="font-mono text-amber-400">
              {tierCounts.Warning} Warning • {tierCounts.Watch} Watch
            </span>
          </div>
        </div>

        {/* Card 4: Latest Authentic NASA Acquisition */}
        <div
          onClick={probeStatus}
          className="p-4 rounded-2xl bg-surface-card border border-slate-800 hover:border-sky-500/40 transition-all cursor-pointer shadow-sm group"
          title="Click to re-check live NASA CMR status"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-400 font-medium">Latest Satellite Acquisition</span>
            <span
              className={`p-1.5 rounded-lg bg-sky-500/10 text-sky-400 border border-sky-500/20 transition-all ${
                isProbing ? "animate-spin" : ""
              }`}
            >
              <span className="material-symbols-outlined text-[16px]">sync</span>
            </span>
          </div>
          <div className="flex items-baseline gap-2 mt-2">
            <span className="font-mono text-2xl font-bold text-white tracking-tight">
              {systemStatus?.latestAcquisitionDate ?? (systemStatus ? "Unavailable" : "...")}
            </span>
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-400 mt-2 pt-2 border-t border-slate-800/80">
            <span>Periodic revisit (8–91 days)</span>
            <span className="font-mono text-sky-400">
              {systemStatus?.authConfigured ? "Auth Token Set" : "Metadata Public"}
            </span>
          </div>
        </div>
      </section>

      {/* 2. MAIN SPLIT WORKSPACE: SCHEMATIC MAP (68%) & ADVISORIES + LIVE CMR (32%) */}
      <div className="flex-1 grid grid-cols-1 xl:grid-cols-12 gap-6 min-h-[580px]">
        {/* LEFT: GEOSPATIAL SCHEMATIC MAP (COL-SPAN-8) */}
        <div className="xl:col-span-8 flex flex-col rounded-2xl bg-surface-card border border-slate-800 overflow-hidden relative shadow-lg">
          <div className="absolute top-4 left-4 right-4 z-20 flex flex-wrap items-center justify-between gap-3 pointer-events-none">
            <div className="pointer-events-auto flex items-center p-1 rounded-xl bg-slate-900/90 backdrop-blur-md border border-slate-700/60 shadow-lg gap-1">
              {(
                [
                  ["optical", "Optical Preview", "satellite_alt"],
                  ["ndsi", "NDSI Overlay", "ac_unit"],
                  ["ndwi", "NDWI Overlay", "water"],
                  ["dem", "Elevation Relief", "layers"],
                ] as const
              ).map(([id, label, icon]) => (
                <button
                  key={id}
                  onClick={() => setActiveLayer(id)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                    activeLayer === id
                      ? "bg-sky-500 text-white shadow-sm"
                      : "text-slate-300 hover:text-white hover:bg-slate-800"
                  }`}
                >
                  <span className="material-symbols-outlined text-[15px]">{icon}</span>
                  <span>{label}</span>
                </button>
              ))}
            </div>

            <div className="pointer-events-auto flex items-center gap-2">
              <div className="flex items-center px-3 py-1.5 rounded-xl bg-slate-900/90 backdrop-blur-md border border-slate-700/60 shadow-lg text-xs font-mono text-slate-300">
                <span className="text-sky-400 mr-2 font-medium">Siachen Sector 01</span>
                <span className="text-slate-500 mr-2">|</span>
                <span className="text-slate-200">{selectedSite.elevation}</span>
              </div>

              <div className="flex items-center rounded-xl bg-slate-900/90 backdrop-blur-md border border-slate-700/60 shadow-lg p-1 text-slate-300">
                <button
                  onClick={() => setZoom((prev) => Math.min(prev * 1.25, 3.5))}
                  className="w-7 h-7 flex items-center justify-center hover:bg-slate-800 rounded-lg text-slate-300 hover:text-white"
                  title="Zoom In"
                >
                  <span className="material-symbols-outlined text-[18px]">add</span>
                </button>
                <button
                  onClick={() => setZoom((prev) => Math.max(prev * 0.8, 0.75))}
                  className="w-7 h-7 flex items-center justify-center hover:bg-slate-800 rounded-lg text-slate-300 hover:text-white"
                  title="Zoom Out"
                >
                  <span className="material-symbols-outlined text-[18px]">remove</span>
                </button>
                <div className="w-px h-4 bg-slate-700 mx-0.5" />
                <button
                  onClick={resetView}
                  className="w-7 h-7 flex items-center justify-center hover:bg-slate-800 rounded-lg text-slate-300 hover:text-white"
                  title="Reset View"
                >
                  <span className="material-symbols-outlined text-[18px]">center_focus_strong</span>
                </button>
              </div>
            </div>
          </div>

          <div
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
            onWheel={handleWheel}
            className={`relative w-full flex-1 min-h-[420px] bg-slate-950 flex items-center justify-center overflow-hidden ${
              isDragging ? "cursor-grabbing" : "cursor-grab"
            }`}
          >
            {compareMode !== "none" && (
              <div className="absolute top-16 left-4 z-20 px-3 py-1.5 rounded-lg bg-sky-500/15 border border-sky-500/40 text-[11px] font-mono text-sky-200">
                {compareMode === "t12"
                  ? "Overlay Mode: T-12 Month Comparison"
                  : "Overlay Mode: Baseline 2020 Reference"}
              </div>
            )}

            <div
              className="relative w-full h-full origin-center transition-transform duration-75 ease-out"
              style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}
            >
              <div
                className={`absolute inset-0 w-full h-full bg-cover bg-center transition-all duration-500 ${
                  activeLayer === "ndsi"
                    ? "opacity-55 saturate-150 contrast-125 filter hue-rotate-180"
                    : activeLayer === "ndwi"
                    ? "opacity-60 saturate-200 contrast-125 filter hue-rotate-90"
                    : activeLayer === "dem"
                    ? "opacity-60 saturate-50 contrast-150 filter invert"
                    : "opacity-50"
                }`}
                style={{ backgroundImage: `url('/images/glof-valley-sat.jpg')` }}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-surface-card/90 via-transparent to-surface-card/40 pointer-events-none" />

              <svg
                className="absolute inset-0 w-full h-full pointer-events-none"
                preserveAspectRatio="xMidYMid slice"
                viewBox="0 0 800 500"
              >
                <defs>
                  <linearGradient id="teramGradientDash" x1="0%" x2="100%" y1="0%" y2="100%">
                    <stop offset="0%" stopColor="#0284c7" stopOpacity="0.85" />
                    <stop offset="100%" stopColor="#0369a1" stopOpacity="0.4" />
                  </linearGradient>
                  <linearGradient id="siachenGradDash" x1="0%" x2="0%" y1="0%" y2="100%">
                    <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.28" />
                    <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.06" />
                  </linearGradient>
                </defs>

                <g onClick={() => setSelectedSiteId("siachen_trunk")} className="pointer-events-auto cursor-pointer">
                  <path
                    d="M 330,80 Q 370,160 380,240 T 360,340 T 325,430 L 290,420 Q 320,330 330,240 T 300,100 Z"
                    fill="url(#siachenGradDash)"
                    stroke="#38bdf8"
                    strokeDasharray="6,4"
                    strokeWidth="2"
                  />
                  {showFlowVectors && (
                    <>
                      <path d="M 345,210 L 348,245 M 348,245 L 343,238 M 348,245 L 353,238" stroke="#38bdf8" strokeLinecap="round" strokeWidth="2" />
                      <path d="M 350,300 L 346,335 M 346,335 L 341,328 M 346,335 L 351,328" stroke="#38bdf8" strokeLinecap="round" strokeWidth="2" />
                    </>
                  )}
                  <circle cx="340" cy="180" fill="#38bdf8" r="4.5" />
                </g>

                {showBasinPolygons && (
                  <g onClick={() => setSelectedSiteId("teram_shehr")} className="pointer-events-auto cursor-pointer">
                    <path
                      d="M 450,230 Q 530,240 590,220 T 660,260 T 630,315 L 500,320 T 440,280 Z"
                      fill="#f43f5e"
                      fillOpacity="0.12"
                      stroke="#f43f5e"
                      strokeDasharray="4,4"
                      strokeWidth="1.6"
                    />
                    <path
                      d="M 465,255 C 490,245 520,248 540,262 C 555,275 545,298 520,304 C 490,310 460,300 455,278 Z"
                      fill="url(#teramGradientDash)"
                      stroke="#0ea5e9"
                      strokeWidth="2"
                    />
                    <circle cx="455" cy="275" fill="#f43f5e" r="5" />
                  </g>
                )}

                <g onClick={() => setSelectedSiteId("saltoro_ridge")} className="pointer-events-auto cursor-pointer">
                  <path
                    d="M 170,100 Q 190,160 195,230 T 185,320 L 160,310 Q 170,230 165,150 Z"
                    fill="#f59e0b"
                    fillOpacity="0.14"
                    stroke="#f59e0b"
                    strokeDasharray="5,4"
                    strokeWidth="1.6"
                  />
                  <circle cx="182" cy="180" fill="#f59e0b" r="4" />
                </g>

                <g onClick={() => setSelectedSiteId("nubra_snout")} className="pointer-events-auto cursor-pointer">
                  <circle cx="310" cy="430" fill="#38bdf8" r="4" />
                </g>
              </svg>
            </div>

            {/* Selected Node Floating Card */}
            <div className="absolute right-4 bottom-4 z-20 w-80 rounded-2xl bg-slate-900/95 backdrop-blur-md border border-slate-700/80 p-4 shadow-2xl">
              <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                <div className="flex items-center gap-2 min-w-0">
                  <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${selectedTierStyle.dot}`} />
                  <span className="font-medium text-xs text-white truncate">{selectedSite.name}</span>
                </div>
                <span className={`px-2 py-0.5 rounded-full text-[9px] font-semibold font-mono uppercase ${selectedTierStyle.badge}`}>
                  {selectedSite.riskTier}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 mt-3 mb-3">
                <div className="p-2 rounded-xl bg-slate-950/60 border border-slate-800/80 flex flex-col">
                  <span className="text-[9px] text-slate-400 uppercase font-medium">Scenario Volume</span>
                  <span className="text-xs font-mono font-bold text-white mt-0.5">{selectedSite.volume}</span>
                  <span className="text-[9px] font-mono text-amber-400">{selectedSite.volumeTrend}</span>
                </div>
                <div className="p-2 rounded-xl bg-slate-950/60 border border-slate-800/80 flex flex-col">
                  <span className="text-[9px] text-slate-400 uppercase font-medium">Thinning Rate</span>
                  <span className="text-xs font-mono font-bold text-sky-400 mt-0.5">{selectedSite.displacement}</span>
                  <span className="text-[9px] text-slate-400 font-mono">{selectedSite.dataType}</span>
                </div>
              </div>

              <p className="text-[11px] text-slate-300 line-clamp-2 mb-3 leading-relaxed">
                {selectedSite.description}
              </p>

              <div className="flex items-center gap-2">
                <Link
                  href="/investigate"
                  className="flex-1 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-white text-xs font-medium text-center transition-all flex items-center justify-center gap-1"
                >
                  <span>Investigate Node</span>
                  <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
                </Link>
                <Link
                  href="/glof-modeling"
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium transition-all"
                >
                  GLOF Sim
                </Link>
              </div>
            </div>
          </div>

          {/* Bottom Timeline Strip */}
          <div className="px-5 py-3.5 bg-slate-900/90 border-t border-slate-800 flex items-center gap-4 z-20 shrink-0">
            <button
              onClick={() => setIsPlaying(!isPlaying)}
              className="w-8 h-8 rounded-full bg-sky-500/20 hover:bg-sky-500/30 border border-sky-500/40 text-sky-400 flex items-center justify-center"
              title={isPlaying ? "Pause Playback" : "Play Timeline"}
            >
              <span className="material-symbols-outlined text-[18px]">
                {isPlaying ? "pause" : "play_arrow"}
              </span>
            </button>

            <div className="flex items-center gap-2 text-xs font-mono shrink-0">
              <span className="text-slate-400">2017</span>
              <span className="text-slate-600">/</span>
              <span className="text-sky-300 font-semibold">
                {epochYear % 1 === 0 ? "Jan" : "Jul"} {Math.floor(epochYear)}
                {epochYear >= 2025 ? " (Unprocessed)" : " (Baseline)"}
              </span>
            </div>

            <div className="flex-1 flex items-center">
              <input
                type="range"
                min="2017.0"
                max="2026.5"
                step="0.5"
                value={epochYear}
                onChange={(e) => {
                  setEpochYear(parseFloat(e.target.value));
                  if (isPlaying) setIsPlaying(false);
                }}
                className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-sky-400"
              />
            </div>

            <div className="flex items-center gap-1 bg-surface-base px-1.5 py-1 rounded-lg border border-slate-800 text-xs font-mono shrink-0">
              <span className="text-slate-400 px-1 text-[11px]">Compare:</span>
              <button
                onClick={() => setCompareMode(compareMode === "t12" ? "none" : "t12")}
                className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors ${
                  compareMode === "t12"
                    ? "bg-sky-500 text-white"
                    : "bg-slate-800 text-slate-300 hover:text-white"
                }`}
              >
                T-12 Mo
              </button>
              <button
                onClick={() => setCompareMode(compareMode === "baseline20" ? "none" : "baseline20")}
                className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors ${
                  compareMode === "baseline20"
                    ? "bg-sky-500 text-white"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                Baseline &apos;20
              </button>
            </div>
          </div>
        </div>

        {/* RIGHT: PROVISIONAL ALERTS & REAL NASA CMR STREAM (COL-SPAN-4) */}
        <div className="xl:col-span-4 flex flex-col gap-5 overflow-hidden">
          {/* Active Advisories */}
          <div className="flex flex-col gap-2.5 max-h-[52%] overflow-hidden">
            <div className="flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[18px] text-rose-400">crisis_alert</span>
                <span className="font-mono text-sm font-semibold text-white">Provisional Alerts</span>
              </div>

              <div className="flex items-center gap-1 text-[10px] font-mono">
                {(["All", "Critical", "Warning", "Watch"] as const).map((tier) => (
                  <button
                    key={tier}
                    onClick={() => setAlertFilter(tier)}
                    className={`px-2 py-0.5 rounded ${
                      alertFilter === tier
                        ? "bg-slate-800 text-white font-semibold"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    {tier} ({tierCounts[tier]})
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-y-auto space-y-2.5 pr-1">
              {visibleAlertSites.map((site) => {
                const style = RISK_TIER_DEFINITIONS[site.riskTier].styles;
                return (
                  <div
                    key={site.id}
                    onClick={() => setSelectedSiteId(site.id)}
                    className={`p-3.5 rounded-xl bg-surface-card border transition-all flex flex-col gap-2 relative overflow-hidden cursor-pointer ${
                      selectedSiteId === site.id ? style.borderActive : "border-slate-800 hover:border-slate-700"
                    }`}
                  >
                    <div className={`absolute top-0 left-0 bottom-0 w-1 ${style.accentBar}`} />
                    <div className="flex items-center justify-between pl-1">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className={`px-2 py-0.5 rounded-full text-[9px] font-mono font-bold uppercase ${style.badge}`}>
                          {site.riskTier}
                        </span>
                        <span className="text-xs font-semibold text-white truncate">{site.name}</span>
                      </div>
                      <span className="text-[9px] font-mono text-slate-500">{site.dataType}</span>
                    </div>
                    <p className="text-[11px] text-slate-300 leading-relaxed pl-1 line-clamp-2">
                      {site.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Live NASA CMR Granules */}
          <div className="flex-1 flex flex-col rounded-xl bg-surface-card border border-slate-800 p-4 overflow-hidden min-h-[220px]">
            <div className="flex items-center justify-between pb-2.5 border-b border-slate-800 shrink-0">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[16px] text-sky-400">satellite_alt</span>
                <span className="font-mono text-xs font-semibold text-white">Recent NASA CMR Granules</span>
              </div>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-sky-300">
                {granuleStatus}
              </span>
            </div>

            <div className="flex items-center gap-1 py-2 shrink-0 text-[10px] font-mono">
              {(["all", "Landsat 8/9", "ICESat-2", "MODIS"] as const).map((ds) => (
                <button
                  key={ds}
                  onClick={() => setFeedDataset(ds)}
                  className={`px-2 py-0.5 rounded ${
                    feedDataset === ds ? "bg-sky-500/20 text-sky-300" : "text-slate-400 hover:text-white"
                  }`}
                >
                  {ds === "all" ? "All" : ds}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              {feedError ? (
                <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 font-mono">
                  {feedError}
                </div>
              ) : granules.length === 0 ? (
                <div className="p-4 text-center text-xs font-mono text-slate-500">
                  Loading verified Siachen NASA granules...
                </div>
              ) : (
                granules.map((g) => (
                  <div
                    key={g.id}
                    className="p-2.5 rounded-lg bg-slate-950/70 border border-slate-800 space-y-1"
                  >
                    <div className="flex items-center justify-between text-[10px] font-mono">
                      <span className="text-sky-300">{g.dataset}</span>
                      <span className="text-slate-400">{g.timeStart.slice(0, 10)}</span>
                    </div>
                    <div className="text-[11px] font-mono text-slate-200 truncate">{g.title}</div>
                    <div className="text-[9.5px] font-mono text-slate-500">{g.collectionId}</div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
