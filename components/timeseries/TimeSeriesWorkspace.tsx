"use client";

import React, { useState, useMemo, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  GLACIER_REGIONS,
  NASA_DATA_SOURCES,
  RISK_TIER_DEFINITIONS,
  SIACHEN_HISTORICAL_RECORDS,
  type HistoricalSnapshot,
  type NasaGranuleRecord,
} from "@/lib/gmews-data";

interface NasaSearchApiResponse {
  source: "live-cmr" | "cached-fallback";
  fallback: boolean;
  notice?: string;
  count: number;
  granules: NasaGranuleRecord[];
}

export default function TimeSeriesWorkspace() {
  // 1. 6-Month Snapshot Comparison State (Default: Jan 2026 vs. Jul 2026)
  const [baselineId, setBaselineId] = useState<string>("siachen-2026-01");
  const [targetId, setTargetId] = useState<string>("siachen-2026-07");

  // 2. Interactive Chart Hover / Selection States
  const [hoveredMbYear, setHoveredMbYear] = useState<number | null>(null);
  const [selectedFaciesYear, setSelectedFaciesYear] = useState<number>(2024);
  const [faciesViewMode, setFaciesViewMode] = useState<"grouped" | "stacked">("grouped");

  // 3. Live NASA Earthdata Subsetting Panel State
  const [selectedRegionId, setSelectedRegionId] = useState<string>("siachen");
  const [bbox, setBbox] = useState<string>("76.75,35.15,77.45,35.75");
  const [startDate, setStartDate] = useState<string>("2024-01-01");
  const [endDate, setEndDate] = useState<string>("2026-12-31");
  const [dataset, setDataset] = useState<string>("Landsat 8/9");
  const [isLoadingNasa, setIsLoadingNasa] = useState<boolean>(false);
  const [nasaResult, setNasaResult] = useState<NasaSearchApiResponse | null>(null);

  // Annual 2017–2024 records (July snapshots hold the annual mass balance & facies breakdown)
  const annual2017To2024 = useMemo(() => {
    return SIACHEN_HISTORICAL_RECORDS.filter(
      (r) => r.season === "July" && r.year >= 2017 && r.year <= 2024
    );
  }, []);

  // Selected 6-Month Snapshots
  const baselineSnap: HistoricalSnapshot = useMemo(
    () =>
      SIACHEN_HISTORICAL_RECORDS.find((r) => r.id === baselineId) ??
      SIACHEN_HISTORICAL_RECORDS[18],
    [baselineId]
  );

  const targetSnap: HistoricalSnapshot = useMemo(
    () =>
      SIACHEN_HISTORICAL_RECORDS.find((r) => r.id === targetId) ??
      SIACHEN_HISTORICAL_RECORDS[19],
    [targetId]
  );

  // Exact Deltas for Side-by-Side Comparison
  const comparisonDeltas = useMemo(() => {
    const areaDiff = targetSnap.glacierAreaKm2 - baselineSnap.glacierAreaKm2;
    const areaPct = (areaDiff / baselineSnap.glacierAreaKm2) * 100;

    const lakeDiff = targetSnap.glacialLakeAreaKm2 - baselineSnap.glacialLakeAreaKm2;
    const lakePct = (lakeDiff / baselineSnap.glacialLakeAreaKm2) * 100;

    const elevDiff = targetSnap.meanSurfaceElevationM - baselineSnap.meanSurfaceElevationM;
    const elevPct = (elevDiff / baselineSnap.meanSurfaceElevationM) * 100;

    return { areaDiff, areaPct, lakeDiff, lakePct, elevDiff, elevPct };
  }, [baselineSnap, targetSnap]);

  // Linear regression trendline for 2017–2024 mass balance
  const massBalanceTrend = useMemo(() => {
    const n = annual2017To2024.length;
    const xs = annual2017To2024.map((_, i) => i);
    const ys = annual2017To2024.map((d) => d.massBalanceMweYr);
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

  // Fetch NASA CMR granules via /api/nasa-search
  const runNasaQuery = useCallback(
    async (qBbox: string, qStart: string, qEnd: string, qDataset: string) => {
      setIsLoadingNasa(true);
      try {
        const params = new URLSearchParams({
          bbox: qBbox,
          startDate: qStart,
          endDate: qEnd,
          dataset: qDataset,
          pageSize: "6",
        });
        const res = await fetch(`/api/nasa-search?${params.toString()}`);
        const data = (await res.json()) as NasaSearchApiResponse;
        setNasaResult(data);
      } catch {
        setNasaResult({
          source: "cached-fallback",
          fallback: true,
          notice: "Request failed locally; please retry.",
          count: 0,
          granules: [],
        });
      } finally {
        setIsLoadingNasa(false);
      }
    },
    []
  );

  // Run initial Siachen NASA CMR query on mount
  useEffect(() => {
    runNasaQuery("76.75,35.15,77.45,35.75", "2024-01-01", "2026-12-31", "Landsat 8/9");
  }, [runNasaQuery]);

  const handleRegionSelect = (regionId: string) => {
    setSelectedRegionId(regionId);
    const region = GLACIER_REGIONS.find((r) => r.id === regionId);
    if (region) {
      setBbox(region.bbox);
      runNasaQuery(region.bbox, startDate, endDate, dataset);
    }
  };

  // Chart Coordinate Helpers — Mass Balance SVG (range: +0.4 to -1.6 m w.e. y^-1)
  const mbSvgWidth = 640;
  const mbSvgHeight = 250;
  const mbPad = { top: 24, right: 24, bottom: 36, left: 54 };
  const mbMaxY = 0.4;
  const mbMinY = -1.6;
  const mbScaleY = (val: number) =>
    mbPad.top + ((mbMaxY - val) / (mbMaxY - mbMinY)) * (mbSvgHeight - mbPad.top - mbPad.bottom);
  const mbZeroY = mbScaleY(0);

  // Chart Coordinate Helpers — Facies SVG (0% to 100%)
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
            <span className="material-symbols-outlined text-sky-400 text-[20px]">
              stacked_line_chart
            </span>
            <h1 className="font-heading font-bold text-lg text-white tracking-tight">
              Historical Time-Series &amp; 6-Month Cryosphere Analysis
            </h1>
            <span className="px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-300 border border-sky-500/30 text-[10px] font-mono uppercase">
              Siachen Glacier (2017–2026)
            </span>
          </div>
          <p className="text-xs text-slate-400">
            Semi-annual January &amp; July records combining Landsat 8/9, ICESat-2 ATL06, and MODIS
            observations via NASA Earthdata APIs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/investigate"
            className="px-3 py-1.5 rounded-lg bg-slate-950/80 hover:bg-slate-800 border border-slate-700/80 text-xs font-mono text-slate-300 flex items-center gap-1.5 transition-colors"
          >
            <span className="material-symbols-outlined text-[15px] text-sky-400">explore</span>
            <span>Spatial Inspector</span>
          </Link>
          <Link
            href="/glof-modeling"
            className="px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs font-mono flex items-center gap-1.5 transition-colors"
          >
            <span className="material-symbols-outlined text-[15px]">schema</span>
            <span>GLOF Modeling</span>
          </Link>
        </div>
      </section>

      {/* SECTION 1: 6-MONTH INTERVAL COMPARISON (JANUARY VS. JULY) */}
      <section className="rounded-xl bg-slate-900/70 border border-slate-800 p-5 space-y-5 shadow-lg">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-emerald-400 text-[18px]">
                compare_arrows
              </span>
              <h2 className="font-heading font-semibold text-base text-white">
                6-Month Interval Comparison (January vs. July)
              </h2>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Compare any two semi-annual Siachen snapshots to quantify glacier retreat, proglacial
              lake expansion, and ICESat-2 elevation change.
            </p>
          </div>

          {/* Quick Presets + Snapshot Selectors */}
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
            <div className="flex items-center gap-1 bg-slate-950/80 p-1 rounded-lg border border-slate-800">
              <button
                onClick={() => {
                  setBaselineId("siachen-2025-01");
                  setTargetId("siachen-2025-07");
                }}
                className={`px-2 py-1 rounded text-[11px] transition-colors ${
                  baselineId === "siachen-2025-01" && targetId === "siachen-2025-07"
                    ? "bg-sky-500 text-white font-semibold"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                Jan vs Jul 2025
              </button>
              <button
                onClick={() => {
                  setBaselineId("siachen-2026-01");
                  setTargetId("siachen-2026-07");
                }}
                className={`px-2 py-1 rounded text-[11px] transition-colors ${
                  baselineId === "siachen-2026-01" && targetId === "siachen-2026-07"
                    ? "bg-sky-500 text-white font-semibold"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                Jan vs Jul 2026
              </button>
              <button
                onClick={() => {
                  setBaselineId("siachen-2017-01");
                  setTargetId("siachen-2026-07");
                }}
                className={`px-2 py-1 rounded text-[11px] transition-colors ${
                  baselineId === "siachen-2017-01" && targetId === "siachen-2026-07"
                    ? "bg-sky-500 text-white font-semibold"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                2017 → 2026
              </button>
            </div>

            <select
              aria-label="Baseline Snapshot"
              value={baselineId}
              onChange={(e) => setBaselineId(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-200 focus:outline-none focus:border-sky-500"
            >
              {SIACHEN_HISTORICAL_RECORDS.map((r) => (
                <option key={r.id} value={r.id}>
                  From: {r.label}
                </option>
              ))}
            </select>

            <span className="text-slate-500">→</span>

            <select
              aria-label="Target Snapshot"
              value={targetId}
              onChange={(e) => setTargetId(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-200 focus:outline-none focus:border-sky-500"
            >
              {SIACHEN_HISTORICAL_RECORDS.map((r) => (
                <option key={r.id} value={r.id}>
                  To: {r.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* 3 Comparison Metric Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Glacier Area */}
          <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-400">Glacier Area (NDSI)</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold ${
                  comparisonDeltas.areaPct < 0
                    ? "bg-amber-500/15 text-amber-300 border border-amber-500/30"
                    : "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                }`}
              >
                {comparisonDeltas.areaPct >= 0 ? "+" : ""}
                {comparisonDeltas.areaPct.toFixed(2)}%
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 font-mono">
              <div className="p-2.5 rounded-lg bg-slate-900/70 border border-slate-800/80">
                <span className="text-[10px] text-slate-500 block">{baselineSnap.label}</span>
                <span className="text-base font-bold text-slate-200">
                  {baselineSnap.glacierAreaKm2.toFixed(1)} km²
                </span>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-900/70 border border-sky-500/30">
                <span className="text-[10px] text-sky-400 block">{targetSnap.label}</span>
                <span className="text-base font-bold text-white">
                  {targetSnap.glacierAreaKm2.toFixed(1)} km²
                </span>
              </div>
            </div>
            <div className="text-[11px] font-mono text-slate-400 flex items-center justify-between pt-1 border-t border-slate-800/80">
              <span>Net Area Change:</span>
              <span className={comparisonDeltas.areaDiff < 0 ? "text-amber-400" : "text-emerald-400"}>
                {comparisonDeltas.areaDiff >= 0 ? "+" : ""}
                {comparisonDeltas.areaDiff.toFixed(2)} km²
              </span>
            </div>
          </div>

          {/* Glacial Lake Area */}
          <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-400">Glacial Lake Area (NDWI)</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold ${
                  comparisonDeltas.lakePct > 15
                    ? "bg-rose-500/20 text-rose-300 border border-rose-500/35"
                    : comparisonDeltas.lakePct > 5
                    ? "bg-amber-500/15 text-amber-300 border border-amber-500/30"
                    : "bg-sky-500/15 text-sky-300 border border-sky-500/30"
                }`}
              >
                {comparisonDeltas.lakePct >= 0 ? "+" : ""}
                {comparisonDeltas.lakePct.toFixed(1)}%
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 font-mono">
              <div className="p-2.5 rounded-lg bg-slate-900/70 border border-slate-800/80">
                <span className="text-[10px] text-slate-500 block">{baselineSnap.label}</span>
                <span className="text-base font-bold text-slate-200">
                  {baselineSnap.glacialLakeAreaKm2.toFixed(2)} km²
                </span>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-900/70 border border-sky-500/30">
                <span className="text-[10px] text-sky-400 block">{targetSnap.label}</span>
                <span className="text-base font-bold text-white">
                  {targetSnap.glacialLakeAreaKm2.toFixed(2)} km²
                </span>
              </div>
            </div>
            <div className="text-[11px] font-mono text-slate-400 flex items-center justify-between pt-1 border-t border-slate-800/80">
              <span>Net Lake Expansion:</span>
              <span className={comparisonDeltas.lakeDiff > 0 ? "text-rose-400" : "text-emerald-400"}>
                {comparisonDeltas.lakeDiff >= 0 ? "+" : ""}
                {comparisonDeltas.lakeDiff.toFixed(2)} km²
              </span>
            </div>
          </div>

          {/* Mean Surface Elevation */}
          <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-400">
                Mean Surface Elevation (ICESat-2)
              </span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold ${
                  comparisonDeltas.elevDiff < -1.5
                    ? "bg-amber-500/15 text-amber-300 border border-amber-500/30"
                    : "bg-sky-500/15 text-sky-300 border border-sky-500/30"
                }`}
              >
                {comparisonDeltas.elevPct >= 0 ? "+" : ""}
                {comparisonDeltas.elevPct.toFixed(3)}%
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 font-mono">
              <div className="p-2.5 rounded-lg bg-slate-900/70 border border-slate-800/80">
                <span className="text-[10px] text-slate-500 block">{baselineSnap.label}</span>
                <span className="text-base font-bold text-slate-200">
                  {baselineSnap.meanSurfaceElevationM.toFixed(1)} m
                </span>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-900/70 border border-sky-500/30">
                <span className="text-[10px] text-sky-400 block">{targetSnap.label}</span>
                <span className="text-base font-bold text-white">
                  {targetSnap.meanSurfaceElevationM.toFixed(1)} m
                </span>
              </div>
            </div>
            <div className="text-[11px] font-mono text-slate-400 flex items-center justify-between pt-1 border-t border-slate-800/80">
              <span>Elevation Change:</span>
              <span className={comparisonDeltas.elevDiff < 0 ? "text-amber-400" : "text-emerald-400"}>
                {comparisonDeltas.elevDiff >= 0 ? "+" : ""}
                {comparisonDeltas.elevDiff.toFixed(2)} m
              </span>
            </div>
          </div>
        </div>

        {/* Snapshot Risk Badges Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800/70 text-xs font-mono">
          <div className="flex items-center gap-2">
            <span className="text-slate-400">{baselineSnap.label} Risk Tier:</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] uppercase font-semibold ${
                RISK_TIER_DEFINITIONS[baselineSnap.riskTier].styles.badge
              }`}
            >
              {baselineSnap.riskTier}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-slate-400">{targetSnap.label} Risk Tier:</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] uppercase font-semibold ${
                RISK_TIER_DEFINITIONS[targetSnap.riskTier].styles.badge
              }`}
            >
              {targetSnap.riskTier}
            </span>
            <span className="text-slate-500 hidden sm:inline">
              • Sources: {targetSnap.dataSources.join(", ")}
            </span>
          </div>
        </div>
      </section>

      {/* SECTION 2: 2-COLUMN CHARTS — MASS BALANCE (2017–2024) & GLACIER FACIES (2017–2024) */}
      <section className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* CHART A: 2017–2024 GLACIER MASS BALANCE */}
        <div className="rounded-xl bg-slate-900/70 border border-slate-800 p-5 flex flex-col gap-4 shadow-lg">
          <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
            <div>
              <h2 className="font-heading font-semibold text-base text-white">
                2017–2024 Glacier Mass Balance (GMb)
              </h2>
              <p className="text-xs text-slate-400">
                Annual mass balance in meters water equivalent per year (m w.e. y⁻¹) with trendline
              </p>
            </div>
            <div className="text-right font-mono">
              <span className="text-[10px] text-slate-500 uppercase block">8-Yr Mean GMb</span>
              <span className="text-sm font-bold text-amber-400">
                {massBalanceTrend.meanMb.toFixed(2)} m w.e. y⁻¹
              </span>
            </div>
          </div>

          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${mbSvgWidth} ${mbSvgHeight}`}
              className="w-full h-auto min-w-[460px]"
              role="img"
              aria-label="Siachen Glacier 2017 to 2024 Annual Mass Balance Bar Chart"
            >
              {/* Horizontal Grid Lines & Y-Axis Ticks */}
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
                    <text
                      x={mbPad.left - 8}
                      y={y + 4}
                      textAnchor="end"
                      className="fill-slate-400 text-[10px] font-mono"
                    >
                      {tick.toFixed(1)}
                    </text>
                  </g>
                );
              })}

              {/* Bars */}
              {annual2017To2024.map((rec, idx) => {
                const plotW = mbSvgWidth - mbPad.left - mbPad.right;
                const slotW = plotW / annual2017To2024.length;
                const barW = Math.min(34, slotW * 0.52);
                const cx = mbPad.left + slotW * idx + slotW / 2;
                const valY = mbScaleY(rec.massBalanceMweYr);
                const yTop = Math.min(mbZeroY, valY);
                const barH = Math.max(2, Math.abs(valY - mbZeroY));
                const isHovered = hoveredMbYear === rec.year;
                const isPositive = rec.massBalanceMweYr >= 0;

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
                      fill={
                        isPositive
                          ? isHovered
                            ? "#34d399"
                            : "#10b981"
                          : isHovered
                          ? "#fbbf24"
                          : "#f59e0b"
                      }
                      fillOpacity={isHovered ? 0.95 : 0.78}
                    />
                    {/* Value Label */}
                    <text
                      x={cx}
                      y={isPositive ? yTop - 6 : yTop + barH + 13}
                      textAnchor="middle"
                      className={`text-[10px] font-mono ${
                        isHovered ? "fill-white font-bold" : "fill-slate-400"
                      }`}
                    >
                      {rec.massBalanceMweYr > 0 ? "+" : ""}
                      {rec.massBalanceMweYr.toFixed(2)}
                    </text>
                    {/* Year Label */}
                    <text
                      x={cx}
                      y={mbSvgHeight - 10}
                      textAnchor="middle"
                      className={`text-[11px] font-mono ${
                        isHovered ? "fill-sky-300 font-bold" : "fill-slate-400"
                      }`}
                    >
                      {rec.year}
                    </text>
                  </g>
                );
              })}

              {/* Trendline Overlay */}
              {(() => {
                const plotW = mbSvgWidth - mbPad.left - mbPad.right;
                const slotW = plotW / annual2017To2024.length;
                const x1 = mbPad.left + slotW / 2;
                const x2 = mbPad.left + slotW * (annual2017To2024.length - 1) + slotW / 2;
                const y1 = mbScaleY(massBalanceTrend.yStart);
                const y2 = mbScaleY(massBalanceTrend.yEnd);
                return (
                  <g>
                    <line
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      stroke="#38bdf8"
                      strokeWidth={2.5}
                      strokeDasharray="6 4"
                    />
                    <circle cx={x1} cy={y1} r={4} fill="#38bdf8" />
                    <circle cx={x2} cy={y2} r={4} fill="#38bdf8" />
                  </g>
                );
              })()}
            </svg>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-400 pt-2 border-t border-slate-800/80">
            <div className="flex items-center gap-3">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-amber-500" />
                Negative Balance (Mass Loss)
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500" />
                Positive Balance
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-4 h-0.5 bg-sky-400 inline-block" />
                Linear Trend
              </span>
            </div>
            <span className="text-slate-500">
              {hoveredMbYear
                ? `Inspecting ${hoveredMbYear}`
                : "Hover bars to inspect annual GMb"}
            </span>
          </div>
        </div>

        {/* CHART B: SIACHEN GLACIER FACIES DISTRIBUTION (2017–2024) */}
        <div className="rounded-xl bg-slate-900/70 border border-slate-800 p-5 flex flex-col gap-4 shadow-lg">
          <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
            <div>
              <h2 className="font-heading font-semibold text-base text-white">
                Siachen Glacier Facies Distribution (2017–2024)
              </h2>
              <p className="text-xs text-slate-400">
                Area percentage across FPZ, WSZ, BIZ, DCIZ, and Total Ablation zones
              </p>
            </div>
            <div className="flex items-center gap-1 bg-slate-950/80 p-0.5 rounded-lg border border-slate-800 text-[10px] font-mono">
              <button
                onClick={() => setFaciesViewMode("grouped")}
                className={`px-2 py-1 rounded ${
                  faciesViewMode === "grouped"
                    ? "bg-sky-500 text-white font-semibold"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                Grouped
              </button>
              <button
                onClick={() => setFaciesViewMode("stacked")}
                className={`px-2 py-1 rounded ${
                  faciesViewMode === "stacked"
                    ? "bg-sky-500 text-white font-semibold"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                Stacked
              </button>
            </div>
          </div>

          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${facSvgWidth} ${facSvgHeight}`}
              className="w-full h-auto min-w-[460px]"
              role="img"
              aria-label="Siachen Glacier Facies Area Distribution 2017 to 2024"
            >
              {/* Grid lines 0% to 100% */}
              {[0, 25, 50, 75, 100].map((pct) => {
                const y = facScaleY(pct);
                return (
                  <g key={pct}>
                    <line
                      x1={facPad.left}
                      x2={facSvgWidth - facPad.right}
                      y1={y}
                      y2={y}
                      stroke="#1e293b"
                      strokeDasharray="3 3"
                    />
                    <text
                      x={facPad.left - 8}
                      y={y + 4}
                      textAnchor="end"
                      className="fill-slate-400 text-[10px] font-mono"
                    >
                      {pct}%
                    </text>
                  </g>
                );
              })}

              {annual2017To2024.map((rec, idx) => {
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
                    <g
                      key={rec.year}
                      onClick={() => setSelectedFaciesYear(rec.year)}
                      className="cursor-pointer"
                    >
                      {isSelected && (
                        <rect
                          x={xStart + 3}
                          y={facPad.top - 4}
                          width={slotW - 6}
                          height={baseY - facPad.top + 8}
                          rx={6}
                          fill="#0f172a"
                          stroke="#38bdf8"
                          strokeOpacity={0.35}
                        />
                      )}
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
                      <text
                        x={cx}
                        y={facSvgHeight - 10}
                        textAnchor="middle"
                        className={`text-[11px] font-mono ${
                          isSelected ? "fill-sky-300 font-bold" : "fill-slate-400"
                        }`}
                      >
                        {rec.year}
                      </text>
                    </g>
                  );
                }

                // Stacked mode (FPZ + WSZ + BIZ + DCIZ = ~100%)
                const segments = [
                  { key: "DCIZ", val: rec.facies.dcizPct, color: "#fb7185" },
                  { key: "BIZ", val: rec.facies.bizPct, color: "#34d399" },
                  { key: "WSZ", val: rec.facies.wszPct, color: "#c084fc" },
                  { key: "FPZ", val: rec.facies.fpzPct, color: "#38bdf8" },
                ];
                let cumulative = 0;
                const stackW = Math.min(34, slotW * 0.56);

                return (
                  <g
                    key={rec.year}
                    onClick={() => setSelectedFaciesYear(rec.year)}
                    className="cursor-pointer"
                  >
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
                          stroke="#080c14"
                          strokeWidth={0.8}
                        />
                      );
                    })}
                    {/* Total Ablation Marker Dot */}
                    <circle
                      cx={cx}
                      cy={facScaleY(rec.facies.totalAblationPct)}
                      r={3.5}
                      fill="#fbbf24"
                      stroke="#080c14"
                      strokeWidth={1}
                    />
                    <text
                      x={cx}
                      y={facSvgHeight - 10}
                      textAnchor="middle"
                      className={`text-[11px] font-mono ${
                        isSelected ? "fill-sky-300 font-bold" : "fill-slate-400"
                      }`}
                    >
                      {rec.year}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Selected Year Facies Readout */}
          <div className="grid grid-cols-5 gap-2 text-center font-mono text-[11px] pt-2 border-t border-slate-800/80">
            <div className="p-2 rounded-lg bg-slate-950/80 border border-slate-800">
              <span className="text-[9px] text-sky-400 block">FPZ ({activeFaciesRecord.year})</span>
              <span className="font-bold text-white">{activeFaciesRecord.facies.fpzPct}%</span>
            </div>
            <div className="p-2 rounded-lg bg-slate-950/80 border border-slate-800">
              <span className="text-[9px] text-purple-400 block">WSZ</span>
              <span className="font-bold text-white">{activeFaciesRecord.facies.wszPct}%</span>
            </div>
            <div className="p-2 rounded-lg bg-slate-950/80 border border-slate-800">
              <span className="text-[9px] text-emerald-400 block">BIZ</span>
              <span className="font-bold text-white">{activeFaciesRecord.facies.bizPct}%</span>
            </div>
            <div className="p-2 rounded-lg bg-slate-950/80 border border-slate-800">
              <span className="text-[9px] text-rose-400 block">DCIZ</span>
              <span className="font-bold text-white">{activeFaciesRecord.facies.dcizPct}%</span>
            </div>
            <div className="p-2 rounded-lg bg-slate-950/80 border border-amber-500/30">
              <span className="text-[9px] text-amber-400 block">Total Ablation</span>
              <span className="font-bold text-amber-300">
                {activeFaciesRecord.facies.totalAblationPct}%
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 3: LIVE NASA EARTHDATA SUBSETTING PANEL (/api/nasa-search) */}
      <section className="rounded-xl bg-slate-900/70 border border-slate-800 p-5 space-y-5 shadow-lg">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-800 pb-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-sky-400 text-[18px]">
                travel_explore
              </span>
              <h2 className="font-heading font-semibold text-base text-white">
                Live NASA Earthdata CMR Subsetting Query
              </h2>
              {nasaResult && (
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-mono uppercase ${
                    nasaResult.fallback
                      ? "bg-amber-500/15 text-amber-300 border border-amber-500/30"
                      : "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                  }`}
                >
                  {nasaResult.fallback ? "Cached Fallback" : "Live NASA CMR"}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Retrieve targeted satellite granules by bounding box and date window via{" "}
              <code className="text-sky-400">/api/nasa-search</code> instead of downloading entire
              scenes.
            </p>
          </div>

          {/* Region BBox Presets */}
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
            {GLACIER_REGIONS.map((region) => (
              <button
                key={region.id}
                onClick={() => handleRegionSelect(region.id)}
                className={`px-2.5 py-1 rounded-md border transition-colors ${
                  selectedRegionId === region.id
                    ? "bg-sky-500/20 text-sky-300 border-sky-500/40 font-semibold"
                    : "bg-slate-950/80 text-slate-400 border-slate-800 hover:text-white"
                }`}
              >
                {region.name.split(" ")[0]}
              </button>
            ))}
          </div>
        </div>

        {/* Query Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            runNasaQuery(bbox, startDate, endDate, dataset);
          }}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs font-mono"
        >
          <label className="flex flex-col gap-1">
            <span className="text-[10px] text-slate-400 uppercase">Bounding Box (W,S,E,N)</span>
            <input
              type="text"
              value={bbox}
              onChange={(e) => setBbox(e.target.value)}
              className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-sky-500"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[10px] text-slate-400 uppercase">Dataset Collection</span>
            <select
              value={dataset}
              onChange={(e) => setDataset(e.target.value)}
              className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-sky-500"
            >
              <option value="Landsat 8/9">Landsat 8/9 (HLSL30)</option>
              <option value="ICESat-2">ICESat-2 (ATL06)</option>
              <option value="MODIS">MODIS (MOD10A1)</option>
              <option value="all">All NASA Datasets</option>
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[10px] text-slate-400 uppercase">Start Date</span>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-sky-500"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[10px] text-slate-400 uppercase">End Date</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-sky-500"
            />
          </label>

          <div className="flex items-end">
            <button
              type="submit"
              disabled={isLoadingNasa}
              className="w-full py-2 px-4 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 font-semibold transition-colors flex items-center justify-center gap-1.5"
            >
              <span className="material-symbols-outlined text-[16px]">
                {isLoadingNasa ? "progress_activity" : "search"}
              </span>
              <span>{isLoadingNasa ? "Querying CMR..." : "Query NASA CMR"}</span>
            </button>
          </div>
        </form>

        {/* Notice if offline fallback */}
        {nasaResult?.notice && (
          <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs font-mono">
            {nasaResult.notice}
          </div>
        )}

        {/* Granule Results Table */}
        <div className="overflow-x-auto rounded-lg border border-slate-800">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-950/90 text-slate-400 font-mono text-[10px] uppercase border-b border-slate-800">
              <tr>
                <th className="p-3">Granule Title</th>
                <th className="p-3">Dataset</th>
                <th className="p-3">Acquisition (UTC)</th>
                <th className="p-3">Cloud Cover</th>
                <th className="p-3">Bounding Box</th>
                <th className="p-3 text-right">Source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 font-mono">
              {isLoadingNasa ? (
                <tr>
                  <td colSpan={6} className="p-6 text-center text-slate-400">
                    Fetching granules from NASA Common Metadata Repository...
                  </td>
                </tr>
              ) : nasaResult && nasaResult.granules.length > 0 ? (
                nasaResult.granules.map((g) => (
                  <tr key={g.id} className="hover:bg-slate-800/40 transition-colors">
                    <td className="p-3 text-white font-medium max-w-[260px] truncate" title={g.title}>
                      {g.title}
                    </td>
                    <td className="p-3 text-sky-400">{g.dataset}</td>
                    <td className="p-3 text-slate-300">{g.timeStart.slice(0, 19).replace("T", " ")}</td>
                    <td className="p-3 text-slate-300">
                      {g.cloudCover !== null && g.cloudCover !== undefined
                        ? `${g.cloudCover.toFixed(1)}%`
                        : "N/A"}
                    </td>
                    <td className="p-3 text-slate-400 text-[11px]">{g.bbox}</td>
                    <td className="p-3 text-right">
                      {g.downloadUrl ? (
                        <a
                          href={g.downloadUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-sky-400 hover:text-sky-300 underline"
                        >
                          Earthdata ↗
                        </a>
                      ) : (
                        <span className="text-slate-500">{g.source}</span>
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="p-6 text-center text-slate-500">
                    No granules returned for this bounding box and date range.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Supported NASA Sources Reference Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          {NASA_DATA_SOURCES.map((src) => (
            <div
              key={src.id}
              className="p-3 rounded-lg bg-slate-950/70 border border-slate-800/80 space-y-1"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono font-semibold text-xs text-white">{src.name}</span>
                <span className="text-[10px] font-mono text-sky-400">{src.revisitCadence}</span>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">{src.purpose}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
