"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import {
  SIACHEN_HISTORICAL_RECORDS,
  type NasaDatasetName,
} from "@/lib/gmews-data";

interface SatelliteObservation {
  id: string;
  sceneId: string;
  platform: NasaDatasetName;
  sensorType: "Multispectral" | "Laser Altimetry" | "Snow / Albedo";
  targetSector: string;
  karakoramCoords: string;
  bbox: string;
  acquisitionTime: string;
  relativeTime: string;
  resolutionM: number;
  cloudCoverPct: number;
  processingLevel: "Level-2A (HLSL30)" | "L2SP Surface Reflectance" | "ATL06 Land Ice Height" | "MOD10A1 Daily Snow";
  imageThumbnail: string;
  bandsAvailable: string[];
  fileSizeMb: number;
  orbitPass: string;
  sunElevationDeg?: number;
  glacierAreaKm2: number;
  glacierDelta6mKm2: number;
  lakeAreaKm2: number;
  lakeDelta6mKm2: number;
  lakeDelta6mPct: number;
  summary: string;
}

const LATEST_SIACHEN = SIACHEN_HISTORICAL_RECORDS[SIACHEN_HISTORICAL_RECORDS.length - 1];
const PREV_SIACHEN = SIACHEN_HISTORICAL_RECORDS[SIACHEN_HISTORICAL_RECORDS.length - 2];

