"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import {
  GLACIER_REGIONS,
  MONITORED_SITES,
  NASA_DATA_SOURCES,
  RISK_TIER_DEFINITIONS,
  SIACHEN_HISTORICAL_RECORDS,
  VERIFIED_NASA_COLLECTIONS,
  evaluateRiskAssessment,
} from "@/lib/gmews-data";

interface CollectionProbe {
  key: string;
  conceptId: string;
  shortName: string;
  status: "LIVE" | "CACHED" | "UNAVAILABLE";
  granuleCount: number;
  latestAcquisition: string | null;
  error?: string;
}

interface SystemStatusData {
  status: "OPERATIONAL" | "DEGRADED" | "OFFLINE";
  retrievalStatus: "LIVE" | "CACHED" | "UNAVAILABLE";
  checkedAt: string;
  latestAcquisitionDate: string | null;
  totalVerifiedGranules: number;
  authConfigured: boolean;
  capabilities?: {
    cmrMetadataDiscovery?: string;
    publicBrowseImagery?: string;
    rawScienceFileDownloads?: string;
    automatedRasterExtraction?: string;
  };
  collections: CollectionProbe[];
}

interface ProtectedVerifyItem {
  dataset: string;
  collectionId: string;
  granuleId: string | null;
  granuleTitle: string | null;
  acquisitionDate: string | null;
  expectedFormat: string;
  discoveryError?: string;
  probe: {
    ok: boolean;
    code: string;
    httpStatus: number;
    redirectHops: number;
    sourceUrl: string;
    finalHost: string | null;
    totalFileBytes: number | null;
    bytesRead: number;
    signature: {
      detectedFormat: string;
      signatureValid: boolean;
      magicHex: string;
      detail: string;
    } | null;
    error?: string;
    verifiedAt: string;
  } | null;
}

interface ProtectedVerifyResponse {
  ok: boolean;
  authConfigured: boolean;
  status: string;
  error?: string;
  checkedAt: string;
  results: ProtectedVerifyItem[];
}

