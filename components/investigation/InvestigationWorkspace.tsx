"use client";

import React, { useState, useEffect, useRef, useMemo } from "react";
import Link from "next/link";
import {
  MONITORED_SITES,
  RISK_TIER_DEFINITIONS,
  SIACHEN_HISTORICAL_RECORDS,
  type MonitoredSite,
  type RiskTier,
} from "@/lib/gmews-data";

const PRESET_STORAGE_KEY = "gmews_investigation_preset_v1";

export default function InvestigationWorkspace() {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const [viewportWidth, setViewportWidth] = useState<number>(1200);

  // Pan & Zoom Engine State
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [dragStart, setDragStart] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  // Live cursor coordinates across Siachen bbox (76.75..77.45 E, 35.15..35.75 N)
  const [cursorCoords, setCursorCoords] = useState<{ lat: string; lon: string; elev: string }>({
    lat: "35.420° N",
    lon: "77.100° E",
    elev: "~5,360 m (est)",
  });

  // Measuring Tool State
  const [isMeasuring, setIsMeasuring] = useState<boolean>(false);
  const [measurePoints, setMeasurePoints] = useState<{ x: number; y: number }[]>([]);

  // Split Swipe Comparison Tool State (Default: Jul 2020 vs Jul 2024 — both populated baselines)
  const [comparisonMode, setComparisonMode] = useState<"split" | "single">("split");
  const [splitPos, setSplitPos] = useState<number>(50);
  const [isDraggingSplit, setIsDraggingSplit] = useState<boolean>(false);
  const [beforeSnapId, setBeforeSnapId] = useState<string>("siachen-2020-07");
  const [afterSnapId, setAfterSnapId] = useState<string>("siachen-2024-07");

  // Spectral Mode & Overlays
  const [spectralMode, setSpectralMode] = useState<"optical" | "ndsi" | "ndwi" | "dem">("optical");
  const [showNdsiOverlay, setShowNdsiOverlay] = useState<boolean>(true);
  const [showNdwiOverlay, setShowNdwiOverlay] = useState<boolean>(true);
  const [showIceTrack, setShowIceTrack] = useState<boolean>(true);

  // Authentic NASA HLSL30 Public Browse URL (fetched live on mount)
  const [nasaBrowseUrl, setNasaBrowseUrl] = useState<string | null>(null);
  const [nasaBrowseDate, setNasaBrowseDate] = useState<string | null>(null);
  const [useNasaBackdrop, setUseNasaBackdrop] = useState<boolean>(true);

  // Drawers & Target State (Unified with MONITORED_SITES)
  const allSites = useMemo(() => Object.values(MONITORED_SITES), []);
  const [selectedSiteId, setSelectedSiteId] = useState<string>("teram_shehr");
  const selectedSite: MonitoredSite = MONITORED_SITES[selectedSiteId] ?? allSites[0];
  const [isLeftDrawerOpen, setIsLeftDrawerOpen] = useState<boolean>(true);
  const [isHudOpen, setIsHudOpen] = useState<boolean>(true);
  const [severityFilter, setSeverityFilter] = useState<"All" | RiskTier>("All");
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3000);
  };

  // Observe viewport width cleanly (avoids reading ref.current during render!)
  useEffect(() => {
    const el = mapContainerRef.current;
    if (!el) return;
    const updateWidth = () => setViewportWidth(el.clientWidth || 1200);
    updateWidth();
    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(updateWidth);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener("resize", updateWidth);
    return () => window.removeEventListener("resize", updateWidth);
  }, []);

  // Fetch latest authentic NASA HLSL30 public browse image for Siachen
  useEffect(() => {
    let cancelled = false;
    fetch("/api/nasa-search?dataset=Landsat%208/9&startDate=2025-01-01&endDate=2026-12-31&pageSize=6")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data?.granules) return;
        const withBrowse = data.granules.find((g: { browseUrl?: string | null }) => Boolean(g.browseUrl));
        if (withBrowse) {
          setNasaBrowseUrl(withBrowse.browseUrl);
          setNasaBrowseDate(withBrowse.timeStart?.slice(0, 10) ?? null);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const beforeSnap = useMemo(
    () =>
      SIACHEN_HISTORICAL_RECORDS.find((r) => r.id === beforeSnapId) ??
      SIACHEN_HISTORICAL_RECORDS[7],
    [beforeSnapId]
  );

  const afterSnap = useMemo(
    () =>
      SIACHEN_HISTORICAL_RECORDS.find((r) => r.id === afterSnapId) ??
      SIACHEN_HISTORICAL_RECORDS[15],
    [afterSnapId]
  );

  // Safe nullable deltas
  const deltaGlacierAreaKm2 =
    beforeSnap.glacierAreaKm2 !== null && afterSnap.glacierAreaKm2 !== null
      ? afterSnap.glacierAreaKm2 - beforeSnap.glacierAreaKm2
      : null;

  const deltaLakeAreaKm2 =
    beforeSnap.glacialLakeAreaKm2 !== null && afterSnap.glacialLakeAreaKm2 !== null
      ? afterSnap.glacialLakeAreaKm2 - beforeSnap.glacialLakeAreaKm2
      : null;

  const deltaElevationM =
    beforeSnap.meanSurfaceElevationM !== null && afterSnap.meanSurfaceElevationM !== null
      ? afterSnap.meanSurfaceElevationM - beforeSnap.meanSurfaceElevationM
      : null;

  // Direct pointer drag handler for before/after divider
  useEffect(() => {
    if (!isDraggingSplit) return;
    const handlePointerMove = (e: PointerEvent) => {
      if (!mapContainerRef.current) return;
      const rect = mapContainerRef.current.getBoundingClientRect();
      const pct = ((e.clientX - rect.left) / rect.width) * 100;
      setSplitPos(Math.max(5, Math.min(95, pct)));
    };
    const handlePointerUp = () => setIsDraggingSplit(false);
    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
    };
  }, [isDraggingSplit]);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (isDragging) {
      setPan({ x: e.clientX - dragStart.x, y: e.clientY - dragStart.y });
    }
    if (!mapContainerRef.current) return;
    const rect = mapContainerRef.current.getBoundingClientRect();
    const relX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const relY = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    const latDeg = 35.75 - relY * 0.6;
    const lonDeg = 76.75 + relX * 0.7;
    const estElev = Math.round(3620 + (1 - relY) * 2133);
    setCursorCoords({
      lat: `${latDeg.toFixed(3)}° N`,
      lon: `${lonDeg.toFixed(3)}° E`,
      elev: `~${estElev.toLocaleString()} m (est)`,
    });
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (isMeasuring) {
      if (!mapContainerRef.current) return;
      const rect = mapContainerRef.current.getBoundingClientRect();
      const x = ((e.clientX - rect.left - pan.x) / zoom) * (1000 / rect.width);
      const y = ((e.clientY - rect.top - pan.y) / zoom) * (800 / rect.height);
      setMeasurePoints((prev) => (prev.length >= 2 ? [{ x, y }] : [...prev, { x, y }]));
      return;
    }
    setIsDragging(true);
    setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
  };

  const handleMouseUp = () => setIsDragging(false);

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.15 : 0.87;
    setZoom((prev) => Math.min(Math.max(prev * factor, 0.75), 4.5));
  };

  const focusSite = (site: MonitoredSite) => {
    setSelectedSiteId(site.id);
    setIsHudOpen(true);
    if (mapContainerRef.current) {
      const rect = mapContainerRef.current.getBoundingClientRect();
      const targetX = (site.focalPoint.x / 800) * rect.width;
      const targetY = (site.focalPoint.y / 500) * rect.height;
      setZoom(1.45);
      setPan({
        x: rect.width / 2 - targetX * 1.45,
        y: rect.height / 2 - targetY * 1.45,
      });
    }
  };

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setMeasurePoints([]);
    setIsMeasuring(false);
  };

  // Real GeoJSON Export
  const handleExportGeoJson = () => {
    const geojson = {
      type: "FeatureCollection",
      metadata: {
        generator: "GMEWS Investigation Workspace (Team Poco)",
        exportedAt: new Date().toISOString(),
        dataType: selectedSite.dataType,
        beforeEpoch: beforeSnap.label,
        afterEpoch: afterSnap.label,
      },
      features: [
        {
          type: "Feature",
          properties: {
            id: selectedSite.id,
            name: selectedSite.name,
            code: selectedSite.code,
            riskTier: selectedSite.riskTier,
            elevation: selectedSite.elevation,
            provenance: selectedSite.provenanceNote,
          },
          geometry: {
            type: "Point",
            coordinates: [selectedSite.lon, selectedSite.lat],
          },
        },
        {
          type: "Feature",
          properties: {
            name: "Siachen Monitoring Bounding Box (NASA CMR)",
            bbox: "76.75,35.15,77.45,35.75",
          },
          geometry: {
            type: "Polygon",
            coordinates: [
              [
                [76.75, 35.15],
                [77.45, 35.15],
                [77.45, 35.75],
                [76.75, 35.75],
                [76.75, 35.15],
              ],
            ],
          },
        },
      ],
    };
    const blob = new Blob([JSON.stringify(geojson, null, 2)], { type: "application/geo+json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `gmews-${selectedSite.id}.geojson`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported gmews-${selectedSite.id}.geojson`);
  };

  // Real Triage Queue JSON Export
  const handleExportTriage = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      note: "Provisional demonstration triage targets (see provenance fields).",
      sites: allSites,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "gmews-triage-queue.json";
    a.click();
    URL.revokeObjectURL(url);
    showToast("Downloaded gmews-triage-queue.json");
  };

  // Save / Load View Preset in localStorage
  const handleSavePreset = () => {
    try {
      localStorage.setItem(
        PRESET_STORAGE_KEY,
        JSON.stringify({
          zoom,
          pan,
          spectralMode,
          showNdsiOverlay,
          showNdwiOverlay,
          beforeSnapId,
          afterSnapId,
          selectedSiteId,
        })
      );
      showToast("Saved view preset locally.");
    } catch {
      showToast("Could not save preset (localStorage restricted).");
    }
  };

  const handleLoadPreset = () => {
    try {
      const raw = localStorage.getItem(PRESET_STORAGE_KEY);
      if (!raw) {
        showToast("No saved view preset found yet.");
        return;
      }
      const p = JSON.parse(raw);
      if (typeof p.zoom === "number") setZoom(p.zoom);
      if (p.pan) setPan(p.pan);
      if (p.spectralMode) setSpectralMode(p.spectralMode);
      if (typeof p.showNdsiOverlay === "boolean") setShowNdsiOverlay(p.showNdsiOverlay);
      if (typeof p.showNdwiOverlay === "boolean") setShowNdwiOverlay(p.showNdwiOverlay);
      if (p.beforeSnapId) setBeforeSnapId(p.beforeSnapId);
      if (p.afterSnapId) setAfterSnapId(p.afterSnapId);
      if (p.selectedSiteId) setSelectedSiteId(p.selectedSiteId);
      showToast("Loaded saved view preset.");
    } catch {
      showToast("Failed to parse saved preset.");
    }
  };

  const calculateDistance = () => {
    if (measurePoints.length < 2) return null;
    const [p1, p2] = measurePoints;
    const dx = (p2.x - p1.x) * 76;
    const dy = (p2.y - p1.y) * 76;
    const distMeters = Math.round(Math.sqrt(dx * dx + dy * dy));
    return distMeters >= 1000 ? `${(distMeters / 1000).toFixed(2)} km` : `${distMeters} m`;
  };

  const getSpectralFilter = () => {
    switch (spectralMode) {
      case "ndsi":
        return "grayscale(65%) sepia(35%) hue-rotate(175deg) saturate(260%) contrast(140%)";
      case "ndwi":
        return "grayscale(50%) hue-rotate(120deg) saturate(240%) contrast(145%)";
      case "dem":
        return "hue-rotate(90deg) saturate(200%) contrast(130%)";
      default:
        return "saturate(95%) brightness(0.8) contrast(1.12)";
    }
  };

  const filteredSites = useMemo(
    () => (severityFilter === "All" ? allSites : allSites.filter((s) => s.riskTier === severityFilter)),
    [allSites, severityFilter]
  );

  const activeBackdropUrl =
    useNasaBackdrop && nasaBrowseUrl ? nasaBrowseUrl : "/images/glof-valley-sat.jpg";

  const selectedStyle = RISK_TIER_DEFINITIONS[selectedSite.riskTier].styles;

  return (
    <div className="relative w-full h-[calc(100vh-52px)] overflow-hidden select-none bg-[#050810] text-slate-200 flex">
      {/* LEFT TRIAGE DRAWER */}
      {isLeftDrawerOpen && (
        <aside className="w-80 bg-slate-950/95 border-r border-slate-800 flex flex-col z-30 shrink-0">
          <div className="p-3.5 border-b border-slate-800 flex items-center justify-between">
            <div>
              <h1 className="text-xs font-heading font-bold text-white uppercase tracking-wider">
                Siachen Investigation Triage
              </h1>
              <p className="text-[10px] font-mono text-slate-400">
                Unified MONITORED_SITES (Provisional)
              </p>
            </div>
            <button
              onClick={() => setIsLeftDrawerOpen(false)}
              className="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-800"
              title="Collapse Triage Panel"
            >
              <span className="material-symbols-outlined text-[16px]">chevron_left</span>
            </button>
          </div>

          {/* Working Severity Filter Chips */}
          <div className="px-3 py-2 border-b border-slate-800 flex items-center gap-1 text-[10px] font-mono">
            {(["All", "Critical", "Warning", "Watch"] as const).map((tier) => (
              <button
                key={tier}
                onClick={() => setSeverityFilter(tier)}
                className={`px-2 py-0.5 rounded transition-colors ${
                  severityFilter === tier
                    ? "bg-sky-500 text-slate-950 font-semibold"
                    : "bg-slate-900 text-slate-400 hover:text-white"
                }`}
              >
                {tier}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-2">
            {filteredSites.map((site) => {
              const st = RISK_TIER_DEFINITIONS[site.riskTier].styles;
              const isActive = site.id === selectedSite.id;
              return (
                <button
                  key={site.id}
                  onClick={() => focusSite(site)}
                  className={`w-full p-3 rounded-xl border text-left transition-all space-y-1.5 ${
                    isActive ? `bg-slate-800/80 ${st.borderActive}` : "bg-slate-900/60 border-slate-800 hover:border-slate-700"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-white truncate">{site.name}</span>
                    <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-mono uppercase ${st.badge}`}>
                      {site.riskTier}
                    </span>
                  </div>
                  <div className="text-[10px] font-mono text-slate-400">
                    {site.coords} • {site.elevation}
                  </div>
                  <p className="text-[11px] text-slate-300 line-clamp-2">{site.description}</p>
                </button>
              );
            })}
          </div>

          <div className="p-3 border-t border-slate-800 space-y-1.5">
            <button
              onClick={handleExportTriage}
              className="w-full py-1.5 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-mono flex items-center justify-center gap-1.5"
            >
              <span className="material-symbols-outlined text-[15px]">download</span>
              <span>Export Triage JSON</span>
            </button>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                onClick={handleSavePreset}
                className="py-1.5 px-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[10.5px] font-mono text-slate-300"
              >
                Save Preset
              </button>
              <button
                onClick={handleLoadPreset}
                className="py-1.5 px-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[10.5px] font-mono text-slate-300"
              >
                Load Preset
              </button>
            </div>
          </div>
        </aside>
      )}

      {/* MAIN MAP VIEWPORT */}
      <div
        ref={mapContainerRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onWheel={handleWheel}
        className={`relative flex-1 h-full overflow-hidden ${
          isMeasuring ? "cursor-crosshair" : isDragging ? "cursor-grabbing" : "cursor-grab"
        }`}
      >
        {!isLeftDrawerOpen && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              setIsLeftDrawerOpen(true);
            }}
            className="absolute top-3.5 left-3.5 z-30 px-2.5 py-1.5 rounded-lg bg-slate-950/90 border border-slate-700 text-xs font-mono text-slate-200 flex items-center gap-1"
          >
            <span className="material-symbols-outlined text-[16px]">chevron_right</span>
            <span>Triage</span>
          </button>
        )}

        {toastMsg && (
          <div className="absolute top-3.5 right-3.5 z-40 px-3 py-1.5 rounded-lg bg-emerald-500/20 border border-emerald-500/40 text-emerald-200 text-xs font-mono shadow-xl">
            {toastMsg}
          </div>
        )}

        {/* Pan/Zoom Canvas */}
        <div
          className="relative w-full h-full origin-center transition-transform duration-75 ease-out"
          style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}
        >
          {/* After / Base Backdrop */}
          <div
            className="absolute inset-0 w-full h-full bg-cover bg-center transition-all duration-300"
            style={{
              backgroundImage: `url('${activeBackdropUrl}')`,
              filter: getSpectralFilter(),
            }}
          />

          {/* Before Split Swipe Layer (Uses ResizeObserver viewportWidth — zero ref read in render) */}
          {comparisonMode === "split" && (
            <div
              className="absolute inset-0 overflow-hidden pointer-events-none"
              style={{ width: `${splitPos}%` }}
            >
              <div
                className="absolute inset-0 h-full bg-cover bg-center filter grayscale contrast-125 brightness-90"
                style={{
                  width: `${viewportWidth}px`,
                  backgroundImage: `url('${activeBackdropUrl}')`,
                }}
              />
              <div className="absolute top-28 left-4 px-2.5 py-1 bg-slate-950/90 border border-sky-500/40 text-sky-300 font-mono text-[10px] uppercase rounded-md shadow-md">
                BEFORE: {beforeSnap.label} (
                {beforeSnap.glacierAreaKm2 !== null
                  ? `${beforeSnap.glacierAreaKm2.toFixed(1)} km²`
                  : "UNAVAILABLE"}
                )
              </div>
            </div>
          )}

          {comparisonMode === "split" && (
            <div className="absolute top-28 right-4 px-2.5 py-1 bg-slate-950/90 border border-emerald-500/40 text-emerald-300 font-mono text-[10px] uppercase rounded-md shadow-md pointer-events-none">
              AFTER: {afterSnap.label} (
              {afterSnap.glacierAreaKm2 !== null
                ? `${afterSnap.glacierAreaKm2.toFixed(1)} km²`
                : "UNAVAILABLE"}
              )
            </div>
          )}

          {/* Schematic NDSI, NDWI & ICESat-2 Overlays */}
          <svg
            className="absolute inset-0 w-full h-full pointer-events-none"
            viewBox="0 0 1000 800"
            preserveAspectRatio="xMidYMid slice"
          >
            {showNdsiOverlay && (
              <path
                d="M250,90 C310,175 375,260 445,355 C515,445 570,530 615,650 L545,665 C490,550 435,465 360,375 C290,285 230,195 185,115 Z"
                fill="rgba(56, 189, 248, 0.16)"
                stroke="#38bdf8"
                strokeWidth="2"
                strokeDasharray="6 4"
              />
            )}
            {showNdwiOverlay && (
              <path
                d="M555,215 C605,200 655,222 664,258 C672,292 628,315 582,300 C545,288 530,235 555,215 Z"
                fill="rgba(16, 185, 129, 0.32)"
                stroke="#34d399"
                strokeWidth="2.5"
              />
            )}
            {showIceTrack && (
              <g>
                <line x1="180" y1="20" x2="820" y2="760" stroke="#38bdf8" strokeWidth="1.5" strokeDasharray="6 4" />
                <text x="640" y="650" fill="#38bdf8" className="font-mono text-[10px]">
                  ICESat-2 ATL06 Corridor (Schematic)
                </text>
              </g>
            )}
            {isMeasuring && measurePoints.length > 0 && (
              <g>
                {measurePoints.map((pt, i) => (
                  <circle key={i} cx={pt.x} cy={pt.y} r="5" fill="#4edea3" stroke="#ffffff" strokeWidth="1.5" />
                ))}
                {measurePoints.length === 2 && (
                  <>
                    <line
                      x1={measurePoints[0].x}
                      y1={measurePoints[0].y}
                      x2={measurePoints[1].x}
                      y2={measurePoints[1].y}
                      stroke="#4edea3"
                      strokeWidth="2"
                      strokeDasharray="4 4"
                    />
                    <text
                      x={(measurePoints[0].x + measurePoints[1].x) / 2}
                      y={(measurePoints[0].y + measurePoints[1].y) / 2 - 8}
                      fill="#4edea3"
                      textAnchor="middle"
                      className="font-mono text-[11px] font-bold"
                    >
                      {calculateDistance()}
                    </text>
                  </>
                )}
              </g>
            )}
          </svg>
        </div>

        {/* DRAGGABLE BEFORE/AFTER DIVIDER */}
        {comparisonMode === "split" && (
          <div
            role="slider"
            aria-label="Before and after comparison divider"
            aria-valuemin={5}
            aria-valuemax={95}
            aria-valuenow={Math.round(splitPos)}
            onPointerDown={(e) => {
              e.stopPropagation();
              setIsDraggingSplit(true);
            }}
            style={{ left: `${splitPos}%` }}
            className="absolute top-0 bottom-0 z-30 -ml-3 w-6 cursor-ew-resize flex items-center justify-center group"
            title="Drag left or right to compare Before & After epochs"
          >
            <div className="w-0.5 h-full bg-emerald-400 shadow-[0_0_14px_rgba(52,211,153,0.85)]" />
            <div className="absolute top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-slate-950/95 border-2 border-emerald-400 text-emerald-300 flex items-center justify-center shadow-xl">
              <span className="material-symbols-outlined text-[16px]">code</span>
            </div>
          </div>
        )}

        {/* TOP CONTROL BAR: EPOCH SELECTORS, DELTAS & OVERLAY TOGGLES */}
        <div
          onMouseDown={(e) => e.stopPropagation()}
          className="absolute top-3.5 left-1/2 -translate-x-1/2 z-20 flex flex-wrap items-center justify-center gap-2 px-3 py-1.5 rounded-xl bg-slate-950/92 backdrop-blur-xl border border-slate-700/80 shadow-xl text-[10px] font-mono max-w-[92%]"
        >
          <button
            onClick={() => setComparisonMode(comparisonMode === "split" ? "single" : "split")}
            className={`px-2 py-0.5 rounded border ${
              comparisonMode === "split"
                ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
                : "bg-slate-900 text-slate-400 border-slate-700"
            }`}
          >
            {comparisonMode === "split" ? "Split Swipe: ON" : "Single View"}
          </button>

          <select
            aria-label="Before observation date"
            value={beforeSnapId}
            onChange={(e) => setBeforeSnapId(e.target.value)}
            className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-sky-300"
          >
            {SIACHEN_HISTORICAL_RECORDS.map((r) => (
              <option key={r.id} value={r.id}>
                Before: {r.label}
                {r.retrievalStatus === "UNAVAILABLE" ? " (Unprocessed)" : ""}
              </option>
            ))}
          </select>
          <span className="text-slate-500">→</span>
          <select
            aria-label="After observation date"
            value={afterSnapId}
            onChange={(e) => setAfterSnapId(e.target.value)}
            className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-emerald-300"
          >
            {SIACHEN_HISTORICAL_RECORDS.map((r) => (
              <option key={r.id} value={r.id}>
                After: {r.label}
                {r.retrievalStatus === "UNAVAILABLE" ? " (Unprocessed)" : ""}
              </option>
            ))}
          </select>

          <span className="text-amber-300">
            ΔArea: {deltaGlacierAreaKm2 !== null ? `${deltaGlacierAreaKm2 >= 0 ? "+" : ""}${deltaGlacierAreaKm2.toFixed(1)} km²` : "N/A"}
          </span>
          <span className="text-rose-300">
            ΔLake: {deltaLakeAreaKm2 !== null ? `${deltaLakeAreaKm2 >= 0 ? "+" : ""}${deltaLakeAreaKm2.toFixed(2)} km²` : "N/A"}
          </span>
          <span className="text-sky-300">
            ΔElev: {deltaElevationM !== null ? `${deltaElevationM >= 0 ? "+" : ""}${deltaElevationM.toFixed(1)} m` : "N/A"}
          </span>

          <button
            onClick={() => setShowNdsiOverlay((v) => !v)}
            className={`px-2 py-0.5 rounded border ${
              showNdsiOverlay ? "bg-sky-500/20 text-sky-300 border-sky-500/40" : "bg-slate-900 text-slate-400 border-slate-700"
            }`}
          >
            NDSI
          </button>
          <button
            onClick={() => setShowNdwiOverlay((v) => !v)}
            className={`px-2 py-0.5 rounded border ${
              showNdwiOverlay ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40" : "bg-slate-900 text-slate-400 border-slate-700"
            }`}
          >
            NDWI
          </button>
          <button
            onClick={() => setShowIceTrack((v) => !v)}
            className={`px-2 py-0.5 rounded border ${
              showIceTrack ? "bg-cyan-500/20 text-cyan-300 border-cyan-500/40" : "bg-slate-900 text-slate-400 border-slate-700"
            }`}
          >
            ATL06
          </button>
          <button
            onClick={() => setUseNasaBackdrop((v) => !v)}
            disabled={!nasaBrowseUrl}
            className={`px-2 py-0.5 rounded border disabled:opacity-40 ${
              useNasaBackdrop && nasaBrowseUrl
                ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
                : "bg-slate-900 text-slate-400 border-slate-700"
            }`}
            title={nasaBrowseDate ? `Authentic NASA HLSL30 browse image acquired ${nasaBrowseDate}` : "Loading NASA browse image"}
          >
            {nasaBrowseUrl && useNasaBackdrop ? `NASA Browse (${nasaBrowseDate})` : "Schematic Backdrop"}
          </button>
        </div>

        {/* OBJECT HUD POPOVER */}
        {isHudOpen && (
          <div
            onMouseDown={(e) => e.stopPropagation()}
            className="absolute right-4 bottom-16 w-88 bg-slate-950/92 backdrop-blur-xl rounded-xl shadow-2xl p-4 z-30 border border-slate-700/70 space-y-3"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-1.5">
                  <span className={`w-2 h-2 rounded-full ${selectedStyle.dot}`} />
                  <span className={`text-[10px] font-mono uppercase font-semibold ${selectedStyle.text}`}>
                    {selectedSite.riskTier} • {selectedSite.dataType}
                  </span>
                </div>
                <h2 className="text-sm font-semibold text-white mt-0.5">{selectedSite.name}</h2>
                <span className="text-[10.5px] font-mono text-slate-400">
                  {selectedSite.coords} • {selectedSite.elevation}
                </span>
              </div>
              <button
                onClick={() => setIsHudOpen(false)}
                className="text-slate-400 hover:text-white p-1 rounded hover:bg-slate-800"
              >
                <span className="material-symbols-outlined text-[16px]">close</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs font-mono">
              <div className="p-2 rounded-lg bg-slate-900 border border-slate-800">
                <span className="text-[9px] text-slate-500 uppercase block">6-Mo Lake Δ</span>
                <span className="text-sm font-bold text-amber-300">
                  {selectedSite.metrics.lakeExpansion6mPct !== null
                    ? `+${selectedSite.metrics.lakeExpansion6mPct}%`
                    : "N/A"}
                </span>
              </div>
              <div className="p-2 rounded-lg bg-slate-900 border border-slate-800">
                <span className="text-[9px] text-slate-500 uppercase block">Thinning Rate</span>
                <span className="text-sm font-bold text-sky-300">
                  {selectedSite.metrics.elevationThinningMPerYr !== null
                    ? `-${selectedSite.metrics.elevationThinningMPerYr} m/yr`
                    : "N/A"}
                </span>
              </div>
            </div>

            <p className="text-[11px] text-slate-300 leading-relaxed">{selectedSite.description}</p>

            {/* ALL 3 ACTION BUTTONS ACTUALLY WORK */}
            <div className="grid grid-cols-3 gap-1.5 pt-1">
              <Link
                href="/observations"
                className="flex items-center justify-center gap-1 py-1.5 px-2 bg-sky-500 hover:bg-sky-400 text-slate-950 rounded-lg font-mono text-[10px] font-semibold"
              >
                <span className="material-symbols-outlined text-[13px]">satellite_alt</span>
                <span>NASA CMR</span>
              </Link>
              <Link
                href="/glof-modeling"
                className="flex items-center justify-center gap-1 py-1.5 px-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg font-mono text-[10px]"
              >
                <span className="material-symbols-outlined text-[13px]">schema</span>
                <span>GLOF Sim</span>
              </Link>
              <button
                onClick={handleExportGeoJson}
                className="flex items-center justify-center gap-1 py-1.5 px-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg font-mono text-[10px]"
              >
                <span className="material-symbols-outlined text-[13px]">download</span>
                <span>GeoJSON</span>
              </button>
            </div>
          </div>
        )}

        {/* BOTTOM TOOL BAR */}
        <div
          onMouseDown={(e) => e.stopPropagation()}
          className="absolute bottom-3 left-3 right-3 z-20 flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-slate-950/90 border border-slate-800 text-[10.5px] font-mono text-slate-300"
        >
          <div className="flex items-center gap-3">
            <span>
              {cursorCoords.lat} • {cursorCoords.lon} • {cursorCoords.elev}
            </span>
            <span className="hidden sm:inline text-slate-500">|</span>
            <span className="hidden sm:inline text-amber-300/90">
              {beforeSnap.retrievalStatus === "UNAVAILABLE" || afterSnap.retrievalStatus === "UNAVAILABLE"
                ? "Selected 2025–2026 epoch has CMR granules only (metrics unavailable)"
                : "2017–2024 deltas from presentation baseline (SYNTHETIC)"}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {(["optical", "ndsi", "ndwi", "dem"] as const).map((m) => (
              <button
                key={m}
                onClick={() => setSpectralMode(m)}
                className={`px-2 py-0.5 rounded uppercase ${
                  spectralMode === m ? "bg-sky-500 text-slate-950 font-bold" : "bg-slate-900 text-slate-400 hover:text-white"
                }`}
              >
                {m}
              </button>
            ))}
            <button
              onClick={() => {
                setIsMeasuring(!isMeasuring);
                setMeasurePoints([]);
              }}
              className={`px-2 py-0.5 rounded border ${
                isMeasuring ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40" : "bg-slate-900 text-slate-400 border-slate-700"
              }`}
              title="Click two points on canvas to estimate distance"
            >
              Measure
            </button>
            <button
              onClick={resetView}
              className="px-2 py-0.5 rounded bg-slate-900 text-slate-300 hover:text-white border border-slate-700"
            >
              Reset
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
