"use client";

import React, { useState, useMemo, useEffect, useCallback } from "react";
import Link from "next/link";
import { NasaDerivedSection } from "./NasaDerivedSection";
import {
  GLACIER_REGIONS,
  RISK_TIER_DEFINITIONS,
  SIACHEN_HISTORICAL_RECORDS,
  type HistoricalSnapshot,
  type NasaGranuleRecord,
} from "@/lib/gmews-data";

interface NasaSearchApiResponse {
  status: "LIVE" | "CACHED" | "UNAVAILABLE";
  totalHits: number;
  page: number;
  pageSize: number;
  totalPages: number;
  retrievedAt: string;
  authConfigured: boolean;
  notice?: string;
  error?: string;
  granules: NasaGranuleRecord[];
}

export default function TimeSeriesWorkspace() {
  // Default to populated baseline pair (Jan 2024 vs Jul 2024) while keeping 2025–2026 selectable as UNAVAILABLE
  const [baselineId, setBaselineId] = useState<string>("siachen-2024-01");
  const [targetId, setTargetId] = useState<string>("siachen-2024-07");

  const [hoveredMbYear, setHoveredMbYear] = useState<number | null>(null);
  const [selectedFaciesYear, setSelectedFaciesYear] = useState<number>(2024);
  const [faciesViewMode, setFaciesViewMode] = useState<"grouped" | "stacked">("grouped");

  // Live NASA Earthdata CMR Subsetting Panel State
  const [selectedRegionId, setSelectedRegionId] = useState<string>("siachen");
  const [bbox, setBbox] = useState<string>("76.75,35.15,77.45,35.75");
  const [startDate, setStartDate] = useState<string>("2024-01-01");
  const [endDate, setEndDate] = useState<string>("2026-12-31");
  const [dataset, setDataset] = useState<string>("Landsat 8/9");
  const [page, setPage] = useState<number>(1);
  const [isLoadingNasa, setIsLoadingNasa] = useState<boolean>(true);
  const [nasaError, setNasaError] = useState<string | null>(null);
  const [nasaResult, setNasaResult] = useState<NasaSearchApiResponse | null>(null);

  const annual2017To2024 = useMemo(() => {
    return SIACHEN_HISTORICAL_RECORDS.filter(
      (r) =>
        r.season === "July" &&
        r.year >= 2017 &&
        r.year <= 2024 &&
        r.massBalanceMweYr !== null &&
        r.facies !== null
    );
  }, []);

  const baselineSnap: HistoricalSnapshot = useMemo(
    () =>
      SIACHEN_HISTORICAL_RECORDS.find((r) => r.id === baselineId) ??
      SIACHEN_HISTORICAL_RECORDS[14],
    [baselineId]
  );

  const targetSnap: HistoricalSnapshot = useMemo(
    () =>
      SIACHEN_HISTORICAL_RECORDS.find((r) => r.id === targetId) ??
      SIACHEN_HISTORICAL_RECORDS[15],
    [targetId]
  );

  // Safe nullable delta computations
  const comparisonDeltas = useMemo(() => {
    const areaDiff =
      baselineSnap.glacierAreaKm2 !== null && targetSnap.glacierAreaKm2 !== null
        ? targetSnap.glacierAreaKm2 - baselineSnap.glacierAreaKm2
        : null;
    const areaPct =
      areaDiff !== null && baselineSnap.glacierAreaKm2
        ? (areaDiff / baselineSnap.glacierAreaKm2) * 100
        : null;

    const lakeDiff =
      baselineSnap.glacialLakeAreaKm2 !== null && targetSnap.glacialLakeAreaKm2 !== null
        ? targetSnap.glacialLakeAreaKm2 - baselineSnap.glacialLakeAreaKm2
        : null;
    const lakePct =
      lakeDiff !== null && baselineSnap.glacialLakeAreaKm2
        ? (lakeDiff / baselineSnap.glacialLakeAreaKm2) * 100
        : null;

    const elevDiff =
      baselineSnap.meanSurfaceElevationM !== null && targetSnap.meanSurfaceElevationM !== null
        ? targetSnap.meanSurfaceElevationM - baselineSnap.meanSurfaceElevationM
        : null;
    const elevPct =
      elevDiff !== null && baselineSnap.meanSurfaceElevationM
        ? (elevDiff / baselineSnap.meanSurfaceElevationM) * 100
        : null;

    return { areaDiff, areaPct, lakeDiff, lakePct, elevDiff, elevPct };
  }, [baselineSnap, targetSnap]);

  const massBalanceTrend = useMemo(() => {
    const n = annual2017To2024.length;
    const xs = annual2017To2024.map((_, i) => i);
    const ys = annual2017To2024.map((d) => d.massBalanceMweYr ?? 0);
    const sumX = xs.reduce((a, b) => a + b, 0);
    const sumY = ys.reduce((a, b) => a + b, 0);
    const sumXY = xs.reduce((acc, x, i) => acc + x * ys[i], 0);
    const sumX2 = xs.reduce((acc, x) => acc + x * x, 0);
    const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
    const intercept = (sumY - slope * sumX) / n;
    return {
      slope,
      intercept,
      yStart: intercept,
      yEnd: intercept + slope * (n - 1),
      meanMb: sumY / n,
    };
  }, [annual2017To2024]);

  const activeFaciesRecord = useMemo(() => {
    return (
      annual2017To2024.find((r) => r.year === selectedFaciesYear) ??
      annual2017To2024[annual2017To2024.length - 1]
    );
  }, [annual2017To2024, selectedFaciesYear]);

  const runNasaQuery = useCallback(
    async (qBbox: string, qStart: string, qEnd: string, qDataset: string, qPage = 1) => {
      setIsLoadingNasa(true);
      setNasaError(null);
      try {
        const params = new URLSearchParams({
          bbox: qBbox,
          startDate: qStart,
          endDate: qEnd,
          dataset: qDataset,
          page: String(qPage),
          pageSize: "6",
        });
        const res = await fetch(`/api/nasa-search?${params.toString()}`);
        const data = (await res.json()) as NasaSearchApiResponse;
        if (!res.ok) {
          setNasaError(data.error || `NASA CMR query failed (HTTP ${res.status})`);
          setNasaResult(null);
        } else {
          setNasaResult(data);
        }
      } catch {
        setNasaError("Network error reaching /api/nasa-search. No synthetic records substituted.");
        setNasaResult(null);
      } finally {
        setIsLoadingNasa(false);
      }
    },
    []
  );

  // Initial mount fetch directly inside useEffect (avoids react-hooks/set-state-in-effect lint error)
  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams({
      bbox: "76.75,35.15,77.45,35.75",
      startDate: "2024-01-01",
      endDate: "2026-12-31",
      dataset: "Landsat 8/9",
      page: "1",
      pageSize: "6",
    });
    fetch(`/api/nasa-search?${params.toString()}`)
      .then(async (res) => {
        const data = (await res.json()) as NasaSearchApiResponse;
        if (cancelled) return;
        if (!res.ok) {
          setNasaError(data.error || `HTTP ${res.status}`);
          setNasaResult(null);
        } else {
          setNasaResult(data);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setNasaError("Network error reaching /api/nasa-search.");
          setNasaResult(null);
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoadingNasa(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleRegionSelect = (regionId: string) => {
    setSelectedRegionId(regionId);
    const region = GLACIER_REGIONS.find((r) => r.id === regionId);
    if (region) {
      setBbox(region.bbox);
      setPage(1);
      runNasaQuery(region.bbox, startDate, endDate, dataset, 1);
    }
  };

  // Chart Coordinate Helpers
  const mbSvgWidth = 640;
  const mbSvgHeight = 250;
  const mbPad = { top: 24, right: 24, bottom: 36, left: 54 };
  const mbMaxY = 0.4;
  const mbMinY = -1.6;
  const mbScaleY = (val: number) =>
    mbPad.top + ((mbMaxY - val) / (mbMaxY - mbMinY)) * (mbSvgHeight - mbPad.top - mbPad.bottom);
  const mbZeroY = mbScaleY(0);

  const facSvgWidth = 640;
  const facSvgHeight = 255;
  const facPad = { top: 24, right: 20, bottom: 36, left: 46 };
  const facScaleY = (pct: number) =>
    facPad.top + ((100 - pct) / 100) * (facSvgHeight - facPad.top - facPad.bottom);

  return (
    <div
      id="time-series"
      className="flex-1 flex flex-col h-[calc(100vh-52px)] overflow-y-auto bg-[#080c14] text-slate-200 p-4 lg:p-6 space-y-6"
    >
      {/* TOP HEADER BAR */}
      <section className="rounded-xl bg-slate-900/70 border border-slate-800 p-4 lg:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 backdrop-blur-md">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="material-symbols-outlined text-sky-400 text-[20px]">stacked_line_chart</span>
            <h1 className="font-heading font-bold text-lg text-white tracking-tight">
              Historical Time-Series &amp; Live NASA CMR Subsetting
            </h1>
            <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[10px] font-mono uppercase">
              2017–2024: Unverified Baseline • 2025–2026: Unprocessed
            </span>
          </div>
          <p className="text-xs text-slate-400">
            Transparent separation between unverified 2017–2024 presentation baselines, honest 2025–2026
            processing gaps (and pre-Oct 2018 ICESat-2 gaps), and live verified NASA CMR granule queries.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/observations"
            className="px-3 py-1.5 rounded-lg bg-slate-950/80 hover:bg-slate-800 border border-slate-700/80 text-xs font-mono text-slate-300 flex items-center gap-1.5"
          >
            <span className="material-symbols-outlined text-[15px] text-sky-400">satellite_alt</span>
            <span>Browse Granules</span>
          </Link>
          <Link
            href="/glof-modeling"
            className="px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs font-mono flex items-center gap-1.5"
          >
            <span className="material-symbols-outlined text-[15px]">schema</span>
            <span>GLOF Simulator</span>
          </Link>
        </div>
      </section>

      {/* SECTION 0: AUTHENTIC PROCESSED NASA GEOTIFF (HLSL30) & HDF5 (ICESAT-2 ATL06) */}
      <NasaDerivedSection />

      {/* SECTION 1: 6-MONTH INTERVAL COMPARISON */}
      <section className="rounded-xl bg-slate-900/70 border border-slate-800 p-5 space-y-5 shadow-lg">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="material-symbols-outlined text-emerald-400 text-[18px]">compare_arrows</span>
              <h2 className="font-heading font-semibold text-base text-white">
                6-Month Interval Comparison (January vs. July)
              </h2>
              <span className="px-2 py-0.5 rounded bg-slate-800 text-[10px] font-mono text-amber-300">
                {baselineSnap.retrievalStatus} → {targetSnap.retrievalStatus}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Compare semi-annual snapshots. 2025–2026 processed metrics and 2017–Jul 2018 ICESat-2 elevations are explicitly shown as UNAVAILABLE (never extrapolated).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
            <div className="flex items-center gap-1 bg-slate-950/80 p-1 rounded-lg border border-slate-800">
              <button
                onClick={() => {
                  setBaselineId("siachen-2024-01");
                  setTargetId("siachen-2024-07");
                }}
                className={`px-2 py-1 rounded text-[11px] ${
                  baselineId === "siachen-2024-01" && targetId === "siachen-2024-07"
                    ? "bg-sky-500 text-slate-950 font-semibold"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                Jan vs Jul 2024
              </button>
              <button
                onClick={() => {
                  setBaselineId("siachen-2019-07");
                  setTargetId("siachen-2024-07");
                }}
                className={`px-2 py-1 rounded text-[11px] ${
                  baselineId === "siachen-2019-07" && targetId === "siachen-2024-07"
                    ? "bg-sky-500 text-slate-950 font-semibold"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                2019 → 2024
              </button>
              <button
                onClick={() => {
                  setBaselineId("siachen-2026-01");
                  setTargetId("siachen-2026-07");
                }}
                className={`px-2 py-1 rounded text-[11px] ${
                  baselineId === "siachen-2026-01" && targetId === "siachen-2026-07"
                    ? "bg-amber-500 text-slate-950 font-semibold"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                2026 (Unprocessed)
              </button>
            </div>

            <select
              aria-label="Baseline Snapshot"
              value={baselineId}
              onChange={(e) => setBaselineId(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-200"
            >
              {SIACHEN_HISTORICAL_RECORDS.map((r) => (
                <option key={r.id} value={r.id}>
                  From: {r.label} ({r.retrievalStatus})
                </option>
              ))}
            </select>
            <span className="text-slate-500">→</span>
            <select
              aria-label="Target Snapshot"
              value={targetId}
              onChange={(e) => setTargetId(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-200"
            >
              {SIACHEN_HISTORICAL_RECORDS.map((r) => (
                <option key={r.id} value={r.id}>
                  To: {r.label} ({r.retrievalStatus})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* 3 Comparison Metric Cards (Null-Safe!) */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Glacier Area */}
          <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-400">Glacier Area (NDSI)</span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-slate-800 text-slate-200">
                {comparisonDeltas.areaPct !== null
                  ? `${comparisonDeltas.areaPct >= 0 ? "+" : ""}${comparisonDeltas.areaPct.toFixed(2)}%`
                  : "UNAVAILABLE"}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 font-mono">
              <div className="p-2.5 rounded-lg bg-slate-900/70 border border-slate-800/80">
                <span className="text-[10px] text-slate-500 block">{baselineSnap.label}</span>
                <span className="text-base font-bold text-slate-200">
                  {baselineSnap.glacierAreaKm2 !== null ? `${baselineSnap.glacierAreaKm2.toFixed(1)} km²` : "N/A"}
                </span>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-900/70 border border-sky-500/30">
                <span className="text-[10px] text-sky-400 block">{targetSnap.label}</span>
                <span className="text-base font-bold text-white">
                  {targetSnap.glacierAreaKm2 !== null ? `${targetSnap.glacierAreaKm2.toFixed(1)} km²` : "N/A"}
                </span>
              </div>
            </div>
            <div className="text-[11px] font-mono text-slate-400 flex items-center justify-between pt-1 border-t border-slate-800/80">
              <span>Net Area Change:</span>
              <span className="text-amber-300">
                {comparisonDeltas.areaDiff !== null
                  ? `${comparisonDeltas.areaDiff >= 0 ? "+" : ""}${comparisonDeltas.areaDiff.toFixed(2)} km²`
                  : "Awaiting raster processing"}
              </span>
            </div>
          </div>

          {/* Glacial Lake Area */}
          <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-400">Glacial Lake Area (NDWI)</span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-slate-800 text-slate-200">
                {comparisonDeltas.lakePct !== null
                  ? `${comparisonDeltas.lakePct >= 0 ? "+" : ""}${comparisonDeltas.lakePct.toFixed(1)}%`
                  : "UNAVAILABLE"}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 font-mono">
              <div className="p-2.5 rounded-lg bg-slate-900/70 border border-slate-800/80">
                <span className="text-[10px] text-slate-500 block">{baselineSnap.label}</span>
                <span className="text-base font-bold text-slate-200">
                  {baselineSnap.glacialLakeAreaKm2 !== null ? `${baselineSnap.glacialLakeAreaKm2.toFixed(2)} km²` : "N/A"}
                </span>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-900/70 border border-sky-500/30">
                <span className="text-[10px] text-sky-400 block">{targetSnap.label}</span>
                <span className="text-base font-bold text-white">
                  {targetSnap.glacialLakeAreaKm2 !== null ? `${targetSnap.glacialLakeAreaKm2.toFixed(2)} km²` : "N/A"}
                </span>
              </div>
            </div>
            <div className="text-[11px] font-mono text-slate-400 flex items-center justify-between pt-1 border-t border-slate-800/80">
              <span>Net Lake Change:</span>
              <span className="text-rose-300">
                {comparisonDeltas.lakeDiff !== null
                  ? `${comparisonDeltas.lakeDiff >= 0 ? "+" : ""}${comparisonDeltas.lakeDiff.toFixed(2)} km²`
                  : "Awaiting raster processing"}
              </span>
            </div>
          </div>

          {/* Mean Surface Elevation */}
          <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-400">Surface Elevation (ICESat-2)</span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-slate-800 text-slate-200">
                {comparisonDeltas.elevPct !== null
                  ? `${comparisonDeltas.elevPct >= 0 ? "+" : ""}${comparisonDeltas.elevPct.toFixed(3)}%`
                  : "UNAVAILABLE"}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 font-mono">
              <div className="p-2.5 rounded-lg bg-slate-900/70 border border-slate-800/80">
                <span className="text-[10px] text-slate-500 block">{baselineSnap.label}</span>
                <span className="text-base font-bold text-slate-200">
                  {baselineSnap.meanSurfaceElevationM !== null
                    ? `${baselineSnap.meanSurfaceElevationM.toFixed(1)} m`
                    : baselineSnap.year <= 2018
                    ? "Pre-Launch"
                    : "N/A"}
                </span>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-900/70 border border-sky-500/30">
                <span className="text-[10px] text-sky-400 block">{targetSnap.label}</span>
                <span className="text-base font-bold text-white">
                  {targetSnap.meanSurfaceElevationM !== null
                    ? `${targetSnap.meanSurfaceElevationM.toFixed(1)} m`
                    : targetSnap.year <= 2018
                    ? "Pre-Launch"
                    : "N/A"}
                </span>
              </div>
            </div>
            <div className="text-[11px] font-mono text-slate-400 flex items-center justify-between pt-1 border-t border-slate-800/80">
              <span>Elevation Change:</span>
              <span className="text-sky-300">
                {comparisonDeltas.elevDiff !== null
                  ? `${comparisonDeltas.elevDiff >= 0 ? "+" : ""}${comparisonDeltas.elevDiff.toFixed(2)} m`
                  : "Unavailable / Pre-Oct 2018"}
              </span>
            </div>
          </div>
        </div>

        <div className="p-3 rounded-lg bg-slate-950/70 border border-slate-800 text-[11px] font-mono text-slate-400 flex flex-wrap items-center justify-between gap-2">
          <span>Provenance ({targetSnap.label}): {targetSnap.provenanceNote}</span>
          <span className={`px-2 py-0.5 rounded-full text-[10px] uppercase ${RISK_TIER_DEFINITIONS[targetSnap.riskTier].styles.badge}`}>
            {targetSnap.retrievalStatus === "UNAVAILABLE" ? "UNPROCESSED" : `Tier: ${targetSnap.riskTier}`}
          </span>
        </div>
      </section>

      {/* SECTION 2: 2017–2024 UNVERIFIED BASELINE CHARTS (EXPLICITLY PROVENANCE-LABELED) */}
      <section className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* CHART A: MASS BALANCE */}
        <div className="rounded-xl bg-slate-900/70 border border-slate-800 p-5 flex flex-col gap-4 shadow-lg">
          <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-heading font-semibold text-base text-white">
                  2017–2024 Glacier Mass Balance (GMb)
                </h2>
                <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[9.5px] font-mono">
                  UNVERIFIED / SYNTHETIC BASELINE
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Preserved presentation figures (m w.e. y⁻¹). Optical Landsat alone cannot compute glacier-wide mass balance without geodetic DEM differencing + density assumptions (850 ± 60 kg/m³).
              </p>
            </div>
            <div className="text-right font-mono shrink-0">
              <span className="text-[10px] text-slate-500 uppercase block">8-Yr Mean</span>
              <span className="text-sm font-bold text-amber-400">
                {massBalanceTrend.meanMb.toFixed(2)} m w.e. y⁻¹
              </span>
            </div>
          </div>

          <div className="w-full overflow-x-auto">
            <svg viewBox={`0 0 ${mbSvgWidth} ${mbSvgHeight}`} className="w-full h-auto min-w-[460px]">
              {[0.4, 0.0, -0.4, -0.8, -1.2, -1.6].map((tick) => {
                const y = mbScaleY(tick);
                return (
                  <g key={tick}>
                    <line
                      x1={mbPad.left}
                      x2={mbSvgWidth - mbPad.right}
                      y1={y}
                      y2={y}
                      stroke={tick === 0 ? "#64748b" : "#1e293b"}
                      strokeWidth={tick === 0 ? 1.5 : 1}
                      strokeDasharray={tick === 0 ? undefined : "3 3"}
                    />
                    <text x={mbPad.left - 8} y={y + 4} textAnchor="end" className="fill-slate-400 text-[10px] font-mono">
                      {tick.toFixed(1)}
                    </text>
                  </g>
                );
              })}

              {annual2017To2024.map((rec, idx) => {
                const val = rec.massBalanceMweYr ?? 0;
                const plotW = mbSvgWidth - mbPad.left - mbPad.right;
                const slotW = plotW / annual2017To2024.length;
                const barW = Math.min(34, slotW * 0.52);
                const cx = mbPad.left + slotW * idx + slotW / 2;
                const valY = mbScaleY(val);
                const yTop = Math.min(mbZeroY, valY);
                const barH = Math.max(2, Math.abs(valY - mbZeroY));
                const isHovered = hoveredMbYear === rec.year;
                const isPositive = val >= 0;

                return (
                  <g
                    key={rec.year}
                    onMouseEnter={() => setHoveredMbYear(rec.year)}
                    onMouseLeave={() => setHoveredMbYear(null)}
                    className="cursor-pointer"
                  >
                    <rect
                      x={cx - barW / 2}
                      y={yTop}
                      width={barW}
                      height={barH}
                      rx={4}
                      fill={isPositive ? (isHovered ? "#34d399" : "#10b981") : isHovered ? "#fbbf24" : "#f59e0b"}
                      fillOpacity={isHovered ? 0.95 : 0.78}
                    />
                    <text
                      x={cx}
                      y={isPositive ? yTop - 6 : yTop + barH + 13}
                      textAnchor="middle"
                      className={`text-[10px] font-mono ${isHovered ? "fill-white font-bold" : "fill-slate-400"}`}
                    >
                      {val > 0 ? "+" : ""}
                      {val.toFixed(2)}
                    </text>
                    <text
                      x={cx}
                      y={mbSvgHeight - 10}
                      textAnchor="middle"
                      className={`text-[11px] font-mono ${isHovered ? "fill-sky-300 font-bold" : "fill-slate-400"}`}
                    >
                      {rec.year}
                    </text>
                  </g>
                );
              })}

              {(() => {
                const plotW = mbSvgWidth - mbPad.left - mbPad.right;
                const slotW = plotW / annual2017To2024.length;
                const x1 = mbPad.left + slotW / 2;
                const x2 = mbPad.left + slotW * (annual2017To2024.length - 1) + slotW / 2;
                const y1 = mbScaleY(massBalanceTrend.yStart);
                const y2 = mbScaleY(massBalanceTrend.yEnd);
                return (
                  <g>
                    <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#38bdf8" strokeWidth={2.5} strokeDasharray="6 4" />
                    <circle cx={x1} cy={y1} r={4} fill="#38bdf8" />
                    <circle cx={x2} cy={y2} r={4} fill="#38bdf8" />
                  </g>
                );
              })()}
            </svg>
          </div>
        </div>

        {/* CHART B: FACIES DISTRIBUTION */}
        <div className="rounded-xl bg-slate-900/70 border border-slate-800 p-5 flex flex-col gap-4 shadow-lg">
          <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-heading font-semibold text-base text-white">
                  Siachen Glacier Facies (2017–2024)
                </h2>
                <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[9.5px] font-mono">
                  UNVERIFIED / SYNTHETIC BASELINE
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                FPZ, WSZ, BIZ, DCIZ &amp; Total Ablation (BIZ+DCIZ). Preserved pending verified DOI or Sentinel-1 SAR backscatter classification.
              </p>
            </div>
            <div className="flex items-center gap-1 bg-slate-950/80 p-0.5 rounded-lg border border-slate-800 text-[10px] font-mono shrink-0">
              <button
                onClick={() => setFaciesViewMode("grouped")}
                className={`px-2 py-1 rounded ${faciesViewMode === "grouped" ? "bg-sky-500 text-slate-950 font-semibold" : "text-slate-400"}`}
              >
                Grouped
              </button>
              <button
                onClick={() => setFaciesViewMode("stacked")}
                className={`px-2 py-1 rounded ${faciesViewMode === "stacked" ? "bg-sky-500 text-slate-950 font-semibold" : "text-slate-400"}`}
              >
                Stacked
              </button>
            </div>
          </div>

          <div className="w-full overflow-x-auto">
            <svg viewBox={`0 0 ${facSvgWidth} ${facSvgHeight}`} className="w-full h-auto min-w-[460px]">
              {[0, 25, 50, 75, 100].map((pct) => {
                const y = facScaleY(pct);
                return (
                  <g key={pct}>
                    <line x1={facPad.left} x2={facSvgWidth - facPad.right} y1={y} y2={y} stroke="#1e293b" strokeDasharray="3 3" />
                    <text x={facPad.left - 8} y={y + 4} textAnchor="end" className="fill-slate-400 text-[10px] font-mono">
                      {pct}%
                    </text>
                  </g>
                );
              })}

              {annual2017To2024.map((rec, idx) => {
                if (!rec.facies) return null;
                const plotW = facSvgWidth - facPad.left - facPad.right;
                const slotW = plotW / annual2017To2024.length;
                const xStart = facPad.left + slotW * idx;
                const cx = xStart + slotW / 2;
                const isSelected = selectedFaciesYear === rec.year;
                const baseY = facScaleY(0);

                if (faciesViewMode === "grouped") {
                  const series = [
                    { key: "FPZ", val: rec.facies.fpzPct, color: "#38bdf8" },
                    { key: "WSZ", val: rec.facies.wszPct, color: "#c084fc" },
                    { key: "BIZ", val: rec.facies.bizPct, color: "#34d399" },
                    { key: "DCIZ", val: rec.facies.dcizPct, color: "#fb7185" },
                    { key: "ABL", val: rec.facies.totalAblationPct, color: "#fbbf24" },
                  ];
                  const innerW = slotW * 0.78;
                  const barW = innerW / series.length - 1.5;
                  const groupLeft = cx - innerW / 2;
                  return (
                    <g key={rec.year} onClick={() => setSelectedFaciesYear(rec.year)} className="cursor-pointer">
                      {series.map((s, sIdx) => {
                        const y = facScaleY(s.val);
                        return (
                          <rect
                            key={s.key}
                            x={groupLeft + sIdx * (barW + 1.5)}
                            y={y}
                            width={barW}
                            height={Math.max(1, baseY - y)}
                            rx={1.5}
                            fill={s.color}
                            fillOpacity={isSelected ? 0.95 : 0.78}
                          />
                        );
                      })}
                      <text x={cx} y={facSvgHeight - 10} textAnchor="middle" className={`text-[11px] font-mono ${isSelected ? "fill-sky-300 font-bold" : "fill-slate-400"}`}>
                        {rec.year}
                      </text>
                    </g>
                  );
                }

                const segments = [
                  { key: "DCIZ", val: rec.facies.dcizPct, color: "#fb7185" },
                  { key: "BIZ", val: rec.facies.bizPct, color: "#34d399" },
                  { key: "WSZ", val: rec.facies.wszPct, color: "#c084fc" },
                  { key: "FPZ", val: rec.facies.fpzPct, color: "#38bdf8" },
                ];
                let cumulative = 0;
                const stackW = Math.min(34, slotW * 0.56);
                return (
                  <g key={rec.year} onClick={() => setSelectedFaciesYear(rec.year)} className="cursor-pointer">
                    {segments.map((seg) => {
                      const yBottom = facScaleY(cumulative);
                      cumulative += seg.val;
                      const yTop = facScaleY(Math.min(100, cumulative));
                      return (
                        <rect
                          key={seg.key}
                          x={cx - stackW / 2}
                          y={yTop}
                          width={stackW}
                          height={Math.max(1, yBottom - yTop)}
                          fill={seg.color}
                          fillOpacity={isSelected ? 0.95 : 0.8}
                        />
                      );
                    })}
                    <text x={cx} y={facSvgHeight - 10} textAnchor="middle" className={`text-[11px] font-mono ${isSelected ? "fill-sky-300 font-bold" : "fill-slate-400"}`}>
                      {rec.year}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {activeFaciesRecord?.facies && (
            <div className="grid grid-cols-5 gap-2 text-center font-mono text-[10px] pt-2 border-t border-slate-800">
              <div className="p-1.5 rounded bg-slate-950 border border-slate-800">
                <span className="text-sky-400 block">FPZ</span>
                <span className="text-white font-bold">{activeFaciesRecord.facies.fpzPct}%</span>
              </div>
              <div className="p-1.5 rounded bg-slate-950 border border-slate-800">
                <span className="text-purple-400 block">WSZ</span>
                <span className="text-white font-bold">{activeFaciesRecord.facies.wszPct}%</span>
              </div>
              <div className="p-1.5 rounded bg-slate-950 border border-slate-800">
                <span className="text-emerald-400 block">BIZ</span>
                <span className="text-white font-bold">{activeFaciesRecord.facies.bizPct}%</span>
              </div>
              <div className="p-1.5 rounded bg-slate-950 border border-slate-800">
                <span className="text-rose-400 block">DCIZ</span>
                <span className="text-white font-bold">{activeFaciesRecord.facies.dcizPct}%</span>
              </div>
              <div className="p-1.5 rounded bg-slate-950 border border-amber-500/30">
                <span className="text-amber-400 block">Ablation</span>
                <span className="text-white font-bold">{activeFaciesRecord.facies.totalAblationPct}%</span>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* SECTION 3: LIVE VERIFIED NASA EARTHDATA CMR SUBSETTING PANEL */}
      <section className="rounded-xl bg-slate-900/70 border border-slate-800 p-5 space-y-4 shadow-lg">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-800 pb-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="material-symbols-outlined text-sky-400 text-[18px]">public</span>
              <h2 className="font-heading font-semibold text-base text-white">
                Live NASA Earthdata CMR Granule Query
              </h2>
              {nasaResult && (
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold ${
                    nasaResult.status === "LIVE"
                      ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                      : nasaResult.status === "CACHED"
                      ? "bg-sky-500/15 text-sky-300 border border-sky-500/30"
                      : "bg-amber-500/15 text-amber-300 border border-amber-500/30"
                  }`}
                >
                  {nasaResult.status} • {nasaResult.totalHits.toLocaleString()} Total Hits
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Queries verified NASA CMR collection IDs directly from <code>cmr.earthdata.nasa.gov/search/granules.json</code>. Zero synthetic granules are ever substituted.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {GLACIER_REGIONS.map((r) => (
              <button
                key={r.id}
                onClick={() => handleRegionSelect(r.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-mono border transition-colors ${
                  selectedRegionId === r.id
                    ? "bg-sky-500/20 text-sky-300 border-sky-500/40 font-semibold"
                    : "bg-slate-950/80 text-slate-400 border-slate-800 hover:text-white"
                }`}
              >
                {r.name.split(" &")[0]}
              </button>
            ))}
          </div>
        </div>

        {/* Query Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            runNasaQuery(bbox, startDate, endDate, dataset, 1);
          }}
          className="grid grid-cols-1 md:grid-cols-5 gap-3 text-xs font-mono"
        >
          <label className="space-y-1 md:col-span-2">
            <span className="text-[10px] text-slate-400 uppercase block">Bounding Box (W,S,E,N)</span>
            <input
              type="text"
              value={bbox}
              onChange={(e) => setBbox(e.target.value)}
              className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-white"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[10px] text-slate-400 uppercase block">Start Date</span>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-white"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[10px] text-slate-400 uppercase block">End Date</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-white"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[10px] text-slate-400 uppercase block">Verified NASA Dataset</span>
            <select
              value={dataset}
              onChange={(e) => setDataset(e.target.value)}
              className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-white"
            >
              <option value="Landsat 8/9">Landsat 8/9 (HLSL30 v2.0)</option>
              <option value="Landsat 8">Landsat 8 Only (HLSL30)</option>
              <option value="Landsat 9">Landsat 9 Only (HLSL30)</option>
              <option value="ICESat-2">ICESat-2 (ATL06 V007)</option>
              <option value="ICESat-2 ATL08">ICESat-2 (ATL08 V007)</option>
              <option value="MODIS">MODIS Terra (MOD10A1 V007)</option>
              <option value="MODIS Aqua">MODIS Aqua (MYD10A1 V007)</option>
              <option value="MODIS Reflectance">MODIS Terra (MOD09GA V061)</option>
              <option value="all">All Verified Datasets</option>
            </select>
          </label>

          <div className="md:col-span-5 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-slate-400">
              {nasaResult?.retrievedAt
                ? `Retrieved ${nasaResult.retrievedAt.slice(0, 19).replace("T", " ")} UTC • Page ${nasaResult.page}/${nasaResult.totalPages}`
                : "Public metadata query via /api/nasa-search"}
            </span>
            <div className="flex items-center gap-2">
              {nasaResult && nasaResult.totalPages > 1 && (
                <>
                  <button
                    type="button"
                    disabled={page <= 1 || isLoadingNasa}
                    onClick={() => {
                      const next = page - 1;
                      setPage(next);
                      runNasaQuery(bbox, startDate, endDate, dataset, next);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200"
                  >
                    Prev
                  </button>
                  <button
                    type="button"
                    disabled={page >= nasaResult.totalPages || isLoadingNasa}
                    onClick={() => {
                      const next = page + 1;
                      setPage(next);
                      runNasaQuery(bbox, startDate, endDate, dataset, next);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200"
                  >
                    Next
                  </button>
                </>
              )}
              <button
                type="submit"
                disabled={isLoadingNasa}
                className="px-4 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 font-semibold"
              >
                {isLoadingNasa ? "Querying NASA CMR..." : "Query NASA CMR"}
              </button>
            </div>
          </div>
        </form>

        {/* Results / Error / Empty */}
        {nasaError ? (
          <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs font-mono text-rose-200">
            {nasaError}
          </div>
        ) : nasaResult && nasaResult.granules.length === 0 ? (
          <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs font-mono text-amber-200">
            {nasaResult.notice || "NASA CMR returned 0 matching granules for this spatial/temporal window."}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {nasaResult?.granules.map((g) => (
              <div key={g.id} className="p-3.5 rounded-xl bg-slate-950/80 border border-slate-800 space-y-2 text-xs font-mono">
                <div className="flex items-center justify-between gap-2">
                  <span className="px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30 text-[10px]">
                    {g.dataset}
                  </span>
                  <span className="text-[10px] text-emerald-300">{g.retrievalStatus}</span>
                </div>
                <div className="text-[11px] text-white font-semibold truncate" title={g.title}>
                  {g.title}
                </div>
                <div className="text-[10px] text-slate-400 space-y-0.5">
                  <div>Collection: {g.collectionId}</div>
                  <div>Acquired: {g.timeStart.slice(0, 10)} • Platform: {g.platform}</div>
                  <div>
                    {g.cloudCover !== null ? `Cloud: ${g.cloudCover}%` : "Cloud: N/A"} •{" "}
                    {g.granuleSizeMb ? `${g.granuleSizeMb} MB` : "Size: N/A"}
                  </div>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-slate-800 text-[10px]">
                  {g.browseUrl ? (
                    <a href={g.browseUrl} target="_blank" rel="noopener noreferrer" className="text-emerald-400 hover:underline">
                      Public Browse JPEG ↗
                    </a>
                  ) : (
                    <span className="text-slate-500">No browse image</span>
                  )}
                  {g.downloadUrl && (
                    <a href={g.downloadUrl} target="_blank" rel="noopener noreferrer" className="text-sky-400 hover:underline">
                      Raw Link (Auth) ↗
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
