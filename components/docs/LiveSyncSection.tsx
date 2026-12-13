"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  GLACIER_CATALOG,
  MONITORED_SITES,
  RISK_TIER_DEFINITIONS,
} from "@/lib/gmews-data";
import { runGlofScenarioSimulation } from "@/lib/scientific-models";

interface DocsSystemStatus {
  status: "OPERATIONAL" | "DEGRADED" | "OFFLINE";
  retrievalStatus: "LIVE" | "CACHED" | "UNAVAILABLE";
  latestAcquisitionDate: string | null;
  totalVerifiedGranules: number;
  authConfigured: boolean;
}

export function LiveSyncSection() {
  const [sysStatus, setSysStatus] = useState<DocsSystemStatus | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/system-status")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data) setSysStatus(data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const sites = useMemo(() => Object.values(MONITORED_SITES), []);
  // Run the exact same Froehlich (2008) + Manning-Strickler default scenario used in /glof-modeling
  const defaultGlof = useMemo(
    () =>
      runGlofScenarioSimulation({
        breachWidthM: 85.0,
        waterHeadM: 24.0,
        impulseWaveM: 12.0,
        reservoirStorageMillionM3: 78.2,
        manningN: 0.06,
      }),
    []
  );

  const warshiNode = defaultGlof.settlements.find((s) => s.id === "warshi_panamik") ?? defaultGlof.settlements[2];

  return (
    <div className="space-y-12">
      {/* Unified System State Overview (Consumes lib/gmews-data.ts + /api/system-status) */}
      <section id="live-telemetry" className="rounded-xl bg-slate-900/60 border border-slate-800 p-6 md:p-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <span className="relative flex h-3 w-3">
              <span
                className={`relative inline-flex rounded-full h-3 w-3 ${
                  sysStatus?.status === "OPERATIONAL" ? "bg-emerald-500" : "bg-amber-400"
                }`}
              />
            </span>
            <div>
              <h2 className="text-xl md:text-2xl font-heading font-semibold text-white">
                Synchronized System State &amp; Live NASA CMR Status
              </h2>
              <p className="text-xs text-slate-400">
                Directly synchronized with <code>lib/gmews-data.ts</code>, <code>lib/scientific-models.ts</code>, and <code>/api/system-status</code>
              </p>
            </div>
          </div>
          <span className="text-xs font-mono text-sky-300 uppercase">
            CMR: {sysStatus ? `${sysStatus.status} (${sysStatus.retrievalStatus})` : "Probing..."}
          </span>
        </div>

        {/* Live Metrics Grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="p-4 rounded-lg bg-slate-950/80 border border-slate-800 space-y-1">
            <span className="text-[10px] font-mono text-slate-400 uppercase">Primary Monitored Basin</span>
            <div className="text-lg font-mono font-bold text-sky-400">Siachen Glacier</div>
            <p className="text-[10px] text-slate-500 font-mono">35.42° N, 77.10° E • {GLACIER_CATALOG.length} Catalog Assets</p>
          </div>
          <div className="p-4 rounded-lg bg-slate-950/80 border border-slate-800 space-y-1">
            <span className="text-[10px] font-mono text-slate-400 uppercase">Verified NASA CMR Granules</span>
            <div className="text-lg font-mono font-bold text-emerald-400">
              {sysStatus ? sysStatus.totalVerifiedGranules.toLocaleString() : "..."}
            </div>
            <p className="text-[10px] text-slate-500 font-mono">
              Latest Pass: {sysStatus?.latestAcquisitionDate ?? "Probing"}
            </p>
          </div>
          <div className="p-4 rounded-lg bg-slate-950/80 border border-slate-800 space-y-1">
            <span className="text-[10px] font-mono text-slate-400 uppercase">Highest Provisional Tier</span>
            <div className="text-lg font-mono font-bold text-rose-400">Critical (1 Site)</div>
            <p className="text-[10px] text-amber-400/90 font-mono">Provisional Scenario (SYNTHETIC)</p>
          </div>
          <div className="p-4 rounded-lg bg-slate-950/80 border border-slate-800 space-y-1">
            <span className="text-[10px] font-mono text-slate-400 uppercase">Experimental GLOF Peak Q</span>
            <div className="text-lg font-mono font-bold text-amber-300">
              {defaultGlof.peakDischargeM3s.toLocaleString()} m³/s
            </div>
            <p className="text-[10px] text-slate-400 font-mono">
              Warshi est: {warshiNode.arrivalTimeStr} (1D model)
            </p>
          </div>
        </div>

        {/* Monitored Glacial Sites Snapshot Table (Zero Duplication!) */}
        <div className="overflow-x-auto">
          <h3 className="text-sm font-semibold text-white mb-3 flex items-center gap-2">
            <span className="material-symbols-outlined text-sky-400 text-[18px]">terrain</span>
            Unified Cryosphere Sector Matrix (Provisional Baselines)
          </h3>
          <table className="w-full text-left text-xs border border-slate-800">
            <thead className="bg-slate-950/90 text-slate-300 font-mono">
              <tr>
                <th className="p-3 border-b border-slate-800">Sector Name</th>
                <th className="p-3 border-b border-slate-800">Code</th>
                <th className="p-3 border-b border-slate-800">4-Tier Status</th>
                <th className="p-3 border-b border-slate-800">Elevation</th>
                <th className="p-3 border-b border-slate-800">Scenario Volume</th>
                <th className="p-3 border-b border-slate-800">Thinning Rate</th>
                <th className="p-3 border-b border-slate-800">Provenance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 text-slate-300">
              {sites.map((site) => {
                const style = RISK_TIER_DEFINITIONS[site.riskTier].styles;
                return (
                  <tr key={site.id}>
                    <td className="p-3 font-medium text-white">{site.name}</td>
                    <td className="p-3 font-mono text-slate-400">{site.code}</td>
                    <td className="p-3">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-mono uppercase ${style.badge}`}>
                        {site.riskTier}
                      </span>
                    </td>
                    <td className="p-3 font-mono text-slate-400">{site.elevation}</td>
                    <td className="p-3 font-mono text-slate-300">{site.volume}</td>
                    <td className="p-3 font-mono text-sky-300">{site.displacement}</td>
                    <td className="p-3 font-mono text-amber-300">{site.dataType}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Experimental GLOF Routing Outputs (Directly Computed by runGlofScenarioSimulation!) */}
      <section id="live-evacuation" className="rounded-xl bg-slate-900/60 border border-slate-800 p-6 md:p-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <span className="material-symbols-outlined text-amber-400 text-2xl">science</span>
            <div>
              <h2 className="text-xl md:text-2xl font-heading font-semibold text-white">
                Experimental 1D GLOF Scenario Wavefront Routing
              </h2>
              <p className="text-xs text-slate-400">
                Computed live via Froehlich (2008) &amp; Manning-Strickler (n = 0.06). Sensitivity estimates only — NOT validated for evacuation timing.
              </p>
            </div>
          </div>
          <span className="text-xs font-mono text-amber-400 uppercase">{defaultGlof.validationStatus}</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {defaultGlof.settlements.slice(1).map((node) => (
            <div key={node.id} className="p-4 rounded-lg bg-slate-950/80 border border-slate-800 space-y-2">
              <div className="flex justify-between items-center gap-2">
                <h4 className="font-bold text-white text-sm truncate">{node.name}</h4>
                <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-slate-800 text-slate-300 shrink-0">
                  {node.distanceKm} km
                </span>
              </div>
              <div className="text-2xl font-mono font-bold text-sky-400">{node.arrivalTimeStr}</div>
              <p className="text-xs text-slate-400 font-mono">
                Depth: {node.peakDepthM}m • Vel: {node.velocityMs} m/s
              </p>
              <div className="pt-2 text-[11px] text-slate-300 font-mono border-t border-slate-800">
                Ref High Ground: {node.safeReference} (&gt;{node.safeAltitudeM}m)
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