const OBSERVATIONS_CATALOG: SatelliteObservation[] = [
  {
    id: "obs-l9-1",
    sceneId: "LC09_L2SP_148035_20260715_02_T1_SIACHEN",
    platform: "Landsat 9",
    sensorType: "Multispectral",
    targetSector: "Siachen Central Trunk & Teram Shehr",
    karakoramCoords: "35.420° N, 77.100° E (UTM 43N)",
    bbox: "76.75,35.15,77.45,35.75",
    acquisitionTime: "2026-07-15 05:36:12 UTC",
    relativeTime: "14m ago",
    resolutionM: 30.0,
    cloudCoverPct: 4.2,
    processingLevel: "L2SP Surface Reflectance",
    imageThumbnail: "/images/glof-valley-sat.jpg",
    bandsAvailable: ["B2-Blue", "B3-Green", "B4-Red", "B5-NIR", "B6-SWIR1", "NDSI", "NDWI"],
    fileSizeMb: 412,
    orbitPass: "Path 148, Row 035 (Karakoram)",
    sunElevationDeg: 58.4,
    glacierAreaKm2: LATEST_SIACHEN.glacierAreaKm2,
    glacierDelta6mKm2: Number((LATEST_SIACHEN.glacierAreaKm2 - PREV_SIACHEN.glacierAreaKm2).toFixed(2)),
    lakeAreaKm2: LATEST_SIACHEN.glacialLakeAreaKm2,
    lakeDelta6mKm2: Number((LATEST_SIACHEN.glacialLakeAreaKm2 - PREV_SIACHEN.glacialLakeAreaKm2).toFixed(2)),
    lakeDelta6mPct: LATEST_SIACHEN.lakeExpansion6mPct,
    summary:
      "Landsat 9 OLI-2 Level-2 surface reflectance subset over Siachen Basin isolating snow/ice extent (NDSI > 0.40) and proglacial melt lake expansion (NDWI > 0.30).",
  },
  {
    id: "obs-l8-2",
    sceneId: "LC08_L2SP_148035_20260118_02_T1_SIACHEN",
    platform: "Landsat 8",
    sensorType: "Multispectral",
    targetSector: "Siachen Winter Baseline (Jan 2026)",
    karakoramCoords: "35.420° N, 77.100° E (UTM 43N)",
    bbox: "76.75,35.15,77.45,35.75",
    acquisitionTime: "2026-01-18 05:38:04 UTC",
    relativeTime: "6m baseline",
    resolutionM: 30.0,
    cloudCoverPct: 6.8,
    processingLevel: "Level-2A (HLSL30)",
    imageThumbnail: "/images/glof-valley-sat.jpg",
    bandsAvailable: ["B2-Blue", "B3-Green", "B4-Red", "B5-NIR", "B6-SWIR1", "NDSI", "NDWI"],
    fileSizeMb: 388,
    orbitPass: "Path 148, Row 035 (Karakoram)",
    sunElevationDeg: 32.1,
    glacierAreaKm2: PREV_SIACHEN.glacierAreaKm2,
    glacierDelta6mKm2: -0.2,
    lakeAreaKm2: PREV_SIACHEN.glacialLakeAreaKm2,
    lakeDelta6mKm2: -0.13,
    lakeDelta6mPct: PREV_SIACHEN.lakeExpansion6mPct,
    summary:
      "Winter semi-annual Landsat 8 baseline scene paired with July 2026 Landsat 9 pass to quantify 6-month Siachen glacier retreat and lake shoreline growth.",
  },
  {
    id: "obs-icesat-3",
    sceneId: "ATL06_20260711221509_07210803_006_01",
    platform: "ICESat-2",
    sensorType: "Laser Altimetry",
    targetSector: "Indira Col → Siachen Trunk Transect",
    karakoramCoords: "35.480° N, 77.180° E (Track #0721)",
    bbox: "76.75,35.15,77.45,35.75",
    acquisitionTime: "2026-07-11 22:15:09 UTC",
    relativeTime: "1h ago",
    resolutionM: 0.7,
    cloudCoverPct: 0.0,
    processingLevel: "ATL06 Land Ice Height",
    imageThumbnail: "/images/glof-valley-sat.jpg",
    bandsAvailable: ["h_li Elevation", "Photon Count", "Slope Corr", "Thinning Rate"],
    fileSizeMb: 194,
    orbitPass: "Reference Ground Track #0721",
    glacierAreaKm2: LATEST_SIACHEN.glacierAreaKm2,
    glacierDelta6mKm2: -0.3,
    lakeAreaKm2: LATEST_SIACHEN.glacialLakeAreaKm2,
    lakeDelta6mKm2: 0.54,
    lakeDelta6mPct: 18.6,
    summary:
      "Six-beam ATLAS laser altimetry transect retrieved via NASA Harmony measuring -1.85 m/yr mean surface thinning across Siachen trunk and -2.8 m deficit at Teram Shehr.",
  },
  {
    id: "obs-modis-4",
    sceneId: "MOD10A1.A2026195.h24v05.061_KARAKORAM",
    platform: "MODIS",
    sensorType: "Snow / Albedo",
    targetSector: "Eastern Karakoram Regional Snowpack",
    karakoramCoords: "35.350° N, 77.150° E (Tile h24v05)",
    bbox: "76.50,34.90,77.80,35.95",
    acquisitionTime: "2026-07-14 06:00:00 UTC",
    relativeTime: "2h ago",
    resolutionM: 500.0,
    cloudCoverPct: 11.4,
    processingLevel: "MOD10A1 Daily Snow",
    imageThumbnail: "/images/glof-valley-sat.jpg",
    bandsAvailable: ["NDSI_Snow_Cover", "Snow_Albedo", "Quality_QA"],
    fileSizeMb: 64,
    orbitPass: "Terra Daily Tile h24v05",
    sunElevationDeg: 61.2,
    glacierAreaKm2: LATEST_SIACHEN.glacierAreaKm2,
    glacierDelta6mKm2: -0.3,
    lakeAreaKm2: LATEST_SIACHEN.glacialLakeAreaKm2,
    lakeDelta6mKm2: 0.54,
    lakeDelta6mPct: 18.6,
    summary:
      "Daily 500 m MODIS Terra snow-cover composite providing continuous regional NDSI context and snowline retreat tracking across Siachen and Upper Shyok.",
  },
  {
    id: "obs-l9-5",
    sceneId: "LC09_L2SP_148035_20250712_02_T1_SIACHEN",
    platform: "Landsat 9",
    sensorType: "Multispectral",
    targetSector: "Teram Shehr & Nubra Snout (Jul 2025)",
    karakoramCoords: "35.480° N, 77.180° E (UTM 43N)",
    bbox: "76.75,35.15,77.45,35.75",
    acquisitionTime: "2025-07-12 05:35:48 UTC",
    relativeTime: "1y archive",
    resolutionM: 30.0,
    cloudCoverPct: 5.1,
    processingLevel: "L2SP Surface Reflectance",
    imageThumbnail: "/images/glof-valley-sat.jpg",
    bandsAvailable: ["B2-Blue", "B3-Green", "B4-Red", "B5-NIR", "B6-SWIR1", "NDSI", "NDWI"],
    fileSizeMb: 405,
    orbitPass: "Path 148, Row 035 (Karakoram)",
    sunElevationDeg: 59.0,
    glacierAreaKm2: 712.5,
    glacierDelta6mKm2: -0.5,
    lakeAreaKm2: 3.04,
    lakeDelta6mKm2: 0.43,
    lakeDelta6mPct: 16.5,
    summary:
      "Archived July 2025 Landsat 9 pass capturing mid-summer ablation expansion and supraglacial lake coalescence along Teram Shehr confluence.",
  },
];

