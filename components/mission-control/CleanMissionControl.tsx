"use client";

import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import Link from "next/link";
import {
  MONITORED_SITES,
  RISK_TIER_DEFINITIONS,
  type NasaGranuleRecord,
  type RiskTier,
} from "@/lib/gmews-data";

interface CmrFeedResponse {
  status: "LIVE" | "CACHED" | "UNAVAILABLE";
  totalHits: number;
  granules: NasaGranuleRecord[];
  retrievedAt: string;
  error?: string;
}

export default function CleanMissionControl() {
  // 1. Layer Shaders (Schematic Visualization Modes)
  const [activeLayer, setActiveLayer] = useState<"optical" | "ndsi" | "ndwi" | "dem">("optical");

  // 2. Map Pan & Zoom
  const mapRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [dragStart, setDragStart] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  // 3. Selected Glacier Site for Floating Inspector
  const [selectedSiteId, setSelectedSiteId] = useState<string>("teram_shehr");
  const selectedSite = MONITORED_SITES[selectedSiteId] || MONITORED_SITES.teram_shehr;
  const selectedTierStyle = RISK_TIER_DEFINITIONS[selectedSite.riskTier].styles;

  // 4. Timeline Scrubber & Automated Playback (2017–2024 baseline + 2025–2026 unprocessed indicator)
  const [epochYear, setEpochYear] = useState<number>(2024.5);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [compareMode, setCompareMode] = useState<"none" | "t12" | "baseline20">("none");

  // 5. Alert Filters (Unified 4-Tier: All | Critical | Warning | Watch | Normal)
  const [alertFilter, setAlertFilter] = useState<"All" | RiskTier>("All");

  // 6. Real NASA CMR Granule Feed (NO fabricated telemetry!)
  const [feedDataset, setFeedDataset] = useState<"all" | "Landsat 8/9" | "ICESat-2" | "MODIS">("all");
  const [cmrFeed, setCmrFeed] = useState<CmrFeedResponse | null>(null);
  const [feedLoading, setFeedLoading] = useState<boolean>(true);
  const [feedError, setFeedError] = useState<string | null>(null);

  // 7. Interactive Map Overlays
  const [showBasinPolygons, setShowBasinPolygons] = useState<boolean>(true);
  const [showFlowVectors, setShowFlowVectors] = useState<boolean>(true);

  const allSites = useMemo(() => Object.values(MONITORED_SITES), []);
  const tierCounts = useMemo(
    () => ({
      All: allSites.length,
      Critical: allSites.filter((s) => s.riskTier === "Critical").length,
      Warning: allSites.filter((s) => s.riskTier === "Warning").length,
      Watch: allSites.filter((s) => s.riskTier === "Watch").length,
      Normal: allSites.filter((s) => s.riskTier === "Normal").length,
    }),
    [allSites]
  );

  const visibleAlertSites = useMemo(
    () => (alertFilter === "All" ? allSites : allSites.filter((s) => s.riskTier === alertFilter)),
    [allSites, alertFilter]
  );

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

  // Fetch genuine NASA CMR granules for Siachen
  const loadCmrFeed = useCallback(async (dataset: string) => {
    setFeedLoading(true);
    setFeedError(null);
    try {
      const params = new URLSearchParams({
        dataset,
        startDate: "2025-01-01",
        endDate: "2026-12-31",
        pageSize: "8",
      });
      const res = await fetch(`/api/nasa-search?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) {
        setFeedError(data.error || `NASA CMR returned HTTP ${res.status}`);
        setCmrFeed(null);
      } else {
        setCmrFeed({
          status: data.status,
          totalHits: data.totalHits ?? 0,
          granules: data.granules ?? [],
          retrievedAt: data.retrievedAt ?? new Date().toISOString(),
        });
      }
    } catch {
      setFeedError("Unable to reach /api/nasa-search. Check network connectivity.");
      setCmrFeed(null);
    } finally {
      setFeedLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams({
      dataset: feedDataset,
      startDate: "2025-01-01",
      endDate: "2026-12-31",
      pageSize: "8",
    });
    fetch(`/api/nasa-search?${params.toString()}`)
      .then(async (res) => {
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok) {
          setFeedError(data.error || `NASA CMR returned HTTP ${res.status}`);
          setCmrFeed(null);
        } else {
          setFeedError(null);
          setCmrFeed({
            status: data.status,
            totalHits: data.totalHits ?? 0,
            granules: data.granules ?? [],
            retrievedAt: data.retrievedAt ?? new Date().toISOString(),
          });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setFeedError("Unable to reach /api/nasa-search. Check network connectivity.");
          setCmrFeed(null);
        }
      })
      .finally(() => {
        if (!cancelled) setFeedLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [feedDataset]);

  // Mouse Handlers for Map Dragging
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

  const focusSite = (siteId: string) => {
    setSelectedSiteId(siteId);
    const site = MONITORED_SITES[siteId];
    if (site && mapRef.current) {
      const rect = mapRef.current.getBoundingClientRect();
      const targetX = (site.focalPoint.x / 800) * rect.width;
      const targetY = (site.focalPoint.y / 500) * rect.height;
      setZoom(1.4);
      setPan({
        x: rect.width / 2 - targetX * 1.4,
        y: rect.height / 2 - targetY * 1.4,
      });
    }
  };

  const epochLabel =
    epochYear >= 2024.0
      ? `${epochYear % 1 === 0 ? "Jan" : "Jul"} ${Math.floor(epochYear)} (HLSL30/ATL06 Derived on /time-series)`
      : `${epochYear % 1 === 0 ? "Jan" : "Jul"} ${Math.floor(epochYear)} (Synthetic Baseline)`;

  return (
    <div className="flex-1 flex flex-col h-[calc(100vh-52px)] overflow-hidden p-3.5 bg-[#080c14] text-slate-200 select-none">
      {/* MAIN WORKSPACE: GEOSPATIAL INTELLIGENCE MAP (68%) & LIVE NASA CMR + ADVISORY PANEL (32%) */}
      <div className="flex-1 grid grid-cols-1 xl:grid-cols-12 gap-3.5 h-full min-h-0 overflow-hidden">
        {/* LEFT: EXPANSIVE GEOSPATIAL MAP CANVAS (COL-SPAN-8) */}
        <div className="xl:col-span-8 flex flex-col h-full min-h-0 rounded-xl bg-slate-900/70 border border-slate-800 overflow-hidden relative shadow-xl backdrop-blur-md">
          {/* Floating Map Top Control Bar */}
          <div className="absolute top-3.5 left-3.5 right-3.5 z-20 flex flex-wrap items-center justify-between gap-3 pointer-events-none">
            {/* Visualization Mode Pills */}
            <div className="pointer-events-auto flex items-center p-1 rounded-lg bg-slate-950/85 backdrop-blur-md border border-slate-700/60 shadow-lg gap-1">
              <button
                onClick={() => setActiveLayer("optical")}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                  activeLayer === "optical"
                    ? "bg-sky-500 text-white shadow-sm"
                    : "text-slate-300 hover:text-white hover:bg-slate-800/80"
                }`}
              >
                <span className="material-symbols-outlined text-[15px]">satellite_alt</span>
                <span>Optical Preview</span>
              </button>

              <button
                onClick={() => setActiveLayer("ndsi")}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                  activeLayer === "ndsi"
                    ? "bg-sky-500 text-white shadow-sm"
                    : "text-slate-300 hover:text-white hover:bg-slate-800/80"
                }`}
              >
                <span className="material-symbols-outlined text-[15px]">ac_unit</span>
                <span>NDSI Overlay</span>
              </button>

              <button
                onClick={() => setActiveLayer("ndwi")}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                  activeLayer === "ndwi"
                    ? "bg-cyan-500 text-slate-950 shadow-sm"
                    : "text-slate-300 hover:text-white hover:bg-slate-800/80"
                }`}
              >
                <span className="material-symbols-outlined text-[15px]">water</span>
                <span>NDWI Overlay</span>
              </button>

              <button
                onClick={() => setActiveLayer("dem")}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                  activeLayer === "dem"
                    ? "bg-amber-500 text-slate-950 shadow-sm"
                    : "text-slate-300 hover:text-white hover:bg-slate-800/80"
                }`}
              >
                <span className="material-symbols-outlined text-[15px]">layers</span>
                <span>Elevation Relief</span>
              </button>

              <div className="w-px h-4 bg-slate-700 mx-0.5" />

              <button
                onClick={() => setShowFlowVectors(!showFlowVectors)}
                className={`flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium transition-all ${
                  showFlowVectors
                    ? "bg-sky-500/20 text-sky-300 border border-sky-500/30"
                    : "text-slate-400 hover:text-white"
                }`}
                title="Toggle Schematic Flow Vectors"
              >
                <span className="material-symbols-outlined text-[14px]">trending_flat</span>
                <span>Vectors</span>
              </button>

              <button
                onClick={() => setShowBasinPolygons(!showBasinPolygons)}
                className={`flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium transition-all ${
                  showBasinPolygons
                    ? "bg-amber-500/20 text-amber-300 border border-amber-500/30"
                    : "text-slate-400 hover:text-white"
                }`}
                title="Toggle Schematic Basin Masks"
              >
                <span className="material-symbols-outlined text-[14px]">water_drop</span>
                <span>Basins</span>
              </button>
            </div>

            {/* Map View Coordinates & Zoom HUD */}
            <div className="pointer-events-auto flex items-center gap-2">
              <div className="flex items-center px-3 py-1.5 rounded-lg bg-slate-950/85 backdrop-blur-md border border-slate-700/60 shadow-lg text-xs font-mono text-slate-300">
                <span className="text-sky-400 mr-2 font-medium">Siachen Schematic</span>
                <span className="text-slate-500 mr-2">|</span>
                <span className="text-slate-200">{selectedSite.elevation}</span>
              </div>

              <div className="flex items-center rounded-lg bg-slate-950/85 backdrop-blur-md border border-slate-700/60 shadow-lg p-1 text-slate-300">
                <button
                  onClick={() => setZoom((prev) => Math.min(prev * 1.25, 3.5))}
                  className="w-7 h-7 flex items-center justify-center hover:bg-slate-800 rounded text-slate-300 hover:text-white"
                  title="Zoom In"
                >
                  <span className="material-symbols-outlined text-[17px]">add</span>
                </button>
                <button
                  onClick={() => setZoom((prev) => Math.max(prev * 0.8, 0.75))}
                  className="w-7 h-7 flex items-center justify-center hover:bg-slate-800 rounded text-slate-300 hover:text-white"
                  title="Zoom Out"
                >
                  <span className="material-symbols-outlined text-[17px]">remove</span>
                </button>
                <div className="w-px h-4 bg-slate-700 mx-0.5" />
                <button
                  onClick={resetView}
                  className="w-7 h-7 flex items-center justify-center hover:bg-slate-800 rounded text-slate-300 hover:text-white"
                  title="Reset View"
                >
                  <span className="material-symbols-outlined text-[17px]">center_focus_strong</span>
                </button>
              </div>
            </div>
          </div>

          {/* Interactive Schematic Canvas with Pan & Zoom */}
          <div
            ref={mapRef}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
            onWheel={handleWheel}
            className={`relative w-full flex-1 min-h-[440px] bg-[#050810] flex items-center justify-center overflow-hidden ${
              isDragging ? "cursor-grabbing" : "cursor-grab"
            }`}
          >
            {/* Active Compare Mode Banner */}
            {compareMode !== "none" && (
              <div className="absolute top-16 left-4 z-20 px-3 py-1.5 rounded-lg bg-sky-500/15 border border-sky-500/40 backdrop-blur-md text-[11px] font-mono text-sky-200 flex items-center gap-2">
                <span className="material-symbols-outlined text-[14px] text-sky-400">compare</span>
                <span>
                  {compareMode === "t12"
                    ? "Comparing selected epoch vs. T-12 Months (Visual baseline overlay)"
                    : "Comparing selected epoch vs. Baseline 2020 (719.0 km² ref)"}
                </span>
                <Link href="/investigate" className="underline text-sky-300 hover:text-white ml-1">
                  Open Swipe View
                </Link>
              </div>
            )}

            <div
              className="relative w-full h-full origin-center transition-transform duration-75 ease-out"
              style={{
                transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              }}
            >
              {/* Schematic Valley Basemap */}
              <div
                className={`absolute inset-0 w-full h-full bg-cover bg-center transition-all duration-500 ${
                  activeLayer === "ndsi"
                    ? "opacity-55 saturate-150 contrast-125 filter hue-rotate-180"
                    : activeLayer === "ndwi"
                    ? "opacity-60 saturate-200 contrast-125 filter hue-rotate-90"
                    : activeLayer === "dem"
                    ? "opacity-60 saturate-50 contrast-150 filter invert"
                    : "opacity-55"
                }`}
                style={{
                  backgroundImage: `url('/images/glof-valley-sat.jpg')`,
                }}
              />

              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-transparent to-slate-950/50 pointer-events-none" />

              {/* Schematic SVG Vector Overlay */}
              <svg
                className="absolute inset-0 w-full h-full pointer-events-none"
                preserveAspectRatio="xMidYMid slice"
                viewBox="0 0 800 500"
              >
                <defs>
                  <linearGradient id="teramGradClean" x1="0%" x2="100%" y1="0%" y2="100%">
                    <stop offset="0%" stopColor="#0284c7" stopOpacity="0.85" />
                    <stop offset="100%" stopColor="#0369a1" stopOpacity="0.4" />
                  </linearGradient>
                  <linearGradient id="siachenGradClean" x1="0%" x2="0%" y1="0%" y2="100%">
                    <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.25" />
                    <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.05" />
                  </linearGradient>
                </defs>

                {/* Schematic ICESat-2 Ground Track */}
                <line
                  opacity="0.35"
                  stroke="#38bdf8"
                  strokeDasharray="4,6"
                  strokeWidth="1.2"
                  x1="80"
                  x2="720"
                  y1="20"
                  y2="480"
                />
                <text
                  fill="#38bdf8"
                  fontFamily="Space Grotesk, monospace"
                  fontSize="10"
                  opacity="0.6"
                  x="560"
                  y="420"
                >
                  ICESat-2 ATL06 Track Corridor (Schematic)
                </text>

                {/* SIACHEN GLACIER MAIN SERPENTINE TRUNK */}
                <g
                  onClick={() => focusSite("siachen_trunk")}
                  className="pointer-events-auto cursor-pointer group"
                >
                  <path
                    className="transition-all duration-300 group-hover:stroke-sky-300 group-hover:fill-opacity-40"
                    d="M 330,80 Q 370,160 380,240 T 360,340 T 325,430 L 290,420 Q 320,330 330,240 T 300,100 Z"
                    fill="url(#siachenGradClean)"
                    stroke="#38bdf8"
                    strokeDasharray="6,4"
                    strokeWidth="1.8"
                  />

                  {showFlowVectors && (
                    <>
                      <path
                        d="M 345,210 L 348,245 M 348,245 L 343,238 M 348,245 L 353,238"
                        stroke="#38bdf8"
                        strokeLinecap="round"
                        strokeWidth="2"
                      />
                      <path
                        d="M 350,300 L 346,335 M 346,335 L 341,328 M 346,335 L 351,328"
                        stroke="#38bdf8"
                        strokeLinecap="round"
                        strokeWidth="2"
                      />
                    </>
                  )}

                  <circle cx="340" cy="180" fill="#38bdf8" r="4" />
                  <circle
                    cx="340"
                    cy="180"
                    fill="none"
                    opacity="0.5"
                    r="10"
                    stroke="#38bdf8"
                    strokeWidth="1.2"
                  />
                </g>

                {/* TERAM SHEHR TRIBUTARY & SUBGLACIAL RESERVOIR */}
                {showBasinPolygons && (
                  <g
                    onClick={() => focusSite("teram_shehr")}
                    className="pointer-events-auto cursor-pointer group"
                  >
                    <path
                      d="M 450,230 Q 530,240 590,220 T 660,260 T 630,315 L 500,320 T 440,280 Z"
                      fill="#f43f5e"
                      fillOpacity="0.1"
                      stroke="#f43f5e"
                      strokeDasharray="4,4"
                      strokeWidth="1.5"
                    />

                    <path
                      d="M 465,255 C 490,245 520,248 540,262 C 555,275 545,298 520,304 C 490,310 460,300 455,278 Z"
                      fill="url(#teramGradClean)"
                      stroke="#0ea5e9"
                      strokeWidth="1.8"
                    />

                    <circle cx="455" cy="275" fill="#f43f5e" r="4.5" />
                    <circle
                      cx="455"
                      cy="275"
                      fill="none"
                      opacity="0.7"
                      r="12"
                      stroke="#f43f5e"
                      strokeWidth="1.2"
                    />
                  </g>
                )}

                {/* SALTORO RIDGE SERAC WALL */}
                <g
                  onClick={() => focusSite("saltoro_ridge")}
                  className="pointer-events-auto cursor-pointer group"
                >
                  <path
                    d="M 170,100 Q 190,160 195,230 T 185,320 L 160,310 Q 170,230 165,150 Z"
                    fill="#f59e0b"
                    fillOpacity="0.12"
                    stroke="#f59e0b"
                    strokeDasharray="5,4"
                    strokeWidth="1.5"
                  />
                  <circle cx="182" cy="180" fill="#f59e0b" r="4" />
                </g>

                {/* NUBRA VALLEY SNOUT */}
                <g
                  onClick={() => focusSite("nubra_snout")}
                  className="pointer-events-auto cursor-pointer group"
                >
                  <circle cx="310" cy="430" fill="#38bdf8" r="4" />
                  <path
                    d="M 310,430 Q 320,460 300,490"
                    fill="none"
                    stroke="#38bdf8"
                    strokeWidth="2.5"
                    strokeDasharray="3,3"
                  />
                </g>
              </svg>

              {/* Site Marker Pills */}
              <div
                onClick={() => focusSite("saltoro_ridge")}
                className="absolute left-[18%] top-[34%] pointer-events-auto cursor-pointer"
              >
                <div
                  className={`flex items-center gap-2 px-2.5 py-1 rounded-lg backdrop-blur-md border shadow-md transition-all ${
                    selectedSiteId === "saltoro_ridge"
                      ? "bg-amber-500/20 border-amber-400 ring-1 ring-amber-400/50"
                      : "bg-slate-950/85 border-amber-500/40 hover:bg-slate-900"
                  }`}
                >
                  <span className="w-2 h-2 rounded-full bg-amber-400" />
                  <span className="text-xs font-medium text-slate-200">Saltoro Hanging Wall</span>
                </div>
              </div>

              <div
                onClick={() => focusSite("siachen_trunk")}
                className="absolute left-[38%] top-[22%] pointer-events-auto cursor-pointer"
              >
                <div
                  className={`flex items-center gap-2 px-2.5 py-1 rounded-lg backdrop-blur-md border shadow-md transition-all ${
                    selectedSiteId === "siachen_trunk"
                      ? "bg-sky-500/20 border-sky-400 ring-1 ring-sky-400/50"
                      : "bg-slate-950/85 border-sky-500/40 hover:bg-slate-900"
                  }`}
                >
                  <span className="w-2 h-2 rounded-full bg-sky-400" />
                  <span className="text-xs font-medium text-slate-200">Siachen Trunk [SM-01]</span>
                </div>
              </div>
            </div>

            {/* Provenance Footer Badge (Bottom-Left) */}
            <div className="absolute left-4 bottom-4 z-20 px-2.5 py-1 rounded-lg bg-slate-950/85 border border-slate-800 text-[10px] font-mono text-slate-400">
              Schematic Basin Map &amp; Synthetic Site Baselines • Live NASA CMR in Right Panel &amp;{" "}
              <Link href="/observations" className="text-sky-400 underline hover:text-sky-300">
                Observations
              </Link>
            </div>

            {/* Floating Site Inspector Card (Bottom-Right HUD) */}
            <div className="absolute right-4 bottom-4 z-20 w-80 rounded-xl bg-slate-950/90 backdrop-blur-md border border-slate-700/70 p-4 shadow-2xl transition-all">
              <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                <div className="flex items-center gap-2 min-w-0">
                  <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${selectedTierStyle.dot}`} />
                  <span className="font-medium text-xs text-white truncate">
                    {selectedSite.name}
                  </span>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-[9px] font-semibold font-mono uppercase shrink-0 ${selectedTierStyle.badge}`}
                >
                  {selectedSite.riskTier} • {selectedSite.dataType}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 mt-3 mb-2">
                <div className="p-2 rounded-lg bg-slate-900/60 border border-slate-800/80 flex flex-col">
                  <span className="text-[9px] text-slate-400 uppercase font-medium">Scenario Volume</span>
                  <span className="text-xs font-mono font-bold text-white mt-0.5">{selectedSite.volume}</span>
                  <span className="text-[9px] font-mono text-amber-400">{selectedSite.volumeTrend}</span>
                </div>

                <div className="p-2 rounded-lg bg-slate-900/60 border border-slate-800/80 flex flex-col">
                  <span className="text-[9px] text-slate-400 uppercase font-medium">Thinning Rate</span>
                  <span className="text-xs font-mono font-bold text-sky-400 mt-0.5">
                    {selectedSite.displacement}
                  </span>
                  <span className="text-[9px] text-slate-400 font-mono">{selectedSite.dataType}</span>
                </div>
              </div>

              <p className="text-[11px] text-slate-300 line-clamp-2 mb-3 leading-relaxed">
                {selectedSite.description}
              </p>

              <div className="flex items-center gap-2">
                <Link
                  href="/investigate"
                  className="flex-1 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-white text-xs font-medium text-center transition-all shadow-sm flex items-center justify-center gap-1"
                >
                  <span>Investigate Site</span>
                  <span className="material-symbols-outlined text-[13px]">arrow_forward</span>
                </Link>
                <Link
                  href="/glof-modeling"
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium transition-all"
                  title="Experimental GLOF Simulator"
                >
                  GLOF Sim
                </Link>
              </div>
            </div>
          </div>

          {/* Bottom Time-Scrubber Timeline Strip */}
          <div className="px-5 py-3 bg-slate-950/80 border-t border-slate-800/80 flex items-center gap-4 z-20 shrink-0">
            <button
              onClick={() => setIsPlaying(!isPlaying)}
              className="w-8 h-8 rounded-full bg-sky-500/20 hover:bg-sky-500/30 border border-sky-500/40 text-sky-400 flex items-center justify-center transition-all shadow-sm active:scale-95"
              title={isPlaying ? "Pause Playback" : "Play 6-Month Timeline"}
            >
              <span className="material-symbols-outlined text-[18px]">
                {isPlaying ? "pause" : "play_arrow"}
              </span>
            </button>

            <div className="flex items-center gap-2 text-xs font-mono shrink-0">
              <span className="text-slate-400">2017</span>
              <span className="text-slate-600">/</span>
              <span className="text-sky-300 font-semibold">{epochLabel}</span>
            </div>

            <div className="flex-1 relative flex items-center">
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

            <div className="flex items-center gap-1 bg-slate-900/90 px-1.5 py-1 rounded-lg border border-slate-800 text-xs font-mono shrink-0">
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

        {/* RIGHT: PROVISIONAL ADVISORIES & LIVE NASA CMR GRANULES (COL-SPAN-4) */}
        <div className="xl:col-span-4 flex flex-col gap-3.5 overflow-hidden min-h-0">
          {/* ACTIVE ADVISORIES SECTION (DYNAMICALLY RENDERED FOR ALL MATCHING SITES) */}
          <div className="flex flex-col gap-2 max-h-[48%] overflow-hidden">
            <div className="flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[17px] text-rose-400">
                  crisis_alert
                </span>
                <span className="font-heading text-sm font-semibold text-white">
                  Provisional Advisories (SYNTHETIC)
                </span>
              </div>

              <div className="flex items-center gap-1 text-[10px] font-mono">
                {(["All", "Critical", "Warning", "Watch"] as const).map((tier) => (
                  <button
                    key={tier}
                    onClick={() => setAlertFilter(tier)}
                    className={`px-2 py-0.5 rounded transition-colors ${
                      alertFilter === tier
                        ? tier === "Critical"
                          ? "bg-rose-500/20 text-rose-300 font-medium"
                          : tier === "Warning"
                          ? "bg-amber-500/20 text-amber-300 font-medium"
                          : tier === "Watch"
                          ? "bg-sky-500/20 text-sky-300 font-medium"
                          : "bg-slate-800 text-white font-medium"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    {tier} ({tierCounts[tier]})
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-y-auto space-y-2 pr-1">
              {visibleAlertSites.map((site) => {
                const style = RISK_TIER_DEFINITIONS[site.riskTier].styles;
                const isSelected = selectedSiteId === site.id;
                return (
                  <div
                    key={site.id}
                    onClick={() => focusSite(site.id)}
                    className={`p-3 rounded-xl bg-slate-900/60 border transition-all flex flex-col gap-1.5 shadow-sm relative overflow-hidden cursor-pointer backdrop-blur-md ${
                      isSelected ? style.borderActive : "border-slate-800 hover:border-slate-700"
                    }`}
                  >
                    <div className={`absolute top-0 left-0 bottom-0 w-1 ${style.accentBar}`} />
                    <div className="flex items-center justify-between gap-2 pl-1">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className={`px-1.5 py-0.2 rounded text-[9px] font-mono font-bold uppercase ${style.badge}`}>
                          {site.riskTier}
                        </span>
                        <span className="text-xs font-semibold text-white truncate">{site.name}</span>
                      </div>
                      <span className="text-[9px] font-mono text-slate-400 shrink-0">
                        {site.dataType}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-300 leading-relaxed pl-1 line-clamp-2">
                      {site.description}
                    </p>
                    <div className="flex items-center justify-between pt-1 pl-1 text-[10px] font-mono">
                      <span className="text-slate-400">
                        Lake +{site.metrics.lakeExpansion6mPct ?? "N/A"}% • Retreat {site.metrics.retreatRateMPerYr ?? "N/A"} m/yr
                      </span>
                      <Link
                        href="/alerts"
                        className="text-sky-400 hover:text-sky-300 font-sans font-medium flex items-center gap-0.5"
                      >
                        <span>Evaluate</span>
                        <span className="material-symbols-outlined text-[12px]">arrow_forward</span>
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* LIVE NASA CMR GRANULE FEED (REPLACES FABRICATED RANDOM TELEMETRY) */}
          <div className="flex-1 flex flex-col rounded-xl bg-slate-900/60 border border-slate-800 p-3.5 overflow-hidden shadow-sm min-h-[220px] backdrop-blur-md">
            <div className="flex items-center justify-between pb-2.5 border-b border-slate-800 shrink-0">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[16px] text-sky-400">satellite_alt</span>
                <span className="font-heading text-xs font-semibold text-white">
                  NASA CMR Granules (Siachen)
                </span>
                {cmrFeed && (
                  <span
                    className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-semibold ${
                      cmrFeed.status === "LIVE"
                        ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                        : cmrFeed.status === "CACHED"
                        ? "bg-sky-500/15 text-sky-300 border border-sky-500/30"
                        : "bg-amber-500/15 text-amber-300 border border-amber-500/30"
                    }`}
                  >
                    {cmrFeed.status}
                  </span>
                )}
              </div>

              <button
                onClick={() => loadCmrFeed(feedDataset)}
                disabled={feedLoading}
                className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-[10px] font-mono text-slate-300 flex items-center gap-1 transition-colors"
                title="Refresh live NASA CMR metadata"
              >
                <span className="material-symbols-outlined text-[13px]">refresh</span>
                <span>{feedLoading ? "Querying..." : "Refresh"}</span>
              </button>
            </div>

            {/* Dataset Filter Tabs */}
            <div className="flex items-center gap-1 py-2 shrink-0 text-[10px] font-mono">
              {(["all", "Landsat 8/9", "ICESat-2", "MODIS"] as const).map((ds) => (
                <button
                  key={ds}
                  onClick={() => setFeedDataset(ds)}
                  className={`px-2 py-0.5 rounded transition-colors ${
                    feedDataset === ds
                      ? "bg-sky-500/20 text-sky-300 border border-sky-500/30"
                      : "text-slate-400 hover:text-white bg-slate-950/60"
                  }`}
                >
                  {ds === "all" ? "All NASA" : ds}
                </button>
              ))}
            </div>

            {/* Granule List / Error / Empty State */}
            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              {feedLoading && !cmrFeed ? (
                <div className="p-4 text-center text-xs font-mono text-slate-400">
                  Querying cmr.earthdata.nasa.gov for Siachen granules...
                </div>
              ) : feedError ? (
                <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 space-y-1">
                  <div className="font-mono font-semibold">NASA CMR Query Failed</div>
                  <p className="text-[11px] text-rose-200/80">{feedError}</p>
                </div>
              ) : cmrFeed && cmrFeed.granules.length === 0 ? (
                <div className="p-4 text-center text-xs font-mono text-slate-400">
                  No matching NASA granules found for the selected filter.
                </div>
              ) : (
                cmrFeed?.granules.map((g) => (
                  <div
                    key={g.id}
                    className="p-2.5 rounded-lg bg-slate-950/75 border border-slate-800/90 hover:border-slate-700 transition-colors space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                      <span className="px-1.5 py-0.2 rounded bg-sky-500/15 text-sky-300 border border-sky-500/25">
                        {g.dataset}
                      </span>
                      <span className="text-slate-400">Acq: {g.timeStart.slice(0, 10)}</span>
                    </div>
                    <div className="text-[11px] font-mono text-slate-200 truncate" title={g.title}>
                      {g.title}
                    </div>
                    <div className="flex items-center justify-between text-[9.5px] font-mono text-slate-500">
                      <span>{g.collectionId}</span>
                      <span>
                        {g.cloudCover !== null ? `Cloud ${g.cloudCover}%` : g.granuleSizeMb ? `${g.granuleSizeMb} MB` : "Metadata"}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="pt-2 mt-1 border-t border-slate-800/80 flex items-center justify-between text-[10px] font-mono text-slate-500 shrink-0">
              <span>
                {cmrFeed
                  ? `${cmrFeed.totalHits.toLocaleString()} hits • ${cmrFeed.retrievedAt.slice(11, 19)} UTC`
                  : "Periodic satellite revisit"}
              </span>
              <Link href="/observations" className="text-sky-400 hover:text-sky-300">
                Inspect Granules →
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
