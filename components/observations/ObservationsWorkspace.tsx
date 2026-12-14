"use client";

import React, { useState, useMemo, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  GLACIER_REGIONS,
  type NasaGranuleRecord,
} from "@/lib/gmews-data";
import { INSTRUMENT_BAND_SPECS } from "@/lib/scientific-models";

type BandMode = "RGB" | "FCC" | "NDSI" | "NDWI" | "NIR/SWIR";

interface NasaSearchPayload {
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

const DATASET_OPTIONS = [
  { value: "all", label: "All NASA" },
  { value: "Landsat 8", label: "Landsat 8" },
  { value: "Landsat 9", label: "Landsat 9" },
  { value: "Landsat 8/9", label: "Landsat 8/9" },
  { value: "ICESat-2", label: "ICESat-2 ATL06" },
  { value: "ICESat-2 ATL08", label: "ICESat-2 ATL08" },
  { value: "MODIS", label: "MODIS Terra" },
  { value: "MODIS Aqua", label: "MODIS Aqua" },
  { value: "MODIS Reflectance", label: "MODIS MOD09GA" },
] as const;

const SPECTRAL_SPECS: Record<
  BandMode,
  { title: string; formula: string; threshold: string; accentClass: string; borderClass: string }
> = {
  RGB: {
    title: "True Color Visual Preview (RGB)",
    formula: "Red (B04) · Green (B03) · Blue (B02)",
    threshold: "Public NASA browse JPEG (natural preview)",
    accentClass: "text-slate-200",
    borderClass: "border-slate-700",
  },
  FCC: {
    title: "False Color Contrast Preview (FCC)",
    formula: "NIR (B05) · Red (B04) · Green (B03)",
    threshold: "Visual contrast filter on browse JPEG (raw bands require token)",
    accentClass: "text-cyan-300",
    borderClass: "border-cyan-500/40",
  },
  NDSI: {
    title: "Normalized Difference Snow Index (NDSI — Hall et al., 1995)",
    formula: "(Green - SWIR1) / (Green + SWIR1)  [HLSL30: (B03-B06)/(B03+B06)]",
    threshold: "NDSI > 0.40 & NIR (B05) > 0.11 for bbox snow/ice (processed GeoTIFFs on /time-series)",
    accentClass: "text-sky-300",
    borderClass: "border-sky-500/50",
  },
  NDWI: {
    title: "McFeeters NDWI (1996) — NOT Xu MNDWI",
    formula: "(Green - NIR) / (Green + NIR)  [HLSL30: (B03-B05)/(B03+B05)]",
    threshold: "McFeeters NDWI > 0.30 & NDSI <= 0.40 & SWIR1 < 0.10 (MNDWI uses Green/SWIR1 and confuses snow with water)",
    accentClass: "text-emerald-300",
    borderClass: "border-emerald-500/50",
  },
  "NIR/SWIR": {
    title: "NIR / SWIR1 Clean Ice Band Ratio",
    formula: "NIR (B05) / SWIR1 (B06)",
    threshold: "Ratio > 2.0 separates clean ice from debris mantle (needs raw .tif)",
    accentClass: "text-purple-300",
    borderClass: "border-purple-500/50",
  },
};

export default function ObservationsWorkspace() {
  const [regionId, setRegionId] = useState<string>("siachen");
  const [customBbox, setCustomBbox] = useState<string>("76.75,35.15,77.45,35.75");
  const [regionLabel, setRegionLabel] = useState<string>("Siachen Glacier");
  const [datasetFilter, setDatasetFilter] = useState<string>("Landsat 8/9");
  const [startDate, setStartDate] = useState<string>("2024-01-01");
  const [endDate, setEndDate] = useState<string>("2026-12-31");
  const [page, setPage] = useState<number>(1);
  const [searchQuery, setSearchQuery] = useState<string>("");

  const [payload, setPayload] = useState<NasaSearchPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [imgFailedUrl, setImgFailedUrl] = useState<string | null>(null);
  const [probeBusy, setProbeBusy] = useState<boolean>(false);
  const [probeMessage, setProbeMessage] = useState<{ ok: boolean; text: string } | null>(null);

  // Visualizer adjustments (visual contrast preview on public browse JPEGs)
  const [activeBandMode, setActiveBandMode] = useState<BandMode>("RGB");
  const [brightness, setBrightness] = useState<number>(100);
  const [contrast, setContrast] = useState<number>(105);
  const [showGrid, setShowGrid] = useState<boolean>(false);
  const [imgZoom, setImgZoom] = useState<number>(1);
  const [imgPan, setImgPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState<boolean>(false);
  const [panStart, setPanStart] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  const fetchGranules = useCallback(
    async (bboxVal: string, dsVal: string, startVal: string, endVal: string, pageVal: number) => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const params = new URLSearchParams({
          bbox: bboxVal,
          dataset: dsVal,
          startDate: startVal,
          endDate: endVal,
          page: String(pageVal),
          pageSize: "12",
        });
        const res = await fetch(`/api/nasa-search?${params.toString()}`);
        const data = (await res.json()) as NasaSearchPayload;
        if (!res.ok) {
          setErrorMsg(data.error || `NASA CMR query failed with HTTP ${res.status}`);
          setPayload(null);
        } else {
          setPayload(data);
          if (data.granules.length > 0) {
            setSelectedId(data.granules[0].id);
          } else {
            setSelectedId(null);
          }
        }
      } catch {
        setErrorMsg("Unable to contact /api/nasa-search. Check network connectivity.");
        setPayload(null);
      } finally {
        setLoading(false);
      }
    },
    []
  );

