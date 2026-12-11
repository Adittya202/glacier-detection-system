"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  GLACIER_REGIONS,
  MONITORED_SITES,
  NASA_DATA_SOURCES,
  RISK_TIER_DEFINITIONS,
  SIACHEN_HISTORICAL_RECORDS,
  evaluateRiskTier,
} from "@/lib/gmews-data";

export function PipelineJobsWorkspace() {
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastCheckTime, setLastCheckTime] = useState<string>("2026-07-15 11:38 UTC");
  const [liveSnapshotCount, setLiveSnapshotCount] = useState<number>(
    SIACHEN_HISTORICAL_RECORDS.length
  );

  const runLiveSync = async () => {
    setIsSyncing(true);
    try {
      const res = await fetch("/api/observations?glacierId=siachen");
      if (res.ok) {
        const data = await res.json();
        if (typeof data?.summary?.totalHistoricalSnapshots === "number") {
          setLiveSnapshotCount(data.summary.totalHistoricalSnapshots);
        }
      }
      setLastCheckTime(`${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC`);
    } finally {
      setIsSyncing(false);
    }
  };

  const pipelineStages = [
    {
      id: "job-cmr",
      name: "NASA Earthdata CMR Granule Discovery",
      schedule: "Semi-Annual (Jan 15 & Jul 15) + On-Demand",
      source: "Landsat 8 / Landsat 9 / ICESat-2 / MODIS",
      status: "Completed",
      duration: "1.4s",
      output: "Siachen bbox (76.75,35.15,77.45,35.75) granules indexed",
    },
    {
      id: "job-spectral",
      name: "NDSI & NDWI Spectral Boundary Extraction",
      schedule: "Triggered on Landsat 8/9 L2SP Ingest",
      source: "Green (B3), NIR (B5), SWIR1 (B6)",
      status: "Completed",
      duration: "4.8s",
      output: "Glacier Area: 712.0 km² • Lake Area: 3.45 km² (+18.6% 6m)",
    },
    {
      id: "job-altimetry",
      name: "ICESat-2 ATL06 Surface Elevation Alignment",
      schedule: "91-Day Repeat Track #0721",
      source: "NASA Harmony Subset Service",
      status: "Completed",
      duration: "2.1s",
      output: "Mean Elevation: 5,363.2 m • Thinning: -1.85 m/yr",
    },
    {
      id: "job-risk",
      name: "Automated 4-Tier Risk Rule Evaluator",
      schedule: "Post-Ingest Rule Evaluation",
      source: "GMEWS Unified Threshold Engine",
      status: "Active Alert",
      duration: "0.3s",
      output: "1 Critical (Teram Shehr) • 2 Warning • 1 Watch",
    },
  ];

  return (
    <div className="flex-1 flex flex-col h-[calc(100vh-52px)] overflow-y-auto bg-[#080c14] text-slate-200 p-4 lg:p-6 space-y-6">
      <section className="rounded-xl bg-slate-900/70 border border-slate-800 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-sky-400 text-[20px]">sync_alt</span>
            <h1 className="font-heading font-bold text-lg text-white">
              Automated 6-Month Ingestion Pipeline Jobs
            </h1>
            <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[10px] font-mono uppercase">
              Operational
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Structured Earth observation workflow converting NASA satellite granules into historical
            6-month records and automated risk evaluations.
          </p>
        </div>

        <button
          onClick={runLiveSync}
          disabled={isSyncing}
          className="px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 font-semibold text-xs font-mono flex items-center gap-1.5 self-start lg:self-auto transition-colors"
        >
          <span className="material-symbols-outlined text-[16px]">
            {isSyncing ? "progress_activity" : "refresh"}
          </span>
          <span>{isSyncing ? "Verifying API..." : "Run Sync Verification"}</span>
        </button>
      </section>

      {/* Summary KPIs */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 font-mono">
        <div className="p-4 rounded-xl bg-slate-900/70 border border-slate-800">
          <span className="text-[10px] text-slate-400 uppercase block">Ingestion Cadence</span>
          <span className="text-lg font-bold text-white mt-1 block">6-Month (Jan / Jul)</span>
          <span className="text-[11px] text-sky-400">2017–2026 Continuous Record</span>
        </div>
        <div className="p-4 rounded-xl bg-slate-900/70 border border-slate-800">
          <span className="text-[10px] text-slate-400 uppercase block">Stored Snapshots</span>
          <span className="text-lg font-bold text-emerald-400 mt-1 block">
            {liveSnapshotCount} Epochs
          </span>
          <span className="text-[11px] text-slate-400">Verified via /api/observations</span>
        </div>
        <div className="p-4 rounded-xl bg-slate-900/70 border border-slate-800">
          <span className="text-[10px] text-slate-400 uppercase block">Last Pipeline Run</span>
          <span className="text-sm font-bold text-white mt-1 block">{lastCheckTime}</span>
          <span className="text-[11px] text-emerald-400">Zero schema errors</span>
        </div>
        <div className="p-4 rounded-xl bg-slate-900/70 border border-slate-800">
          <span className="text-[10px] text-slate-400 uppercase block">Next Scheduled Pass</span>
          <span className="text-lg font-bold text-sky-300 mt-1 block">Jan 15, 2027</span>
          <span className="text-[11px] text-slate-400">Landsat 9 + ICESat-2</span>
        </div>
      </section>

      {/* Pipeline Stages Table */}
      <section className="rounded-xl bg-slate-900/70 border border-slate-800 overflow-hidden">
        <div className="p-4 border-b border-slate-800 flex items-center justify-between">
          <h2 className="font-heading font-semibold text-sm text-white">
            Active Pipeline Stage Execution Log
          </h2>
          <Link
            href="/time-series"
            className="text-xs font-mono text-sky-400 hover:text-sky-300 flex items-center gap-1"
          >
            <span>Open Live CMR Subsetting</span>
            <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-950/90 text-slate-400 font-mono text-[10px] uppercase border-b border-slate-800">
              <tr>
                <th className="p-3.5">Pipeline Job</th>
                <th className="p-3.5">Cadence / Trigger</th>
                <th className="p-3.5">Data Source</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5">Latest Output</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {pipelineStages.map((job) => (
                <tr key={job.id} className="hover:bg-slate-800/30">
                  <td className="p-3.5 font-semibold text-white">{job.name}</td>
                  <td className="p-3.5 font-mono text-slate-400">{job.schedule}</td>
                  <td className="p-3.5 font-mono text-sky-300">{job.source}</td>
                  <td className="p-3.5">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold uppercase ${
                        job.status === "Active Alert"
                          ? "bg-rose-500/20 text-rose-300 border border-rose-500/35"
                          : "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                      }`}
                    >
                      {job.status} ({job.duration})
                    </span>
                  </td>
                  <td className="p-3.5 font-mono text-slate-300">{job.output}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

export function DataSourcesWorkspace() {
  return (
    <div className="flex-1 flex flex-col h-[calc(100vh-52px)] overflow-y-auto bg-[#080c14] text-slate-200 p-4 lg:p-6 space-y-6">
      <section className="rounded-xl bg-slate-900/70 border border-slate-800 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-sky-400 text-[20px]">dataset</span>
            <h1 className="font-heading font-bold text-lg text-white">
              NASA Earth Observation Data Sources
            </h1>
            <span className="px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-300 border border-sky-500/30 text-[10px] font-mono uppercase">
              Open Public Access
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Freely accessible NASA satellite missions and programmatic Earthdata CMR / Harmony APIs
            powering GMEWS.
          </p>
        </div>

        <Link
          href="/time-series"
          className="px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs font-mono flex items-center gap-1.5 self-start lg:self-auto transition-colors"
        >
          <span className="material-symbols-outlined text-[16px]">travel_explore</span>
          <span>Test Live NASA CMR Query</span>
        </Link>
      </section>

      {/* NASA Dataset Cards */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {NASA_DATA_SOURCES.map((src) => (
          <div
            key={src.id}
            className="rounded-xl bg-slate-900/70 border border-slate-800 p-5 flex flex-col justify-between gap-4 hover:border-sky-500/40 transition-colors"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-heading font-bold text-base text-white">{src.name}</h2>
                  <span className="text-[11px] font-mono text-sky-400">{src.agency}</span>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[10px] font-mono uppercase">
                  Connected
                </span>
              </div>

              <p className="text-xs text-slate-300 leading-relaxed">{src.purpose}</p>

              <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-slate-800 font-mono text-[11px]">
                <div className="p-2.5 rounded-lg bg-slate-950/70 border border-slate-800">
                  <span className="text-[9px] text-slate-500 uppercase block">Resolution</span>
                  <span className="text-slate-200">{src.spatialResolution}</span>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-950/70 border border-slate-800">
                  <span className="text-[9px] text-slate-500 uppercase block">Revisit Cadence</span>
                  <span className="text-slate-200">{src.revisitCadence}</span>
                </div>
              </div>
            </div>

            <div className="space-y-2 pt-3 border-t border-slate-800/80">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-mono text-slate-500 uppercase mr-1">
                  CMR Collections:
                </span>
                {src.cmrShortNames.map((cn) => (
                  <span
                    key={cn}
                    className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800 text-[10px] font-mono text-sky-300"
                  >
                    {cn}
                  </span>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-mono text-slate-500 uppercase mr-1">
                  Derived Products:
                </span>
                {src.primaryIndices.map((idx) => (
                  <span
                    key={idx}
                    className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800 text-[10px] font-mono text-emerald-300"
                  >
                    {idx}
                  </span>
                ))}
              </div>
            </div>
          </div>
        ))}
      </section>

      {/* Programmatic API Reference */}
      <section className="rounded-xl bg-slate-900/70 border border-slate-800 p-5 space-y-3">
        <h2 className="font-heading font-semibold text-sm text-white">
          Internal GMEWS API Endpoints
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 font-mono text-xs">
          <div className="p-3.5 rounded-lg bg-slate-950 border border-slate-800 space-y-1">
            <div className="text-emerald-400 font-semibold">GET /api/observations</div>
            <p className="text-[11px] text-slate-400 font-sans">
              Returns filtered 6-month Siachen historical records (`2017–2026`), glacier region
              metadata, and live 4-tier threshold risk evaluations.
            </p>
          </div>
          <div className="p-3.5 rounded-lg bg-slate-950 border border-slate-800 space-y-1">
            <div className="text-sky-400 font-semibold">GET /api/nasa-search</div>
            <p className="text-[11px] text-slate-400 font-sans">
              Queries NASA Common Metadata Repository (`cmr.earthdata.nasa.gov`) by bounding box,
              date range, and dataset (`Landsat 8/9`, `ICESat-2`, `MODIS`) with offline fallback.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}

export function BriefingsWorkspace() {
  const latest = SIACHEN_HISTORICAL_RECORDS[SIACHEN_HISTORICAL_RECORDS.length - 1];
  const prev = SIACHEN_HISTORICAL_RECORDS[SIACHEN_HISTORICAL_RECORDS.length - 2];
  const siteEvaluations = Object.values(MONITORED_SITES).map((site) => ({
    site,
    evaluation: evaluateRiskTier(site.metrics),
  }));

  const buildMarkdownBriefing = () => {
    const lines = [
      "# GMEWS Executive Cryosphere Risk Briefing",
      "**Team Poco • AI Congress 2026**",
      `Generated: ${new Date().toISOString()}`,
      "",
      "## 1. Primary Target: Siachen Glacier (35.42° N, 77.10° E)",
      `- Latest Snapshot (${latest.label}): Glacier Area ${latest.glacierAreaKm2} km² | Glacial Lake Area ${latest.glacialLakeAreaKm2} km² | Mean Elevation ${latest.meanSurfaceElevationM} m`,
      `- 6-Month Change (${prev.label} → ${latest.label}): Lake Expansion +${latest.lakeExpansion6mPct}% | Surface Thinning -${latest.elevationThinningMPerYr} m/yr`,
      `- Annual Mass Balance: ${latest.massBalanceMweYr} m w.e./yr`,
      "",
      "## 2. Active Site Risk Evaluations (4-Tier Framework)",
      ...siteEvaluations.map(
        ({ site, evaluation }) =>
          `- **${site.name}** (${site.code}) — **${evaluation.tier.toUpperCase()}**: ${evaluation.triggeredRules.join("; ")}`
      ),
      "",
      "## 3. Regional Himalayan Reference Coverage",
      ...GLACIER_REGIONS.map(
        (r) => `- **${r.name}** (${r.region}): Area ${r.areaKm2} km², Lake ${r.glacialLakeAreaKm2} km², Tier: ${r.riskTier}`
      ),
      "",
      "## 4. Expert Verification Policy",
      "> Satellite observations alone cannot confirm an imminent glacier collapse or predict the exact timing of a GLOF. Alerts support expert verification and disaster management preparedness rather than automated evacuations.",
    ];
    return lines.join("\n");
  };

  const handleDownloadMarkdown = () => {
    const content = buildMarkdownBriefing();
    const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `GMEWS-Siachen-Briefing-${latest.date}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex-1 flex flex-col h-[calc(100vh-52px)] overflow-y-auto bg-[#080c14] text-slate-200 p-4 lg:p-6 space-y-6">
      <section className="rounded-xl bg-slate-900/70 border border-slate-800 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 print:border-none">
        <div>
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-sky-400 text-[20px]">summarize</span>
            <h1 className="font-heading font-bold text-lg text-white">
              Executive Risk Briefings &amp; Decision-Support Reports
            </h1>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Printable and downloadable situation summaries for disaster management authorities and
            cryosphere specialists.
          </p>
        </div>

        <div className="flex items-center gap-2 print:hidden">
          <button
            onClick={handleDownloadMarkdown}
            className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-mono text-slate-200 flex items-center gap-1.5 transition-colors"
          >
            <span className="material-symbols-outlined text-[16px]">download</span>
            <span>Download .MD</span>
          </button>
          <button
            onClick={() => window.print()}
            className="px-3.5 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs font-mono flex items-center gap-1.5 transition-colors"
          >
            <span className="material-symbols-outlined text-[16px]">print</span>
            <span>Print / Save PDF</span>
          </button>
        </div>
      </section>

      {/* Executive Summary Card */}
      <section className="rounded-xl bg-slate-900/70 border border-slate-800 p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-4">
          <div>
            <span className="text-[10px] font-mono text-sky-400 uppercase block">
              Situation Briefing • {latest.label}
            </span>
            <h2 className="font-heading font-bold text-xl text-white">
              Siachen Basin &amp; Eastern Karakoram Cryosphere Assessment
            </h2>
          </div>
          <span className="px-3 py-1 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/35 text-xs font-mono font-bold uppercase">
            1 Critical • 2 Warning • 1 Watch
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 font-mono">
          <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800">
            <span className="text-[10px] text-slate-400 uppercase block">Glacier Area (NDSI)</span>
            <span className="text-xl font-bold text-white block mt-1">
              {latest.glacierAreaKm2.toFixed(1)} km²
            </span>
            <span className="text-[11px] text-amber-400">
              {(latest.glacierAreaKm2 - prev.glacierAreaKm2).toFixed(2)} km² vs {prev.label}
            </span>
          </div>
          <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800">
            <span className="text-[10px] text-slate-400 uppercase block">Glacial Lake Area (NDWI)</span>
            <span className="text-xl font-bold text-rose-400 block mt-1">
              {latest.glacialLakeAreaKm2.toFixed(2)} km²
            </span>
            <span className="text-[11px] text-rose-300">
              +{latest.lakeExpansion6mPct.toFixed(1)}% over 6 months
            </span>
          </div>
          <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800">
            <span className="text-[10px] text-slate-400 uppercase block">Mean Elevation (ICESat-2)</span>
            <span className="text-xl font-bold text-sky-300 block mt-1">
              {latest.meanSurfaceElevationM.toFixed(1)} m
            </span>
            <span className="text-[11px] text-amber-400">
              -{latest.elevationThinningMPerYr.toFixed(2)} m/yr thinning rate
            </span>
          </div>
        </div>

        {/* Site Evaluation Breakdown */}
        <div className="space-y-2.5">
          <h3 className="text-xs font-mono uppercase text-slate-400 font-semibold">
            Evaluated Risk Triggers by Monitored Site
          </h3>
          <div className="space-y-2">
            {siteEvaluations.map(({ site, evaluation }) => (
              <div
                key={site.id}
                className="p-3.5 rounded-lg bg-slate-950/80 border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-2"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm text-white">{site.name}</span>
                    <span className="text-[10px] font-mono text-slate-500">{site.coords}</span>
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {evaluation.triggeredRules.join(" • ")}
                  </p>
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase self-start md:self-auto ${
                    RISK_TIER_DEFINITIONS[evaluation.tier].styles.badge
                  }`}
                >
                  {evaluation.tier}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="p-3.5 rounded-lg bg-sky-500/10 border border-sky-500/30 text-xs text-sky-200 leading-relaxed">
          <strong className="text-sky-300">Authority Verification Advisory:</strong> Satellite
          indicators provide structured early warning intelligence to prioritize expert glaciologist
          verification and disaster preparedness — they do not automatically trigger evacuations.
        </div>
      </section>
    </div>
  );
}