type BandMode = "RGB" | "FCC" | "NDSI" | "NDWI" | "NIR/SWIR";

interface SpectralIndexSpec {
  mode: BandMode;
  title: string;
  formula: string;
  threshold: string;
  accentClass: string;
  borderClass: string;
  maskSummary: string;
}

const SPECTRAL_SPECS: Record<BandMode, SpectralIndexSpec> = {
  RGB: {
    mode: "RGB",
    title: "True Color Composite (RGB)",
    formula: "Red (B4) · Green (B3) · Blue (B2)",
    threshold: "Natural visual reflectance (no binary mask)",
    accentClass: "text-slate-200",
    borderClass: "border-slate-700",
    maskSummary: "Visual inspection of Siachen trunk, medial moraines, and Nubra terminus.",
  },
  FCC: {
    mode: "FCC",
    title: "False Color Composite (FCC)",
    formula: "NIR (B5) · Red (B4) · Green (B3)",
    threshold: "Cyan/white snow-ice vs. dark blue meltwater contrast",
    accentClass: "text-cyan-300",
    borderClass: "border-cyan-500/40",
    maskSummary: "Enhances snow/ice boundaries, debris-covered tongues, and proglacial lakes.",
  },
  NDSI: {
    mode: "NDSI",
    title: "Normalized Difference Snow Index (NDSI)",
    formula: "(Green - SWIR) / (Green + SWIR)",
    threshold: "NDSI > 0.40 → Active Snow & Glacier Ice Mask",
    accentClass: "text-sky-300",
    borderClass: "border-sky-500/50",
    maskSummary: "Separates snow and clean glacier ice from rock, cloud, and bare moraine.",
  },
  NDWI: {
    mode: "NDWI",
    title: "Normalized Difference Water Index (NDWI)",
    formula: "(Green - NIR) / (Green + NIR)",
    threshold: "NDWI > 0.30 → Glacial Lake Water Boundary Mask",
    accentClass: "text-emerald-300",
    borderClass: "border-emerald-500/50",
    maskSummary: "Extracts supraglacial and moraine-dammed lake polygons to track GLOF expansion.",
  },
  "NIR/SWIR": {
    mode: "NIR/SWIR",
    title: "NIR / SWIR Band Ratio",
    formula: "NIR (Band 5) / SWIR1 (Band 6)",
    threshold: "Ratio > 2.0 → Clean Ice vs. Debris Mantle Separation",
    accentClass: "text-purple-300",
    borderClass: "border-purple-500/50",
    maskSummary: "Distinguishes clean glacier ice from shadowed valley slopes and debris cover.",
  },
};