  // Initial mount: read optional ?region= or ?bbox= query params cleanly
  useEffect(() => {
    let initBbox = "76.75,35.15,77.45,35.75";
    let initLabel = "Siachen Glacier";
    let initRegionId = "siachen";

    if (typeof window !== "undefined") {
      const sp = new URLSearchParams(window.location.search);
      const qRegion = sp.get("region");
      const qBbox = sp.get("bbox");
      const qName = sp.get("name");
      if (qRegion) {
        const found = GLACIER_REGIONS.find((r) => r.id === qRegion);
        if (found) {
          initBbox = found.bbox;
          initLabel = found.name;
          initRegionId = found.id;
        }
      } else if (qBbox) {
        initBbox = qBbox;
        initLabel = qName || "Custom Basin BBox";
        initRegionId = "custom";
      }
    }

    let cancelled = false;
    const params = new URLSearchParams({
      bbox: initBbox,
      dataset: "Landsat 8/9",
      startDate: "2024-01-01",
      endDate: "2026-12-31",
      page: "1",
      pageSize: "12",
    });

    fetch(`/api/nasa-search?${params.toString()}`)
      .then(async (res) => {
        const data = (await res.json()) as NasaSearchPayload;
        if (cancelled) return;
        setRegionId(initRegionId);
        setCustomBbox(initBbox);
        setRegionLabel(initLabel);
        if (!res.ok) {
          setErrorMsg(data.error || `HTTP ${res.status}`);
          setPayload(null);
        } else {
          setPayload(data);
          setSelectedId(data.granules[0]?.id ?? null);
        }
      })
      .catch(() => {
        if (!cancelled) setErrorMsg("Unable to contact /api/nasa-search.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const handleRegionChange = (nextRegionId: string) => {
    setRegionId(nextRegionId);
    const found = GLACIER_REGIONS.find((r) => r.id === nextRegionId);
    if (found) {
      setCustomBbox(found.bbox);
      setRegionLabel(found.name);
      setPage(1);
      fetchGranules(found.bbox, datasetFilter, startDate, endDate, 1);
    }
  };

  const handleDatasetChange = (nextDs: string) => {
    setDatasetFilter(nextDs);
    setPage(1);
    fetchGranules(customBbox, nextDs, startDate, endDate, 1);
  };

  const handlePageChange = (nextPage: number) => {
    setPage(nextPage);
    fetchGranules(customBbox, datasetFilter, startDate, endDate, nextPage);
  };

  const filteredGranules = useMemo(() => {
    const list = payload?.granules ?? [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (g) =>
        g.title.toLowerCase().includes(q) ||
        g.id.toLowerCase().includes(q) ||
        g.dataset.toLowerCase().includes(q) ||
        g.collectionId.toLowerCase().includes(q)
    );
  }, [payload, searchQuery]);

  const selectedGranule = useMemo(() => {
    if (!filteredGranules.length) return null;
    return filteredGranules.find((g) => g.id === selectedId) ?? filteredGranules[0];
  }, [filteredGranules, selectedId]);

  const activeInstrumentSpec = useMemo(() => {
    if (!selectedGranule) return INSTRUMENT_BAND_SPECS.HLSL30;
    if (selectedGranule.shortName === "MYD10A1") return INSTRUMENT_BAND_SPECS.MODIS_AQUA;
    if (selectedGranule.shortName.startsWith("MOD")) return INSTRUMENT_BAND_SPECS.MODIS_TERRA;
    return INSTRUMENT_BAND_SPECS.HLSL30;
  }, [selectedGranule]);

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    setIsPanning(true);
    setPanStart({ x: e.clientX - imgPan.x, y: e.clientY - imgPan.y });
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isPanning) return;
    setImgPan({ x: e.clientX - panStart.x, y: e.clientY - panStart.y });
  };

  const handleMouseUp = () => setIsPanning(false);

  const handleVerifyProtectedGranule = async () => {
    if (!selectedGranule?.downloadUrl) return;
    setProbeBusy(true);
    setProbeMessage(null);
    try {
      const expected = selectedGranule.downloadUrl.toLowerCase().endsWith(".h5")
        ? "hdf5"
        : selectedGranule.downloadUrl.toLowerCase().endsWith(".tif")
        ? "geotiff"
        : "auto";
      const params = new URLSearchParams({
        mode: "probe",
        url: selectedGranule.downloadUrl,
        format: expected,
      });
      const res = await fetch(`/api/nasa-protected?${params.toString()}`);
      const data = await res.json();
      if (res.ok && data?.probe?.ok) {
        const sizeMb = data.probe.totalFileBytes
          ? `${(data.probe.totalFileBytes / (1024 * 1024)).toFixed(2)} MB`
          : "size N/A";
        setProbeMessage({
          ok: true,
          text: `Verified ${data.probe.signature?.detectedFormat ?? "binary"} (HTTP ${data.probe.httpStatus}, ${sizeMb}, magic 0x${data.probe.signature?.magicHex ?? ""}).`,
        });
      } else {
        setProbeMessage({
          ok: false,
          text: data?.probe?.error || data?.error || `Verification failed (HTTP ${res.status}).`,
        });
      }
    } catch {
      setProbeMessage({ ok: false, text: "Unable to contact /api/nasa-protected." });
    } finally {
      setProbeBusy(false);
    }
  };

  const resetViewport = () => {
    setImgZoom(1);
    setImgPan({ x: 0, y: 0 });
    setBrightness(100);
    setContrast(105);
    setProbeMessage(null);
  };

  const activeSpec = SPECTRAL_SPECS[activeBandMode];
  const browseAvailable = Boolean(
    selectedGranule?.browseUrl && imgFailedUrl !== selectedGranule.browseUrl
  );

  return (
    <div className="flex-1 flex flex-col h-[calc(100vh-52px)] overflow-hidden p-3.5 bg-[#080c14] text-slate-200 select-none">
      <div className="flex-1 grid grid-cols-1 xl:grid-cols-12 gap-3.5 h-full min-h-0 overflow-hidden">
        {/* LEFT COLUMN: LIVE NASA CMR GRANULE CATALOG */}
        <div className="xl:col-span-4 flex flex-col h-full min-h-0 rounded-xl bg-slate-900/60 border border-slate-800 overflow-hidden shadow-xl backdrop-blur-md">
          <div className="p-3.5 border-b border-slate-800 bg-slate-950/40 flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h1 className="text-sm font-semibold text-slate-100 font-sans truncate">
                  Live NASA CMR Observations
                </h1>
                <p className="text-[11px] text-slate-400 font-mono truncate">
                  {regionLabel} • BBox {customBbox}
                </p>
              </div>
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-mono font-semibold shrink-0 ${
                  payload?.status === "LIVE"
                    ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                    : payload?.status === "CACHED"
                    ? "bg-sky-500/15 text-sky-300 border border-sky-500/30"
                    : "bg-amber-500/15 text-amber-300 border border-amber-500/30"
                }`}
              >
                {loading ? "QUERYING" : payload ? `${payload.status} • ${payload.totalHits.toLocaleString()}` : "ERROR"}
              </span>
            </div>

            {/* Region Selector & Date Range */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 text-[11px] font-mono">
              <select
                aria-label="Glacier region"
                value={regionId}
                onChange={(e) => handleRegionChange(e.target.value)}
                className="px-2 py-1 rounded bg-slate-950 border border-slate-800 text-slate-200 focus:outline-none focus:border-sky-500"
              >
                {GLACIER_REGIONS.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name.split(" &")[0]}
                  </option>
                ))}
                {regionId === "custom" && <option value="custom">Custom BBox</option>}
              </select>
              <input
                type="date"
                aria-label="Start date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="px-2 py-1 rounded bg-slate-950 border border-slate-800 text-slate-200"
              />
              <input
                type="date"
                aria-label="End date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="px-2 py-1 rounded bg-slate-950 border border-slate-800 text-slate-200"
              />
            </div>

            {/* Search + Re-query button */}
            <div className="flex items-center gap-1.5">
              <div className="relative flex-1">
                <span className="material-symbols-outlined absolute left-2.5 top-1/2 -translate-y-1/2 text-[15px] text-slate-400">
                  search
                </span>
                <input
                  type="text"
                  placeholder="Filter returned granules..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-8 pr-2 py-1.5 rounded-lg bg-slate-950/80 border border-slate-800 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-sky-500/60"
                />
              </div>
              <button
                onClick={() => {
                  setPage(1);
                  fetchGranules(customBbox, datasetFilter, startDate, endDate, 1);
                }}
                disabled={loading}
                className="px-2.5 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 font-semibold text-xs font-mono shrink-0"
              >
                Query CMR
              </button>
            </div>

            {/* Verified NASA Dataset Filter Pills */}
            <div className="flex flex-wrap items-center gap-1">
              {DATASET_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  onClick={() => handleDatasetChange(opt.value)}
                  className={`px-2 py-0.5 rounded text-[10px] font-mono transition-colors ${
                    datasetFilter === opt.value
                      ? "bg-sky-500 text-slate-950 font-semibold"
                      : "bg-slate-950/60 text-slate-400 hover:text-slate-200 border border-slate-800"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Granules List */}
          <div className="flex-1 overflow-y-auto p-3 space-y-2">
            {loading ? (
              <div className="p-6 text-center text-xs font-mono text-slate-400">
                Querying NASA Common Metadata Repository (cmr.earthdata.nasa.gov)...
              </div>
            ) : errorMsg ? (
              <div className="p-3.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200 space-y-1.5">
                <div className="font-mono font-semibold text-rose-300">NASA CMR Request Error</div>
                <p>{errorMsg}</p>
                <p className="text-[10.5px] font-mono text-rose-300/80">
                  No synthetic granules are substituted when upstream NASA services fail.
                </p>
              </div>
            ) : filteredGranules.length === 0 ? (
              <div className="p-5 text-center space-y-2 rounded-lg bg-slate-950/60 border border-slate-800">
                <div className="text-xs font-mono text-amber-300">0 Matching NASA Granules</div>
                <p className="text-[11px] text-slate-400">
                  {payload?.notice ||
                    "NASA CMR returned no granules for this bounding box, dataset, and date range (for example, ICESat-2 began science operations on 2018-10-14)."}
                </p>
              </div>
            ) : (
              filteredGranules.map((g) => {
                const isSelected = selectedGranule?.id === g.id;
                return (
                  <div
                    key={g.id}
                    onClick={() => {
                      setSelectedId(g.id);
                      resetViewport();
                    }}
                    className={`p-3 rounded-lg border cursor-pointer transition-all flex flex-col gap-1.5 ${
                      isSelected
                        ? "bg-slate-800/90 border-sky-500 shadow-md ring-1 ring-sky-500/30"
                        : "bg-slate-950/60 border-slate-800/90 hover:border-slate-700 hover:bg-slate-900/60"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-1.5 py-0.5 rounded text-[9.5px] font-mono font-semibold bg-sky-500/15 text-sky-300 border border-sky-500/30">
                        {g.dataset}
                      </span>
                      <span className="font-mono text-[10px] text-slate-400">
                        Acq {g.timeStart.slice(0, 10)}
                      </span>
                    </div>

                    <p className="font-mono text-[10.5px] text-slate-100 truncate" title={g.title}>
                      {g.title}
                    </p>

                    <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 pt-1 border-t border-slate-800/60">
                      <span className="truncate">{g.collectionId}</span>
                      <span>
                        {g.cloudCover !== null ? `Cloud ${g.cloudCover}%` : g.granuleSizeMb ? `${g.granuleSizeMb} MB` : g.shortName}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Pagination Footer */}
          {payload && payload.totalHits > 0 && (
            <div className="px-3 py-2 border-t border-slate-800 bg-slate-950/60 flex items-center justify-between text-[10.5px] font-mono text-slate-400">
              <span>
                Page {payload.page} / {payload.totalPages} ({payload.totalHits.toLocaleString()} hits)
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  disabled={page <= 1 || loading}
                  onClick={() => handlePageChange(page - 1)}
                  className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200"
                >
                  Prev
                </button>
                <button
                  disabled={page >= payload.totalPages || loading}
                  onClick={() => handlePageChange(page + 1)}
                  className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: AUTHENTIC NASA BROWSE INSPECTOR & SPECTRAL SPECIFICATION */}
        <div className="xl:col-span-8 flex flex-col h-full min-h-0 rounded-xl bg-slate-900/60 border border-slate-800 overflow-hidden relative shadow-xl backdrop-blur-md">
          {/* Top Inspector Bar */}
          <div className="p-3.5 border-b border-slate-800 bg-slate-950/60 flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono text-xs font-semibold text-slate-100 truncate">
                  {selectedGranule ? selectedGranule.title : "No Granule Selected"}
                </span>
                {selectedGranule && (
                  <span className="font-mono text-[10px] text-emerald-300 bg-emerald-500/15 px-2 py-0.5 rounded border border-emerald-500/30">
                    NASA_OBSERVED ({selectedGranule.retrievalStatus})
                  </span>
                )}
              </div>
              {selectedGranule && (
                <span className="font-mono text-[10.5px] text-slate-400 mt-0.5">
                  Collection: {selectedGranule.collectionId} • Platform: {selectedGranule.platform} •
                  Acquired: {selectedGranule.timeStart.slice(0, 19).replace("T", " ")} UTC • Retrieved:{" "}
                  {selectedGranule.retrievedAt.slice(0, 19).replace("T", " ")} UTC
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              {selectedGranule?.downloadUrl && (
                <>
                  <button
                    onClick={handleVerifyProtectedGranule}
                    disabled={probeBusy}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-amber-300 text-xs font-mono border border-amber-500/30"
                    title="Test server-side NASA_EARTHDATA_TOKEN binary file access for this granule"
                  >
                    <span className="material-symbols-outlined text-[15px]">verified_user</span>
                    <span>{probeBusy ? "Probing..." : "Verify Protected File"}</span>
                  </button>
                  <a
                    href={selectedGranule.downloadUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-mono border border-slate-700"
                    title={
                      selectedGranule.requiresAuthForDownload
                        ? "NASA Earthdata Login required for raw science file download"
                        : "Open NASA product link"
                    }
                  >
                    <span className="material-symbols-outlined text-[15px]">download</span>
                    <span>
                      {selectedGranule.requiresAuthForDownload ? "Raw File (Auth)" : "Download"}
                    </span>
                  </a>
                </>
              )}
              <Link
                href="/time-series"
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs font-mono"
              >
                <span className="material-symbols-outlined text-[15px]">stacked_line_chart</span>
                <span>Time Series</span>
              </Link>
            </div>
          </div>

          {probeMessage && (
            <div
              className={`px-3.5 py-2 border-b text-[11px] font-mono ${
                probeMessage.ok
                  ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                  : "bg-amber-500/10 border-amber-500/30 text-amber-200"
              }`}
            >
              {probeMessage.text}
            </div>
          )}

          {/* Canvas Sub-Header: Visual Contrast Preview Modes */}
          <div className="px-3.5 py-2 bg-slate-950/40 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-3 text-xs shrink-0">
            <div className="flex items-center gap-1 bg-slate-900 border border-slate-700/60 rounded-lg p-0.5 flex-wrap">
              <span className="text-[10px] font-mono text-slate-400 px-1.5 uppercase">
                Preview Filter:
              </span>
              {(["RGB", "FCC", "NDSI", "NDWI", "NIR/SWIR"] as BandMode[]).map((b) => (
                <button
                  key={b}
                  onClick={() => setActiveBandMode(b)}
                  className={`px-2.5 py-0.5 rounded text-[11px] font-mono transition-colors ${
                    activeBandMode === b
                      ? "bg-sky-500 text-slate-950 font-bold"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {b}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-4 text-xs font-mono text-slate-400">
              <div className="flex items-center gap-1.5">
                <span>Bright:</span>
                <input
                  type="range"
                  min="50"
                  max="150"
                  value={brightness}
                  onChange={(e) => setBrightness(parseInt(e.target.value, 10))}
                  className="w-16 h-1 bg-slate-800 rounded accent-sky-400"
                />
              </div>
              <div className="flex items-center gap-1.5">
                <span>Contrast:</span>
                <input
                  type="range"
                  min="50"
                  max="160"
                  value={contrast}
                  onChange={(e) => setContrast(parseInt(e.target.value, 10))}
                  className="w-16 h-1 bg-slate-800 rounded accent-sky-400"
                />
              </div>
              <button
                onClick={resetViewport}
                className="text-slate-400 hover:text-slate-200"
                title="Reset Image Adjustments"
              >
                <span className="material-symbols-outlined text-[15px]">refresh</span>
              </button>
            </div>
          </div>

          {/* Interactive Authentic NASA Browse Canvas */}
          <div
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
            className={`relative flex-1 w-full h-full overflow-hidden bg-[#05070d] flex items-center justify-center ${
              isPanning ? "cursor-grabbing" : "cursor-grab"
            }`}
          >
            {selectedGranule && browseAvailable && selectedGranule.browseUrl ? (
              <div
                className="relative w-full h-full origin-center transition-transform duration-75 ease-out flex items-center justify-center"
                style={{ transform: `translate(${imgPan.x}px, ${imgPan.y}px) scale(${imgZoom})` }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={selectedGranule.browseUrl}
                  alt={`NASA public browse imagery for ${selectedGranule.title}`}
                  onError={() => setImgFailedUrl(selectedGranule.browseUrl)}
                  className="max-w-full max-h-full object-contain transition-all duration-200"
                  style={{
                    filter: `brightness(${brightness}%) contrast(${contrast}%) ${
                      activeBandMode === "FCC"
                        ? "hue-rotate(165deg) saturate(190%)"
                        : activeBandMode === "NDSI"
                        ? "grayscale(60%) sepia(35%) hue-rotate(175deg) saturate(240%)"
                        : activeBandMode === "NDWI"
                        ? "grayscale(50%) hue-rotate(120deg) saturate(230%)"
                        : activeBandMode === "NIR/SWIR"
                        ? "grayscale(100%) contrast(155%)"
                        : ""
                    }`,
                  }}
                />
                {showGrid && (
                  <div className="absolute inset-0 pointer-events-none opacity-25 border border-slate-700 grid grid-cols-6 grid-rows-4">
                    {Array.from({ length: 24 }).map((_, i) => (
                      <div key={i} className="border border-slate-600/50" />
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="max-w-md p-6 rounded-xl bg-slate-900/80 border border-slate-800 text-center space-y-2.5">
                <span className="material-symbols-outlined text-sky-400 text-[28px]">
                  satellite_alt
                </span>
                <div className="text-sm font-semibold text-white">
                  {selectedGranule
                    ? "No Public Browse Preview Attached to This Granule"
                    : "Select a Verified NASA Granule"}
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  {selectedGranule
                    ? `${selectedGranule.shortName} (${selectedGranule.collectionId}) returned verified metadata from NASA CMR, but this product (such as ICESat-2 HDF5 laser altimetry tracks) does not expose a public JPEG browse image.`
                    : "Run a query on the left to inspect authentic NASA Earthdata granules for Siachen or reference glaciers."}
                </p>
              </div>
            )}

            {/* Spectral Band Specification & Honesty Card */}
            <div
              className={`absolute top-3.5 right-3.5 z-20 w-80 rounded-xl bg-slate-950/92 backdrop-blur-md border ${activeSpec.borderClass} p-3.5 shadow-2xl space-y-2`}
            >
              <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                <span className={`text-xs font-heading font-semibold ${activeSpec.accentClass}`}>
                  {activeSpec.title}
                </span>
                <span className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-[9px] font-mono text-slate-300">
                  {activeBandMode}
                </span>
              </div>
              <div className="p-2 rounded bg-slate-900 border border-slate-800 font-mono text-[10.5px] text-white">
                {activeSpec.formula}
              </div>
              <div className="text-[10px] font-mono text-slate-300 space-y-1">
                <div>Instrument: {activeInstrumentSpec.instrument}</div>
                <div>
                  Bands: Green={activeInstrumentSpec.greenBand} • NIR={activeInstrumentSpec.nirBand} •
                  SWIR1={activeInstrumentSpec.swir1Band}
                </div>
                <div>CRS: {activeInstrumentSpec.crs}</div>
                <div className="text-amber-300/90 pt-1 border-t border-slate-800">
                  Note: Browser preview applies visual CSS contrast to NASA&apos;s public JPEG. Quantitative
                  pixel-level NDSI/NDWI extraction requires downloading protected `.tif` bands with{" "}
                  <code>NASA_EARTHDATA_TOKEN</code>.
                </div>
              </div>
            </div>

            {/* Bottom Controls */}
            <div className="absolute bottom-3 left-3 z-20 flex items-center gap-2 bg-slate-950/85 backdrop-blur-md px-3 py-1.5 rounded-lg border border-slate-800 text-[10.5px] font-mono text-slate-300">
              <span>{selectedGranule?.browseUrl ? "Authentic NASA Public Browse JPEG" : "CMR Metadata Only"}</span>
              <span>•</span>
              <span>Zoom {(imgZoom * 100).toFixed(0)}%</span>
            </div>

            <div className="absolute bottom-3 right-3 z-20 flex items-center gap-1 bg-slate-950/85 backdrop-blur-md border border-slate-800 p-1 rounded-lg">
              <button
                onClick={() => setImgZoom((prev) => Math.min(prev * 1.25, 4))}
                className="p-1 text-slate-400 hover:text-white rounded hover:bg-slate-800"
                title="Zoom In"
              >
                <span className="material-symbols-outlined text-[15px]">add</span>
              </button>
              <button
                onClick={() => setImgZoom((prev) => Math.max(prev * 0.8, 0.5))}
                className="p-1 text-slate-400 hover:text-white rounded hover:bg-slate-800"
                title="Zoom Out"
              >
                <span className="material-symbols-outlined text-[15px]">remove</span>
              </button>
              <button
                onClick={() => setShowGrid(!showGrid)}
                className={`p-1 rounded ${showGrid ? "text-sky-400" : "text-slate-500 hover:text-slate-300"}`}
                title="Toggle Grid"
              >
                <span className="material-symbols-outlined text-[15px]">grid_4x4</span>
              </button>
              <button
                onClick={resetViewport}
                className="p-1 text-slate-400 hover:text-white rounded hover:bg-slate-800"
                title="Reset View"
              >
                <span className="material-symbols-outlined text-[15px]">fit_screen</span>
              </button>
            </div>
          </div>

          {/* Bottom Provenance Strip */}
          <div className="p-3 bg-slate-950/80 border-t border-slate-800 text-[11px] flex flex-wrap items-center justify-between gap-2 shrink-0 font-mono text-slate-400">
            <span>
              {selectedGranule
                ? `Granule ID: ${selectedGranule.id} • Cloud Cover: ${
                    selectedGranule.cloudCover !== null ? `${selectedGranule.cloudCover}%` : "N/A"
                  } • Size: ${selectedGranule.granuleSizeMb ? `${selectedGranule.granuleSizeMb} MB` : "N/A"}`
                : "Source: NASA Common Metadata Repository (cmr.earthdata.nasa.gov)"}
            </span>
            <span>
              Raw Science Auth: {payload?.authConfigured ? "NASA_EARTHDATA_TOKEN Configured" : "Metadata & Browse Public Only"}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
