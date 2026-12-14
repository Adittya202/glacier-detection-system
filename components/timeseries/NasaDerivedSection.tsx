"use client";

import React, { useEffect, useState } from "react";
import type { NasaDerivedSiachenDataset } from "@/lib/nasa-derived-types";

export function NasaDerivedSection() {
  const [dataset, setDataset] = useState<NasaDerivedSiachenDataset | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showProvenance, setShowProvenance] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/nasa-derived")
      .then(async (res) => {
        const data = await res.json();
        if (cancelled) return;
        if (res.ok && data?.available && data?.dataset) {
          setDataset(data.dataset);
        } else {
          setError(data?.message || "Processed NASA GeoTIFF/HDF5 dataset not yet available.");
        }
      })
      .catch(() => {
        if (!cancelled) setError("Unable to load /api/nasa-derived.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return (
      <section className="rounded-xl bg-slate-900/70 border border-emerald-500/30 p-5 text-xs font-mono text-slate-400">
        Loading authentic processed NASA GeoTIFF (HLSL30) &amp; HDF5 (ICESat-2 ATL06) records...
      </section>
    );
  }

  if (error || !dataset) {
    return (
      <section className="rounded-xl bg-slate-900/70 border border-amber-500/30 p-5 space-y-1 text-xs font-mono">
        <div className="text-amber-300 font-semibold">Processed NASA GeoTIFF / HDF5 Dataset Unavailable</div>
        <div className="text-slate-400">{error}</div>
      </section>
    );
  }

  const totalTifFiles = dataset.landsatHlsl30Epochs.reduce(
    (sum, ep) => sum + ep.granulesUsed.reduce((s, g) => s + (g.files?.length ?? g.bandFilesProcessed.length), 0),
    0
  );

  return (
    <section className="rounded-xl bg-slate-900/75 border border-emerald-500/35 p-5 space-y-5 shadow-lg">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-800 pb-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="material-symbols-outlined text-emerald-400 text-[20px]">verified</span>
            <h2 className="font-heading font-bold text-base text-white">
              Authentic Processed NASA GeoTIFF (HLSL30) &amp; HDF5 (ICESat-2 ATL06) Measurements
            </h2>
            <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/35 text-[10px] font-mono font-semibold uppercase">
              DERIVED / NASA_OBSERVED (2024–2026)
            </span>
          </div>
          <p className="text-xs text-slate-400">
            Computed directly from downloaded NASA Earthdata Cloud protected `.tif` bands (`B03` Green, `B05` NIR, `B06` SWIR1, `Fmask`) on a 30 m EPSG:32643 UTM grid masked to exact WGS84 bbox pixel centers ({dataset.region.totalBboxAreaKm2.toLocaleString()} km²), plus direct `h5wasm` parsing of ICESat-2 `ATL06 V007` `.h5` tracks.
          </p>
        </div>
        <div className="text-[10.5px] font-mono text-slate-400 shrink-0 text-right space-y-0.5">
          <div>Generated: {dataset.generatedAt.slice(0, 19).replace("T", " ")} UTC</div>
          <div className="text-emerald-300">{dataset.region.crs}</div>
          {dataset.softwareVersions && (
            <div className="text-[9.5px] text-slate-500">
              Node {dataset.softwareVersions.node} • geotiff {dataset.softwareVersions.geotiff} • h5wasm {dataset.softwareVersions.h5wasm}
            </div>
          )}
        </div>
      </div>

      {/* Part 1: Authentic Landsat HLSL30 GeoTIFF Derived Table */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-mono uppercase text-sky-300 font-semibold">
            1. Landsat 8/9 HLSL30 v2.0 BBox Snow/Ice (NDSI) &amp; Open Water (McFeeters NDWI)
          </h3>
          <span className="text-[10px] font-mono text-slate-400">
            Fmask 0x0F (Cirrus+Cloud+Shadow) Masked • NDSI=(B03-B06)/(B03+B06) • McFeeters NDWI=(B03-B05)/(B03+B05)
          </span>
        </div>

        <div className="overflow-x-auto rounded-lg border border-slate-800">
          <table className="w-full text-left text-xs font-mono">
            <thead className="bg-slate-950 text-slate-400 text-[10px] uppercase border-b border-slate-800">
              <tr>
                <th className="p-2.5">Epoch</th>
                <th className="p-2.5">Clear-Sky</th>
                <th className="p-2.5">Cloud/Cirrus</th>
                <th className="p-2.5">BBox Snow/Ice (NOT Glacier Area)</th>
                <th className="p-2.5">Fmask Bit 4 Cross-Check</th>
                <th className="p-2.5">Open Water (McFeeters NDWI)</th>
                <th className="p-2.5">Mean NDSI</th>
                <th className="p-2.5">Granules Processed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 text-slate-200">
              {dataset.landsatHlsl30Epochs.map((ep) => {
                const snowArea = ep.bboxSnowIceAreaKm2 ?? ep.snowIceAreaKm2;
                const fmc = ep.fmaskComparison;
                return (
                  <tr key={ep.id} className="hover:bg-slate-800/30">
                    <td className="p-2.5 font-semibold text-white whitespace-nowrap">{ep.label}</td>
                    <td className="p-2.5">
                      <span className={ep.clearSkyCoveragePct < 15 ? "text-amber-300" : "text-emerald-300"}>
                        {ep.clearSkyCoveragePct}% ({ep.clearAreaKm2.toFixed(0)} km²)
                      </span>
                      {ep.clearSkyCoveragePct < 15 && (
                        <span className="block text-[9px] text-amber-400">Cloud-Limited</span>
                      )}
                    </td>
                    <td className="p-2.5 text-slate-400">
                      {ep.cloudMaskedPct}%
                      {ep.nodataPct !== undefined && ep.nodataPct > 0.5 && (
                        <span className="block text-[9px] text-slate-500">NoData {ep.nodataPct}%</span>
                      )}
                    </td>
                    <td className="p-2.5">
                      <span className="font-semibold text-sky-300">{snowArea.toFixed(1)} km²</span>
                      <span className="block text-[9.5px] text-cyan-300">
                        {ep.snowIceFractionOfClearPct !== null ? `${ep.snowIceFractionOfClearPct}% of clear` : "N/A"}
                      </span>
                    </td>
                    <td className="p-2.5 text-[10.5px]">
                      {fmc ? (
                        <div>
                          <span className="text-emerald-300 font-semibold">
                            {fmc.fmaskSnowAreaKm2.toFixed(1)} km²
                          </span>
                          <span className="block text-[9.5px] text-slate-400">
                            Agree {fmc.snowAgreementPct ?? "N/A"}% • IoU {fmc.snowIouPct ?? "N/A"}%
                          </span>
                        </div>
                      ) : (
                        <span className="text-slate-500">N/A</span>
                      )}
                    </td>
                    <td className="p-2.5">
                      <span className="text-amber-300">{ep.openWaterAreaKm2.toFixed(2)} km²</span>
                      {fmc && (
                        <span className="block text-[9.5px] text-slate-500">
                          Fmask Water: {fmc.fmaskWaterAreaKm2.toFixed(2)} km²
                        </span>
                      )}
                    </td>
                    <td className="p-2.5">{ep.meanClearNdsi !== null ? ep.meanClearNdsi.toFixed(3) : "N/A"}</td>
                    <td className="p-2.5 text-[10px] text-slate-400">
                      {ep.granulesUsed.length} passes (
                      {ep.granulesUsed
                        .slice(0, 2)
                        .map((g) => `${g.mgrsTile} ${g.acquisitionDate}`)
                        .join(", ")}
                      {ep.granulesUsed.length > 2 ? ` +${ep.granulesUsed.length - 2}` : ""})
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="p-3 rounded-lg bg-slate-950/75 border border-slate-800 text-[11px] text-slate-400 space-y-1">
          <div className="font-mono text-[10px] text-amber-300 uppercase font-semibold">
            Scientific Interpretation Caveats (BBox Snow/Ice Area ≠ Glacier Outline ≠ Mass Balance)
          </div>
          <ul className="list-disc pl-4 space-y-0.5">
            {dataset.landsatHlsl30Epochs[0]?.scientificCaveats.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </div>
      </div>

      {/* Part 2: Authentic ICESat-2 ATL06 HDF5 Laser Altimetry */}
      <div className="space-y-3 pt-2 border-t border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-mono uppercase text-emerald-300 font-semibold">
            2. ICESat-2 ATL06 V007 Direct HDF5 Elevation Transects (C3564876127-NSIDC_CPRD)
          </h3>
          <span className="text-[10px] font-mono text-slate-400">
            Filtered: atl06_quality_summary == 0 &amp; HDF5 _FillValue • Spatial SD separated from per-segment h_li_sigma &amp; sigma_geo_h
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 font-mono text-xs">
          {dataset.icesat2Atl06Tracks.map((tr) => {
            const segSigma = tr.meanHliSigmaM ?? tr.meanUncertaintySigmaM;
            return (
              <div key={tr.granuleId} className="p-3.5 rounded-xl bg-slate-950/80 border border-slate-800 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-white font-semibold">
                    RGT {tr.rgt} (Cycle {tr.cycle ?? "?"}) • {tr.acquisitionDate}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[9.5px]">
                    {tr.dataType}
                  </span>
                </div>
                <div className="text-[10px] text-slate-400 truncate" title={tr.title}>
                  {tr.title} ({tr.granuleSizeMb} MB HDF5
                  {tr.fileManifest?.sha256 ? ` • SHA256 ${tr.fileManifest.sha256.slice(0, 12)}…` : ""})
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1.5 border-t border-slate-800 text-[10.5px]">
                  <div>
                    <span className="text-slate-500 block text-[9px]">MEDIAN h_li</span>
                    <span className="text-sky-300 font-bold">{tr.medianHeightWgs84M.toFixed(1)} m</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[9px]">MEAN (SPATIAL SD)</span>
                    <span className="text-white">
                      {tr.meanHeightWgs84M.toFixed(0)} m{" "}
                      {tr.stdDevHeightM !== undefined && (
                        <span className="text-slate-400">(SD {tr.stdDevHeightM.toFixed(0)} m)</span>
                      )}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[9px]">SEG FIT (h_li_sigma)</span>
                    <span className="text-emerald-300">±{segSigma.toFixed(3)} m</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[9px]">GEOLOC (sigma_geo_h)</span>
                    <span className="text-amber-300">
                      {tr.meanSigmaGeoHM !== undefined && tr.meanSigmaGeoHM !== null
                        ? `±${tr.meanSigmaGeoHM.toFixed(2)} m`
                        : "N/A"}
                    </span>
                  </div>
                </div>
                <div className="text-[10px] text-slate-500 flex flex-wrap justify-between gap-1">
                  <span>
                    Range: {tr.minHeightM}–{tr.maxHeightM} m • QA: {tr.validQualitySegments.toLocaleString()} ({tr.qualityPassRatePct}%)
                  </span>
                  <span>Beams: {tr.beamsWithData.join(", ")}</span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Uncertainty Clarification & Thinning Rate Policy */}
        <div className="p-3 rounded-lg bg-slate-950/75 border border-slate-800 text-[11px] text-slate-300 space-y-1.5">
          <div>
            <strong className="text-emerald-300 font-mono text-[10px] uppercase">
              Uncertainty Definitions:{" "}
            </strong>
            <strong>Spatial SD (~600–900 m)</strong> reflects natural Karakoram topographic relief across valleys and ridges sampled by the track;{" "}
            <strong><code>h_li_sigma</code> (~0.25–0.45 m)</strong> is the mean per-segment formal photon-fitting RMS error on individual 40 m segments;{" "}
            <strong><code>sigma_geo_h</code></strong> is the vertical geolocation error from satellite pointing/orbit uncertainty projected onto local terrain slope. Track-level averages are NOT glacier-wide elevations.
          </div>
          <div>
            <strong className="text-sky-300 font-mono text-[10px] uppercase">
              Thinning Rate Status ({dataset.thinningRateStatus ?? "DISABLED_REQUIRES_CO_REGISTERED_REF_DEM"}):{" "}
            </strong>
            {dataset.thinningRateReason ??
              "0 segment pairs fell within <=150 m between Cycle 23 (2024) and Cycle 33 (2026) due to ICESat-2 mid-latitude off-pointing across steep Karakoram terrain. Thinning rates (dh/dt) remain disabled until co-registered against a reference DEM (NASADEM / Copernicus GLO-30)."}
          </div>
        </div>
      </div>

      {/* Part 3: Collapsible Source File Provenance & SHA-256 Checksums */}
      <div className="pt-2 border-t border-slate-800 space-y-2">
        <button
          type="button"
          onClick={() => setShowProvenance((prev) => !prev)}
          className="flex items-center justify-between w-full text-left px-3 py-2 rounded-lg bg-slate-950/80 border border-slate-800 hover:border-slate-700 text-xs font-mono text-slate-300 transition-colors cursor-pointer"
        >
          <span>
            Source File Provenance &amp; SHA-256 Checksums ({totalTifFiles} GeoTIFF bands + {dataset.icesat2Atl06Tracks.length} ATL06 HDF5 granules)
          </span>
          <span className="text-sky-400">{showProvenance ? "Hide ▲" : "Inspect ▼"}</span>
        </button>

        {showProvenance && (
          <div className="max-h-72 overflow-y-auto rounded-lg border border-slate-800 bg-slate-950 p-3 space-y-2 font-mono text-[10px] text-slate-400">
            {dataset.landsatHlsl30Epochs.map((ep) => (
              <div key={ep.id} className="space-y-1">
                <div className="text-sky-300 font-semibold">{ep.label} ({ep.granulesUsed.length} HLSL30 granules)</div>
                {ep.granulesUsed.map((g) => (
                  <div key={`${ep.id}-${g.granuleId}`} className="pl-2 border-l border-slate-800 space-y-0.5">
                    <div className="text-slate-200">
                      {g.granuleId} • {g.title} ({g.acquisitionDate}, cloud {g.cloudCoverPct}%, +{g.clearPixelsContributed.toLocaleString()} clear px)
                    </div>
                    {g.files?.map((f) => (
                      <div key={f.fileName} className="text-slate-500 pl-2">
                        {f.band}: {f.fileName} ({(f.sizeBytes / 1_048_576).toFixed(2)} MB, NoData={f.gdalNoData}, EPSG:{f.epsg}) • sha256:{f.sha256}
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            ))}
            <div className="space-y-1 pt-2 border-t border-slate-800">
              <div className="text-emerald-300 font-semibold">ICESat-2 ATL06 V007 HDF5 Granules</div>
              {dataset.icesat2Atl06Tracks.map((tr) => (
                <div key={tr.granuleId} className="pl-2 border-l border-slate-800">
                  <span className="text-slate-200">{tr.granuleId}</span> • {tr.fileManifest?.fileName ?? tr.title} ({tr.fileManifest ? `${(tr.fileManifest.sizeBytes / 1_048_576).toFixed(2)} MB` : `${tr.granuleSizeMb} MB`}) • sha256:{tr.fileManifest?.sha256 ?? "N/A"}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