export default function ObservationsWorkspace() {
  const [selectedObs, setSelectedObs] = useState<SatelliteObservation>(OBSERVATIONS_CATALOG[0]);
  const [platformFilter, setPlatformFilter] = useState<string>("ALL");
  const [sensorFilter, setSensorFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");

  // Visualizer adjustments
  const [activeBandMode, setActiveBandMode] = useState<BandMode>("NDSI");
  const [brightness, setBrightness] = useState<number>(100);
  const [contrast, setContrast] = useState<number>(110);
  const [invert, setInvert] = useState<boolean>(false);
  const [showGrid, setShowGrid] = useState<boolean>(true);

  // Zoom & Pan for image viewer
  const [imgZoom, setImgZoom] = useState<number>(1);
  const [imgPan, setImgPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState<boolean>(false);
  const [panStart, setPanStart] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  const filteredCatalog = useMemo(() => {
    return OBSERVATIONS_CATALOG.filter((obs) => {
      if (platformFilter !== "ALL" && obs.platform !== platformFilter) return false;
      if (sensorFilter !== "ALL" && obs.sensorType !== sensorFilter) return false;
      if (searchQuery.trim() !== "") {
        const q = searchQuery.toLowerCase();
        return (
          obs.sceneId.toLowerCase().includes(q) ||
          obs.targetSector.toLowerCase().includes(q) ||
          obs.platform.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [platformFilter, sensorFilter, searchQuery]);

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    setIsPanning(true);
    setPanStart({ x: e.clientX - imgPan.x, y: e.clientY - imgPan.y });
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isPanning) return;
    setImgPan({ x: e.clientX - panStart.x, y: e.clientY - panStart.y });
  };

  const handleMouseUp = () => setIsPanning(false);

  const resetViewport = () => {
    setImgZoom(1);
    setImgPan({ x: 0, y: 0 });
    setBrightness(100);
    setContrast(110);
    setInvert(false);
  };

  const activeSpec = SPECTRAL_SPECS[activeBandMode];
  const showReadoutCard =
    activeBandMode === "NDSI" ||
    activeBandMode === "NDWI" ||
    activeBandMode === "FCC" ||
    activeBandMode === "NIR/SWIR";

  return (
    <div className="flex-1 flex flex-col h-[calc(100vh-52px)] overflow-hidden p-3.5 bg-[#080c14] text-slate-200 select-none">
      {/* 2-COLUMN OBSERVATION WORKSPACE */}
      <div className="flex-1 grid grid-cols-1 xl:grid-cols-12 gap-3.5 h-full min-h-0 overflow-hidden">
        {/* LEFT COLUMN: FILTERABLE NASA SATELLITE SCENE CATALOG */}
        <div className="xl:col-span-4 flex flex-col h-full min-h-0 rounded-xl bg-slate-900/60 border border-slate-800 overflow-hidden shadow-xl backdrop-blur-md">
          {/* Header & Search */}
          <div className="p-3.5 border-b border-slate-800 bg-slate-950/40 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-sm font-semibold text-slate-100 font-sans">
                  NASA Earthdata Observations
                </h1>
                <p className="text-[11px] text-slate-400 font-mono">
                  Siachen Glacier • 35.42° N, 77.10° E
                </p>
              </div>
              <span className="px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-sky-500/10 text-sky-300 border border-sky-500/30">
                {filteredCatalog.length} SCENES
              </span>
            </div>

            {/* Real-time search */}
            <div className="relative">
              <span className="material-symbols-outlined absolute left-2.5 top-1/2 -translate-y-1/2 text-[16px] text-slate-400">
                search
              </span>
              <input
                type="text"
                placeholder="Search scene ID, NASA sensor, or sector..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-slate-950/80 border border-slate-800 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-sky-500/60 transition-colors font-sans"
              />
            </div>

            {/* Standardized NASA Dataset Filter Pills */}
            <div className="flex flex-wrap items-center gap-1">
              {["ALL", "Landsat 8", "Landsat 9", "ICESat-2", "MODIS"].map((plat) => (
                <button
                  key={plat}
                  onClick={() => setPlatformFilter(plat)}
                  className={`px-2 py-1 rounded text-[10.5px] font-medium transition-colors ${
                    platformFilter === plat
                      ? "bg-sky-500 text-white font-semibold shadow-sm"
                      : "bg-slate-950/60 text-slate-400 hover:text-slate-200 border border-slate-800/80"
                  }`}
                >
                  {plat}
                </button>
              ))}
            </div>

            {/* Sensor Type Filter */}
            <div className="flex flex-wrap items-center gap-1 text-[10px] font-mono text-slate-400">
              <span className="text-slate-500">TYPE:</span>
              {["ALL", "Multispectral", "Laser Altimetry", "Snow / Albedo"].map((sensor) => (
                <button
                  key={sensor}
                  onClick={() => setSensorFilter(sensor)}
                  className={`px-1.5 py-0.5 rounded transition-colors ${
                    sensorFilter === sensor
                      ? "text-sky-300 font-bold bg-sky-500/20 border border-sky-500/30"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {sensor}
                </button>
              ))}
            </div>
          </div>

          {/* Observations List */}
          <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
            {filteredCatalog.map((obs) => {
              const isSelected = selectedObs.id === obs.id;

              return (
                <div
                  key={obs.id}
                  onClick={() => setSelectedObs(obs)}
                  className={`p-3 rounded-lg border cursor-pointer transition-all flex flex-col gap-2 ${
                    isSelected
                      ? "bg-slate-800/90 border-sky-500 shadow-md ring-1 ring-sky-500/30"
                      : "bg-slate-950/60 border-slate-800/90 hover:border-slate-700 hover:bg-slate-900/60"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9.5px] font-mono font-semibold ${
                          obs.platform === "Landsat 9"
                            ? "bg-sky-500/20 text-sky-300 border border-sky-500/30"
                            : obs.platform === "Landsat 8"
                            ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/30"
                            : obs.platform === "ICESat-2"
                            ? "bg-amber-500/20 text-amber-300 border border-amber-500/30"
                            : "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                        }`}
                      >
                        {obs.platform}
                      </span>
                      <span className="font-sans text-xs font-semibold text-slate-100 truncate max-w-[160px]">
                        {obs.targetSector}
                      </span>
                    </div>

                    <span className="font-mono text-[10.5px] text-slate-400">
                      {obs.relativeTime}
                    </span>
                  </div>

                  <p className="font-mono text-[10px] text-slate-400 truncate">
                    {obs.sceneId}
                  </p>

                  <div className="flex items-center justify-between text-[10.5px] font-mono text-slate-400 pt-1 border-t border-slate-800/60">
                    <span className="text-slate-300">Res: {obs.resolutionM}m</span>
                    <span>Cloud: {obs.cloudCoverPct}%</span>
                    <span className="truncate max-w-[110px]">{obs.karakoramCoords.split(" (")[0]}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* RIGHT COLUMN: RADIOMETRIC & SPECTRAL INDEX INSPECTOR */}
        <div className="xl:col-span-8 flex flex-col h-full min-h-0 rounded-xl bg-slate-900/60 border border-slate-800 overflow-hidden relative shadow-xl backdrop-blur-md">
          {/* Top Inspector Bar */}
          <div className="p-3.5 border-b border-slate-800 bg-slate-950/60 flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div className="flex flex-col">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-sans text-sm font-semibold text-slate-100">
                  {selectedObs.targetSector}
                </span>
                <span className="font-mono text-[10.5px] text-sky-400 bg-sky-500/10 px-2 py-0.5 rounded border border-sky-500/30">
                  {selectedObs.platform} • {selectedObs.processingLevel}
                </span>
                <span className="font-mono text-[11px] text-emerald-400 hidden sm:inline">
                  {selectedObs.karakoramCoords}
                </span>
              </div>
              <span className="font-mono text-[10.5px] text-slate-400 mt-0.5">
                Acquired: {selectedObs.acquisitionTime} • GSD: {selectedObs.resolutionM}m • BBox: {selectedObs.bbox}
              </span>
            </div>

            {/* Quick Actions */}
            <div className="flex items-center gap-2">
              <Link
                href={`/investigate?scene=${encodeURIComponent(selectedObs.sceneId)}`}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-white font-sans text-xs font-semibold transition-colors shadow-sm"
              >
                <span className="material-symbols-outlined text-[15px]">explore</span>
                <span>Open in Investigation</span>
              </Link>
              <Link
                href="/time-series"
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-sans text-xs font-medium border border-slate-700 transition-colors"
              >
                <span className="material-symbols-outlined text-[15px]">stacked_line_chart</span>
                <span className="hidden md:inline">6-Mo Trends</span>
              </Link>
            </div>
          </div>

          {/* Canvas Sub-Header: Spectral Band Switcher & Radiometric Controls */}
          <div className="px-3.5 py-2 bg-slate-950/40 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-3 text-xs shrink-0">
            {/* Spectral Band Composites */}
            <div className="flex items-center gap-1 bg-slate-900 border border-slate-700/60 rounded-lg p-0.5 flex-wrap">
              <span className="text-[10px] font-mono text-slate-400 px-1.5 uppercase">
                Spectral:
              </span>
              {(["RGB", "FCC", "NDSI", "NDWI", "NIR/SWIR"] as BandMode[]).map((b) => (
                <button
                  key={b}
                  onClick={() => setActiveBandMode(b)}
                  className={`px-2.5 py-0.5 rounded text-[11px] font-mono transition-colors ${
                    activeBandMode === b
                      ? "bg-sky-500 text-white font-bold"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {b}
                </button>
              ))}
            </div>

            {/* Visual Adjustments */}
            <div className="flex items-center gap-4 text-xs font-mono text-slate-400">
              <div className="flex items-center gap-1.5">
                <span>Bright:</span>
                <input
                  type="range"
                  min="50"
                  max="150"
                  value={brightness}
                  onChange={(e) => setBrightness(parseInt(e.target.value))}
                  className="w-16 h-1 bg-slate-800 rounded accent-sky-400"
                />
              </div>

              <div className="flex items-center gap-1.5">
                <span>Contrast:</span>
                <input
                  type="range"
                  min="50"
                  max="150"
                  value={contrast}
                  onChange={(e) => setContrast(parseInt(e.target.value))}
                  className="w-16 h-1 bg-slate-800 rounded accent-sky-400"
                />
              </div>

              <button
                onClick={() => setInvert(!invert)}
                className={`px-1.5 py-0.5 rounded border text-[10.5px] transition-colors ${
                  invert
                    ? "bg-amber-500/20 text-amber-300 border-amber-500/40"
                    : "border-slate-700 text-slate-400 hover:text-slate-200"
                }`}
              >
                Invert
              </button>

              <button
                onClick={resetViewport}
                className="text-slate-400 hover:text-slate-200"
                title="Reset Image Adjustments"
              >
                <span className="material-symbols-outlined text-[15px]">refresh</span>
              </button>
            </div>
          </div>

          {/* Interactive Scene Viewer Canvas */}
          <div
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            className={`relative flex-1 w-full h-full overflow-hidden bg-[#05070d] ${
              isPanning ? "cursor-grabbing" : "cursor-grab"
            }`}
          >
            <div
              className="relative w-full h-full origin-center transition-transform duration-75 ease-out flex items-center justify-center"
              style={{
                transform: `translate(${imgPan.x}px, ${imgPan.y}px) scale(${imgZoom})`,
              }}
            >
              {/* Siachen Basin Satellite Backdrop */}
              <div
                className="w-full h-full bg-cover bg-center transition-all duration-200"
                style={{
                  backgroundImage: `url('${selectedObs.imageThumbnail}')`,
                  filter: `brightness(${brightness}%) contrast(${contrast}%) ${
                    invert ? "invert(1)" : ""
                  } ${
                    activeBandMode === "FCC"
                      ? "hue-rotate(165deg) saturate(195%) contrast(125%)"
                      : activeBandMode === "NDSI"
                      ? "grayscale(65%) sepia(35%) hue-rotate(175deg) saturate(260%) contrast(140%)"
                      : activeBandMode === "NDWI"
                      ? "grayscale(50%) hue-rotate(120deg) saturate(240%) contrast(145%)"
                      : activeBandMode === "NIR/SWIR"
                      ? "grayscale(100%) contrast(175%) brightness(105%)"
                      : ""
                  }`,
                }}
              />

              {/* Siachen Glacier Vector Boundary & Spectral Mask Overlay */}
              <svg
                viewBox="0 0 800 500"
                className="absolute inset-0 w-full h-full pointer-events-none"
                preserveAspectRatio="xMidYMid slice"
              >
                {/* Siachen 76km Glacier Outline (NDSI > 0.40 snow/ice polygon) */}
                <path
                  d="M190,65 C235,105 280,165 340,225 C405,288 455,340 495,435 L435,445 C390,360 335,305 270,245 C215,195 170,130 140,80 Z"
                  fill={
                    activeBandMode === "NDSI"
                      ? "rgba(56, 189, 248, 0.28)"
                      : activeBandMode === "FCC"
                      ? "rgba(34, 211, 238, 0.18)"
                      : "rgba(148, 163, 184, 0.08)"
                  }
                  stroke={activeBandMode === "NDSI" ? "#38bdf8" : "#94a3b8"}
                  strokeWidth={activeBandMode === "NDSI" ? 2.5 : 1.5}
                  strokeDasharray={activeBandMode === "NDSI" ? undefined : "5 4"}
                />

                {/* Teram Shehr Proglacial Lake Mask (NDWI > 0.30 polygon) */}
                <path
                  d="M465,205 C505,195 545,212 552,240 C558,268 522,285 485,274 C455,265 445,222 465,205 Z"
                  fill={
                    activeBandMode === "NDWI"
                      ? "rgba(16, 185, 129, 0.45)"
                      : "rgba(14, 165, 233, 0.22)"
                  }
                  stroke={activeBandMode === "NDWI" ? "#34d399" : "#38bdf8"}
                  strokeWidth={activeBandMode === "NDWI" ? 2.5 : 1.5}
                />

                {/* Karakoram Coordinate Labels */}
                <text x="150" y="55" className="fill-sky-300 font-mono text-[11px]">
                  Indira Col (35.65° N, 76.82° E)
                </text>
                <text x="458" y="192" className="fill-emerald-300 font-mono text-[11px]">
                  Teram Shehr Basin (NDWI &gt; 0.30)
                </text>
                <text x="415" y="468" className="fill-slate-300 font-mono text-[11px]">
                  Nubra Snout (35.18° N, 77.22° E)
                </text>
              </svg>

              {/* Cartographic Coordinate Overlay Grid */}
              {showGrid && (
                <div className="absolute inset-0 pointer-events-none opacity-20 border border-slate-700 grid grid-cols-6 grid-rows-4">
                  {Array.from({ length: 24 }).map((_, i) => (
                    <div key={i} className="border border-slate-600/40" />
                  ))}
                </div>
              )}
            </div>

            {/* LIVE SPECTRAL INDEX READOUT CARD (NDSI / NDWI / FCC / NIR/SWIR) */}
            {showReadoutCard && (
              <div
                className={`absolute top-3.5 right-3.5 z-20 w-80 rounded-xl bg-slate-950/92 backdrop-blur-md border ${activeSpec.borderClass} p-3.5 shadow-2xl space-y-2.5`}
              >
                <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                  <span className={`text-xs font-heading font-semibold ${activeSpec.accentClass}`}>
                    {activeSpec.title}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-[9px] font-mono text-slate-300 uppercase">
                    {activeBandMode}
                  </span>
                </div>

                {/* Formula */}
                <div className="p-2 rounded-lg bg-slate-900/90 border border-slate-800 font-mono text-[11px] text-white">
                  <span className="text-[9px] text-slate-400 uppercase block mb-0.5">Formula</span>
                  {activeSpec.formula}
                </div>

                {/* Threshold */}
                <div className="text-[11px] font-mono text-slate-300">
                  <span className="text-[9px] text-slate-500 uppercase block">Active Threshold</span>
                  <span className={activeSpec.accentClass}>{activeSpec.threshold}</span>
                </div>

                {/* Calculated Area & 6-Month Delta */}
                <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-800 font-mono">
                  <div className="p-2 rounded-lg bg-slate-900/80 border border-slate-800">
                    <span className="text-[9px] text-slate-400 uppercase block">
                      {activeBandMode === "NDWI" ? "Glacial Lake Area" : "Glacier Area"}
                    </span>
                    <span className="text-sm font-bold text-white">
                      {activeBandMode === "NDWI"
                        ? `${selectedObs.lakeAreaKm2.toFixed(2)} km²`
                        : `${selectedObs.glacierAreaKm2.toFixed(1)} km²`}
                    </span>
                  </div>
                  <div className="p-2 rounded-lg bg-slate-900/80 border border-slate-800">
                    <span className="text-[9px] text-slate-400 uppercase block">6-Month ΔArea</span>
                    <span
                      className={`text-sm font-bold ${
                        activeBandMode === "NDWI" ? "text-rose-400" : "text-amber-400"
                      }`}
                    >
                      {activeBandMode === "NDWI"
                        ? `+${selectedObs.lakeDelta6mKm2.toFixed(2)} km² (+${selectedObs.lakeDelta6mPct.toFixed(1)}%)`
                        : `${selectedObs.glacierDelta6mKm2.toFixed(2)} km²`}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Bottom-Left Radiometric & Resolution Badge */}
            <div className="absolute bottom-3 left-3 z-20 flex items-center gap-2 bg-slate-950/85 backdrop-blur-md px-3 py-1.5 rounded-lg border border-slate-800 text-[11px] font-mono text-slate-300 shadow-md">
              <span className="text-sky-400 font-semibold">{selectedObs.platform}</span>
              <span>•</span>
              <span>{activeBandMode} Composite</span>
              <span>•</span>
              <span>Zoom: {(imgZoom * 100).toFixed(0)}%</span>
            </div>

            {/* Bottom-Right Zoom & Grid Controls */}
            <div className="absolute bottom-3 right-3 z-20 flex items-center gap-1 bg-slate-950/85 backdrop-blur-md border border-slate-800 p-1 rounded-lg shadow-md">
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
                className={`p-1 rounded ${
                  showGrid ? "text-sky-400" : "text-slate-500 hover:text-slate-300"
                }`}
                title="Toggle Coordinate Grid"
              >
                <span className="material-symbols-outlined text-[15px]">grid_4x4</span>
              </button>
              <button
                onClick={resetViewport}
                className="p-1 text-slate-400 hover:text-white rounded hover:bg-slate-800"
                title="Fit to Screen"
              >
                <span className="material-symbols-outlined text-[15px]">fit_screen</span>
              </button>
            </div>
          </div>

          {/* Bottom Telemetry Footer Strip */}
          <div className="p-3 bg-slate-950/80 border-t border-slate-800 text-[11px] flex flex-col md:flex-row items-start md:items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 text-slate-300">
              <span className="material-symbols-outlined text-sky-400 text-[16px]">info</span>
              <span className="font-sans leading-relaxed">{selectedObs.summary}</span>
            </div>

            <div className="flex items-center gap-3 font-mono text-[10px] text-slate-400 shrink-0">
              <span>Bands: {selectedObs.bandsAvailable.length}</span>
              <span>•</span>
              <span>Sun El: {selectedObs.sunElevationDeg ? `${selectedObs.sunElevationDeg}°` : "N/A"}</span>
              <span>•</span>
              <span>{selectedObs.fileSizeMb} MB</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