export function PipelineJobsWorkspace() {
  const [statusData, setStatusData] = useState<SystemStatusData | null>(null);
  const [isSyncing, setIsSyncing] = useState(true);
  const [probeError, setProbeError] = useState<string | null>(null);
  const [isVerifyingProtected, setIsVerifyingProtected] = useState(false);
  const [protectedReport, setProtectedReport] = useState<ProtectedVerifyResponse | null>(null);

  const runProtectedVerification = useCallback(async () => {
    setIsVerifyingProtected(true);
    try {
      const res = await fetch("/api/nasa-protected?mode=verify&dataset=both");
      const data = (await res.json()) as ProtectedVerifyResponse;
      setProtectedReport(data);
    } catch {
      setProtectedReport({
        ok: false,
        authConfigured: false,
        status: "REQUEST_FAILED",
        error: "Unable to contact /api/nasa-protected.",
        checkedAt: new Date().toISOString(),
        results: [],
      });
    } finally {
      setIsVerifyingProtected(false);
    }
  }, []);

  const runLiveProbe = useCallback(async () => {
    setIsSyncing(true);
    setProbeError(null);
    try {
      const res = await fetch("/api/system-status");
      if (!res.ok) {
        setProbeError(`System status probe returned HTTP ${res.status}`);
      } else {
        const data = (await res.json()) as SystemStatusData;
        setStatusData(data);
      }
    } catch {
      setProbeError("Unable to reach /api/system-status.");
    } finally {
      setIsSyncing(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/system-status")
      .then(async (res) => {
        if (!res.ok) {
          if (!cancelled) setProbeError(`HTTP ${res.status}`);
          return;
        }
        const data = (await res.json()) as SystemStatusData;
        if (!cancelled) setStatusData(data);
      })
      .catch(() => {
        if (!cancelled) setProbeError("Unable to reach /api/system-status.");
      })
      .finally(() => {
        if (!cancelled) setIsSyncing(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const pipelineCapabilities = [
    {
      id: "stage-cmr",
      name: "NASA Earthdata CMR Granule Discovery",
      source: "HLSL30 (C2021957657-LPCLOUD), ATL06 (C3564876127-NSIDC_CPRD), MOD10A1 (C3835767770-NSIDC_CPRD)",
      status: statusData?.status === "OPERATIONAL" ? `LIVE (${statusData.retrievalStatus})` : statusData ? statusData.status : "CHECKING",
      operational: statusData?.status === "OPERATIONAL",
      detail: statusData
        ? `${statusData.totalVerifiedGranules.toLocaleString()} Siachen granules verified (2024–2026); latest pass ${statusData.latestAcquisitionDate ?? "N/A"}.`
        : "Probing NASA CMR endpoint...",
    },
    {
      id: "stage-browse",
      name: "Public NASA Browse Imagery Retrieval",
      source: "NASA Earthdata Cloud Public S3 / CloudFront (*-prod-public/*.jpg)",
      status: "OPERATIONAL (NO AUTH)",
      operational: true,
      detail: "Public browse JPEGs rendered directly in /observations and /investigate with original acquisition timestamps.",
    },
    {
      id: "stage-raw",
      name: "Raw GeoTIFF / HDF5 Science File Download",
      source: "NASA Earthdata Protected Cloud (*-prod-protected/*.tif, *.h5)",
      status: statusData?.authConfigured ? "TOKEN CONFIGURED" : "BLOCKED — NEEDS NASA_EARTHDATA_TOKEN",
      operational: Boolean(statusData?.authConfigured),
      detail: statusData?.authConfigured
        ? "Server-side NASA_EARTHDATA_TOKEN is configured in environment variables."
        : "Protected NASA science files return HTTP 302 → 401 without an Earthdata Bearer Token in process.env.NASA_EARTHDATA_TOKEN.",
    },
    {
      id: "stage-worker",
      name: "GeoTIFF (HLSL30) & HDF5 (ICESat-2 ATL06) Processing Pipeline",
      source: "scripts/process-nasa-siachen.mjs (geotiff + h5wasm + proj4) & GitHub Actions",
      status:
        statusData?.capabilities?.automatedRasterExtraction === "DERIVED_DATASET_AVAILABLE"
          ? "DERIVED DATA AVAILABLE (/api/nasa-derived)"
          : "READY TO RUN (LOCAL / GH ACTIONS)",
      operational:
        statusData?.capabilities?.automatedRasterExtraction === "DERIVED_DATASET_AVAILABLE",
      detail:
        statusData?.capabilities?.automatedRasterExtraction === "DERIVED_DATASET_AVAILABLE"
          ? "Authentic 2024–2026 Landsat HLSL30 GeoTIFF (Fmask + NDSI/NDWI) and ICESat-2 ATL06 HDF5 transects processed and served via /api/nasa-derived & /time-series."
          : "Run `node scripts/process-nasa-siachen.mjs` locally or via GitHub Actions with NASA_EARTHDATA_TOKEN to generate data/nasa-derived-siachen.json.",
    },
  ];

  return (
    <div className="flex-1 flex flex-col h-[calc(100vh-52px)] overflow-y-auto bg-[#080c14] text-slate-200 p-4 lg:p-6 space-y-6">
      <section className="rounded-xl bg-slate-900/70 border border-slate-800 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="material-symbols-outlined text-sky-400 text-[20px]">sync_alt</span>
            <h1 className="font-heading font-bold text-lg text-white">
              Ingestion Pipeline &amp; System Capabilities Status
            </h1>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-mono uppercase ${
                statusData?.status === "OPERATIONAL"
                  ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                  : "bg-amber-500/15 text-amber-300 border border-amber-500/30"
              }`}
            >
              CMR: {statusData ? statusData.status : "CHECKING"}
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Real server-side status of NASA CMR discovery, public browse access, authentication configuration, and raster processing boundaries.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto">
          <button
            onClick={runProtectedVerification}
            disabled={isVerifyingProtected}
            className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 border border-slate-700 text-slate-200 font-semibold text-xs font-mono flex items-center gap-1.5"
          >
            <span className="material-symbols-outlined text-[16px] text-amber-400">verified_user</span>
            <span>
              {isVerifyingProtected
                ? "Validating Protected Files..."
                : "Test Protected Landsat & ATL06"}
            </span>
          </button>
          <button
            onClick={runLiveProbe}
            disabled={isSyncing}
            className="px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 font-semibold text-xs font-mono flex items-center gap-1.5"
          >
            <span className="material-symbols-outlined text-[16px]">refresh</span>
            <span>{isSyncing ? "Probing NASA CMR..." : "Re-Probe NASA CMR"}</span>
          </button>
        </div>
      </section>

      {/* Protected Scientific File Binary Validation Panel */}
      {protectedReport && (
        <section className="rounded-xl bg-slate-900/70 border border-slate-800 p-4 space-y-3 text-xs font-mono">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-white">
                Protected NASA Scientific File Verification
              </span>
              <span
                className={`px-2 py-0.5 rounded text-[10px] ${
                  protectedReport.ok
                    ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                    : "bg-amber-500/15 text-amber-300 border border-amber-500/30"
                }`}
              >
                {protectedReport.status}
              </span>
            </div>
            <span className="text-[10px] text-slate-500">
              Token Configured: {protectedReport.authConfigured ? "YES (server-side)" : "NO"}
            </span>
          </div>

          {protectedReport.error && (
            <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-200 font-sans">
              {protectedReport.error}
            </div>
          )}

          {protectedReport.results.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {protectedReport.results.map((item) => (
                <div
                  key={item.collectionId}
                  className="p-3.5 rounded-lg bg-slate-950/80 border border-slate-800 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-white font-semibold">{item.dataset}</span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] ${
                        item.probe?.ok
                          ? "bg-emerald-500/15 text-emerald-300"
                          : "bg-rose-500/15 text-rose-300"
                      }`}
                    >
                      {item.probe?.ok ? "VERIFIED BINARY" : item.probe?.code ?? "DISCOVERY FAILED"}
                    </span>
                  </div>
                  <div className="text-[10.5px] text-sky-300">
                    {item.collectionId} • Acq: {item.acquisitionDate ?? "N/A"}
                  </div>
                  <div className="text-[10.5px] text-slate-300 truncate" title={item.granuleTitle ?? ""}>
                    Granule: {item.granuleTitle ?? "N/A"}
                  </div>
                  {item.probe ? (
                    <div className="text-[10px] text-slate-400 space-y-0.5 pt-1 border-t border-slate-800">
                      <div>
                        HTTP {item.probe.httpStatus} ({item.probe.redirectHops} redirect hop(s)) • Size:{" "}
                        {item.probe.totalFileBytes
                          ? `${(item.probe.totalFileBytes / (1024 * 1024)).toFixed(2)} MB`
                          : "N/A"}
                      </div>
                      {item.probe.signature && (
                        <div className={item.probe.signature.signatureValid ? "text-emerald-300" : "text-rose-300"}>
                          Format: {item.probe.signature.detectedFormat} • Magic: 0x{item.probe.signature.magicHex}
                        </div>
                      )}
                      {item.probe.error && <div className="text-rose-300">{item.probe.error}</div>}
                    </div>
                  ) : (
                    <div className="text-rose-300 text-[10px]">{item.discoveryError}</div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {probeError && (
        <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs font-mono text-rose-200">
          {probeError}
        </div>
      )}

      {/* Honest KPI Row */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 font-mono">
        <div className="p-4 rounded-xl bg-slate-900/70 border border-slate-800">
          <span className="text-[10px] text-slate-400 uppercase block">Verified Siachen Granules</span>
          <span className="text-lg font-bold text-emerald-400 mt-1 block">
            {statusData ? statusData.totalVerifiedGranules.toLocaleString() : "..."}
          </span>
          <span className="text-[11px] text-slate-400">2024–2026 CMR (HLSL30+ATL06+MOD10A1)</span>
        </div>
        <div className="p-4 rounded-xl bg-slate-900/70 border border-slate-800">
          <span className="text-[10px] text-slate-400 uppercase block">Latest Satellite Acquisition</span>
          <span className="text-lg font-bold text-white mt-1 block">
            {statusData?.latestAcquisitionDate ?? "Unavailable"}
          </span>
          <span className="text-[11px] text-sky-400">Periodic revisit (not continuous stream)</span>
        </div>
        <div className="p-4 rounded-xl bg-slate-900/70 border border-slate-800">
          <span className="text-[10px] text-slate-400 uppercase block">Last Server Probe</span>
          <span className="text-sm font-bold text-white mt-1 block">
            {statusData ? `${statusData.checkedAt.slice(0, 19).replace("T", " ")} UTC` : "..."}
          </span>
          <span className="text-[11px] text-slate-400">Status: {statusData?.retrievalStatus ?? "PROBING"}</span>
        </div>
        <div className="p-4 rounded-xl bg-slate-900/70 border border-slate-800">
          <span className="text-[10px] text-slate-400 uppercase block">Earthdata Bearer Token</span>
          <span className={`text-lg font-bold mt-1 block ${statusData?.authConfigured ? "text-emerald-400" : "text-amber-400"}`}>
            {statusData?.authConfigured ? "Configured" : "Not Set"}
          </span>
          <span className="text-[11px] text-slate-400">Env: NASA_EARTHDATA_TOKEN</span>
        </div>
      </section>

      {/* Per-Collection Live CMR Probe Cards */}
      {statusData && (
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4 font-mono text-xs">
          {statusData.collections.map((c) => (
            <div key={c.key} className="p-4 rounded-xl bg-slate-900/70 border border-slate-800 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-white">{c.shortName}</span>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] ${
                    c.status === "LIVE"
                      ? "bg-emerald-500/15 text-emerald-300"
                      : c.status === "CACHED"
                      ? "bg-sky-500/15 text-sky-300"
                      : "bg-rose-500/15 text-rose-300"
                  }`}
                >
                  {c.status}
                </span>
              </div>
              <div className="text-[10.5px] text-sky-300">{c.conceptId}</div>
              <div className="text-slate-300">Siachen Hits (2024–2026): {c.granuleCount.toLocaleString()}</div>
              <div className="text-slate-400">Latest Pass: {c.latestAcquisition ?? "Unavailable"}</div>
              {c.error && <div className="text-rose-300 text-[10px]">{c.error}</div>}
            </div>
          ))}
        </section>
      )}

      {/* Honest Capability Boundary Table */}
      <section className="rounded-xl bg-slate-900/70 border border-slate-800 overflow-hidden">
        <div className="p-4 border-b border-slate-800 flex items-center justify-between">
          <h2 className="font-heading font-semibold text-sm text-white">
            Pipeline Stage Verification Matrix
          </h2>
          <Link href="/observations" className="text-xs font-mono text-sky-400 hover:text-sky-300">
            Inspect Live NASA Granules →
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-950/90 text-slate-400 font-mono text-[10px] uppercase border-b border-slate-800">
              <tr>
                <th className="p-3.5">Pipeline Stage</th>
                <th className="p-3.5">Verified Source / Component</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5">Operational Reality</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {pipelineCapabilities.map((stage) => (
                <tr key={stage.id} className="hover:bg-slate-800/30">
                  <td className="p-3.5 font-semibold text-white">{stage.name}</td>
                  <td className="p-3.5 font-mono text-[11px] text-sky-300">{stage.source}</td>
                  <td className="p-3.5">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold uppercase whitespace-nowrap ${
                        stage.operational
                          ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                          : "bg-amber-500/15 text-amber-300 border border-amber-500/30"
                      }`}
                    >
                      {stage.status}
                    </span>
                  </td>
                  <td className="p-3.5 text-slate-300">{stage.detail}</td>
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
          <div className="flex flex-wrap items-center gap-2">
            <span className="material-symbols-outlined text-sky-400 text-[20px]">dataset</span>
            <h1 className="font-heading font-bold text-lg text-white">
              Verified NASA Earthdata Collections &amp; Auth Boundary
            </h1>
            <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[10px] font-mono uppercase">
              CMR Metadata Public
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            All NASA Collection Concept IDs below were live-verified against <code>cmr.earthdata.nasa.gov</code> for Siachen Glacier and 4 Himalayan reference basins.
          </p>
        </div>

        <Link
          href="/observations"
          className="px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs font-mono flex items-center gap-1.5 self-start lg:self-auto"
        >
          <span className="material-symbols-outlined text-[16px]">travel_explore</span>
          <span>Query Live CMR Granules</span>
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
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="font-heading font-bold text-base text-white">{src.name}</h2>
                  <span className="text-[11px] font-mono text-sky-400">{src.agency}</span>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[10px] font-mono uppercase shrink-0">
                  Metadata Live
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

              <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/25 text-[11px] text-amber-200">
                <strong>Limitation:</strong> {src.limitations}
              </div>
            </div>

            <div className="space-y-2 pt-3 border-t border-slate-800/80">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-mono text-slate-500 uppercase mr-1">
                  Verified Concept IDs:
                </span>
                {src.verifiedCollectionIds.map((cid) => (
                  <span
                    key={cid}
                    className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800 text-[10px] font-mono text-sky-300"
                  >
                    {cid}
                  </span>
                ))}
              </div>
              <div className="flex items-center justify-between text-[10px] font-mono">
                <span className="text-emerald-300">Metadata: {src.metadataAccess}</span>
                <span className="text-amber-300">Raw Files: {src.rawDownloadAccess}</span>
              </div>
            </div>
          </div>
        ))}
      </section>

      {/* Complete Verified Concept ID Reference Table & API Docs */}
      <section className="rounded-xl bg-slate-900/70 border border-slate-800 p-5 space-y-4">
        <h2 className="font-heading font-semibold text-sm text-white">
          Verified NASA CMR Collection Registry &amp; Internal API Endpoints
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs font-mono border border-slate-800">
            <thead className="bg-slate-950 text-slate-400 text-[10px] uppercase">
              <tr>
                <th className="p-2.5 border-b border-slate-800">Short Name</th>
                <th className="p-2.5 border-b border-slate-800">Concept ID</th>
                <th className="p-2.5 border-b border-slate-800">Provider</th>
                <th className="p-2.5 border-b border-slate-800">Start Date</th>
                <th className="p-2.5 border-b border-slate-800">Public vs Auth</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 text-slate-300">
              {Object.values(VERIFIED_NASA_COLLECTIONS).map((col) => (
                <tr key={col.conceptId}>
                  <td className="p-2.5 text-white font-semibold">{col.shortName} v{col.version}</td>
                  <td className="p-2.5 text-sky-300">{col.conceptId}</td>
                  <td className="p-2.5">{col.provider}</td>
                  <td className="p-2.5">{col.startDate}</td>
                  <td className="p-2.5 text-[10.5px]">Metadata/Browse: Public • Raw: Earthdata Token</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 font-mono text-xs pt-2">
          <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 space-y-1">
            <div className="text-sky-400 font-semibold">GET /api/nasa-search</div>
            <p className="text-[11px] text-slate-400 font-sans">
              Live NASA CMR proxy with validation, platform separation (L8 vs L9), pagination, and 5-min caching.
            </p>
          </div>
          <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 space-y-1">
            <div className="text-emerald-400 font-semibold">GET /api/observations</div>
            <p className="text-[11px] text-slate-400 font-sans">
              Serves unified provenance-labeled observations, regional baselines, and centralized risk evaluations.
            </p>
          </div>
          <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 space-y-1">
            <div className="text-amber-400 font-semibold">GET /api/system-status</div>
            <p className="text-[11px] text-slate-400 font-sans">
              Probes live NASA CMR health for Siachen collections and reports latest real acquisition timestamps.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}

export function BriefingsWorkspace() {
  const [liveStatus, setLiveStatus] = useState<SystemStatusData | null>(null);
  const [derivedMeta, setDerivedMeta] = useState<{
    generatedAt: string;
    totalBboxAreaKm2: number;
    epochsCount: number;
    tracksCount: number;
    latestEpochLabel: string;
    latestEpochClearPct: number;
    latestEpochSnowKm2: number;
    thinningRateStatus: string;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/system-status")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data) setLiveStatus(data);
      })
      .catch(() => {});
    fetch("/api/nasa-derived")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.available && data?.dataset) {
          const ds = data.dataset;
          const lastEp = ds.landsatHlsl30Epochs?.[ds.landsatHlsl30Epochs.length - 1];
          setDerivedMeta({
            generatedAt: ds.generatedAt,
            totalBboxAreaKm2: ds.region?.totalBboxAreaKm2 ?? 4230.89,
            epochsCount: ds.landsatHlsl30Epochs?.length ?? 0,
            tracksCount: ds.icesat2Atl06Tracks?.length ?? 0,
            latestEpochLabel: lastEp?.label ?? "Jul 2026",
            latestEpochClearPct: lastEp?.clearSkyCoveragePct ?? 0,
            latestEpochSnowKm2: lastEp?.bboxSnowIceAreaKm2 ?? lastEp?.snowIceAreaKm2 ?? 0,
            thinningRateStatus: ds.thinningRateStatus ?? "DISABLED_NO_SLOPE_COREGISTRATION_OR_REF_DEM",
          });
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // Legacy synthetic baseline snapshot (2017–2024 presentation reference)
  const latestPopulated = useMemo(() => {
    const populated = SIACHEN_HISTORICAL_RECORDS.filter((r) => r.glacierAreaKm2 !== null);
    return populated[populated.length - 1] ?? SIACHEN_HISTORICAL_RECORDS[15];
  }, []);

  const siteEvaluations = useMemo(
    () =>
      Object.values(MONITORED_SITES).map((site) => ({
        site,
        evaluation: evaluateRiskAssessment({
          ...site.metrics,
          dataType: site.dataType,
          uncertaintyNote: site.provenanceNote,
        }),
      })),
    []
  );

  const buildMarkdownBriefing = () => {
    const lines = [
      "# GMEWS Executive Cryosphere Risk Briefing",
      "**Team Poco • AI Congress**",
      `Generated: ${new Date().toISOString()}`,
      "",
      "> **PROVENANCE & LIMITATIONS NOTICE:** Live NASA CMR granule metadata is verified for 2024–2026 (`LIVE`/`CACHED`), and authentic processed `HLSL30 v2.0` GeoTIFF (`DERIVED`) & `ICESat-2 ATL06 V007` HDF5 (`NASA_OBSERVED`) outputs are served via `/api/nasa-derived`. Legacy 2017–2024 numerical area/elevation/mass-balance baselines remain clearly separated as `SYNTHETIC / UNVERIFIED`. Risk thresholds are provisional and GLOF routing is an experimental 1D scenario simulator.",
      "",
      "## 1. Separated Timestamps & NASA Coverage (Siachen: 35.42° N, 77.10° E)",
      `- Latest NASA Satellite Acquisition: ${liveStatus?.latestAcquisitionDate ?? "N/A"} (CMR ${liveStatus?.retrievalStatus ?? "N/A"})`,
      `- Last CMR Retrieval Timestamp: ${liveStatus?.checkedAt ?? "N/A"}`,
      `- Last Scientific Processing Timestamp: ${derivedMeta?.generatedAt ?? "N/A"}`,
      "- Dataset Coverage Periods: 2024–2026 (NASA Derived HLSL30 & ATL06) | 2017–2024 (Synthetic Reference Baseline)",
      `- Verified Siachen Granules (2024–2026): ${liveStatus?.totalVerifiedGranules ?? "N/A"} across HLSL30, ATL06, MOD10A1`,
      "",
      "## 2. Authentic Processed NASA GeoTIFF & HDF5 Summary (2024–2026 — DERIVED / NASA_OBSERVED)",
      derivedMeta
        ? `- Exact WGS84-Masked BBox: ${derivedMeta.totalBboxAreaKm2.toLocaleString()} km² | ${derivedMeta.epochsCount} HLSL30 epochs & ${derivedMeta.tracksCount} valid ATL06 tracks | Latest (${derivedMeta.latestEpochLabel}): ${derivedMeta.latestEpochClearPct}% clear, ${derivedMeta.latestEpochSnowKm2.toFixed(1)} km² BBox Snow/Ice (NOT glacier polygon or mass balance) | Thinning dh/dt: ${derivedMeta.thinningRateStatus}`
        : "- Processed NASA GeoTIFF/HDF5 summary loading or unavailable.",
      "",
      `## 3. Legacy Synthetic Baseline Snapshot (${latestPopulated.label} — ${latestPopulated.dataType})`,
      `- Baseline Glacier Area: ${latestPopulated.glacierAreaKm2 ?? "N/A"} km² | Baseline Lake Area: ${latestPopulated.glacialLakeAreaKm2 ?? "N/A"} km² | Baseline Elevation: ${latestPopulated.meanSurfaceElevationM ?? "N/A"} m (${latestPopulated.dataType})`,
      "",
      "## 4. Provisional Site Risk Evaluations (4-Tier Framework — SYNTHETIC Site Baselines)",
      ...siteEvaluations.map(
        ({ site, evaluation }) =>
          `- **${site.name}** (${site.code}) — **${evaluation.tier.toUpperCase()}** (Confidence: ${evaluation.confidence}, Provenance: ${evaluation.dataType}): ${evaluation.triggeredRules.join("; ")}`
      ),
      "",
      "## 5. Monitored Glacier Regions (Verified CMR Bounding Boxes)",
      ...GLACIER_REGIONS.map(
        (r) => `- **${r.name}** (${r.region}, bbox \`${r.bbox}\`): Baseline Area ${r.areaKm2} km² (${r.dataType}), Provisional Tier: ${r.riskTier}`
      ),
      "",
      "## 6. Human-in-the-Loop Verification Policy",
      "> Satellite observations and experimental 1D GLOF models cannot guarantee flood arrival timing or trigger automated evacuations. All advisories require glaciologist review and civil authority verification.",
    ];
    return lines.join("\n");
  };

  const handleDownloadMarkdown = () => {
    const content = buildMarkdownBriefing();
    const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `GMEWS-Siachen-Briefing-${new Date().toISOString().slice(0, 10)}.md`;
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
            Printable and downloadable situation summaries combining live NASA CMR acquisition status with clearly labeled provisional baseline scenarios.
          </p>
        </div>

        <div className="flex items-center gap-2 print:hidden">
          <button
            onClick={handleDownloadMarkdown}
            className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-mono text-slate-200 flex items-center gap-1.5"
          >
            <span className="material-symbols-outlined text-[16px]">download</span>
            <span>Download .MD</span>
          </button>
          <button
            onClick={() => window.print()}
            className="px-3.5 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs font-mono flex items-center gap-1.5"
          >
            <span className="material-symbols-outlined text-[16px]">print</span>
            <span>Print / Save PDF</span>
          </button>
        </div>
      </section>

      <section className="rounded-xl bg-slate-900/70 border border-slate-800 p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-4">
          <div>
            <span className="text-[10px] font-mono text-sky-400 block">
              Latest NASA Acq: {liveStatus?.latestAcquisitionDate ?? "Probing..."} • Last CMR Retrieval:{" "}
              {liveStatus?.checkedAt ? `${liveStatus.checkedAt.slice(0, 19).replace("T", " ")} UTC` : "..."} • Last Processing:{" "}
              {derivedMeta?.generatedAt ? `${derivedMeta.generatedAt.slice(0, 19).replace("T", " ")} UTC` : "..."} • Coverage: 2024–2026 (Derived) / 2017–2024 (Synthetic)
            </span>
            <h2 className="font-heading font-bold text-xl text-white">
              Siachen Basin &amp; Eastern Karakoram Cryosphere Assessment
            </h2>
          </div>
          <span className="px-3 py-1 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/35 text-xs font-mono font-bold uppercase">
            Provisional Assessment
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 font-mono">
          <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800">
            <span className="text-[10px] text-slate-400 uppercase block">
              Derived BBox Snow/Ice ({derivedMeta?.latestEpochLabel ?? "Jul 2026"}) • DERIVED
            </span>
            <span className="text-xl font-bold text-sky-300 block mt-1">
              {derivedMeta ? `${derivedMeta.latestEpochSnowKm2.toFixed(1)} km²` : "..."}
            </span>
            <span className="text-[11px] text-emerald-300">
              {derivedMeta ? `${derivedMeta.latestEpochClearPct}% clear of ${derivedMeta.totalBboxAreaKm2.toLocaleString()} km² bbox` : "Loading /api/nasa-derived"}
            </span>
          </div>
          <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800">
            <span className="text-[10px] text-slate-400 uppercase block">Baseline Lake Area ({latestPopulated.label})</span>
            <span className="text-xl font-bold text-rose-400 block mt-1">
              {latestPopulated.glacialLakeAreaKm2 !== null ? `${latestPopulated.glacialLakeAreaKm2.toFixed(2)} km²` : "N/A"}
            </span>
            <span className="text-[11px] text-rose-300">
              {latestPopulated.lakeExpansion6mPct !== null ? `+${latestPopulated.lakeExpansion6mPct.toFixed(1)}% 6m` : "N/A"} • {latestPopulated.dataType} (2024–2026 NASA Derived on /time-series)
            </span>
          </div>
          <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800">
            <span className="text-[10px] text-slate-400 uppercase block">Verified NASA CMR Granules</span>
            <span className="text-xl font-bold text-emerald-400 block mt-1">
              {liveStatus ? liveStatus.totalVerifiedGranules.toLocaleString() : "..."}
            </span>
            <span className="text-[11px] text-sky-400">
              Latest Pass: {liveStatus?.latestAcquisitionDate ?? "Probing"} ({liveStatus?.retrievalStatus ?? "..."})
            </span>
          </div>
        </div>

        <div className="space-y-2.5">
          <h3 className="text-xs font-mono uppercase text-slate-400 font-semibold">
            Evaluated Risk Triggers by Monitored Site (Provisional)
          </h3>
          <div className="space-y-2">
            {siteEvaluations.map(({ site, evaluation }) => (
              <div
                key={site.id}
                className="p-3.5 rounded-lg bg-slate-950/80 border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-2"
              >
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-sm text-white">{site.name}</span>
                    <span className="text-[10px] font-mono text-slate-500">{site.coords}</span>
                    <span className="text-[9.5px] font-mono px-1.5 py-0.2 rounded bg-slate-800 text-amber-300">
                      {evaluation.dataType} • Confidence: {evaluation.confidence}
                    </span>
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
          indicators and experimental 1D GLOF models support expert glaciologist verification and
          preparedness — they do not replace field instrumentation or automatically trigger evacuations.
        </div>
      </section>
    </div>
  );
}
