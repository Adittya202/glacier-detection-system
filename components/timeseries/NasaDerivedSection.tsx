"use client";

import React, { useEffect, useState } from "react";
import type { NasaDerivedSiachenDataset } from "@/lib/nasa-derived-types";

export function NasaDerivedSection() {
  const [dataset, setDataset] = useState<NasaDerivedSiachenDataset | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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
            Computed directly from downloaded NASA Earthdata Cloud protected `.tif` bands (`B03`, `B05`, `B06`, `Fmask`) on a 30 m UTM Zone 43N grid ({dataset.region.totalBboxAreaKm2.toLocaleString()} km² bbox) and direct `h5wasm` (`libhdf5`) parsing of ICESat-2 `ATL06 V007` `.h5` tracks.
          </p>
        </div>
        <div className="text-[10.5px] font-mono text-slate-400 shrink-0 text-right">
          <div>Generated: {dataset.generatedAt.slice(0, 19).replace("T", " ")} UTC</div>
          <div className="text-emerald-300">{dataset.region.crs}</div>
        </div>
      </div>

      {/* Part 1: Authentic Landsat HLSL30 GeoTIFF Derived Table */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-mono uppercase text-sky-300 font-semibold">
            1. Landsat 8/9 HLSL30 v2.0 Pixel-Level NDSI &amp; NDWI (Fmask Cloud/Shadow Masked)
          </h3>
          <span className="text-[10px] font-mono text-slate-400">
            Collection: C2021957657-LPCLOUD • NDSI &gt; 0.40 &amp; NIR &gt; 0.11 (Snow/Ice) • NDWI &gt; 0.30 &amp; SWIR1 &lt; 0.10 (Water)
          </span>
        </div>

        <div className="overflow-x-auto rounded-lg border border-slate-800">
          <table className="w-full text-left text-xs font-mono">
            <thead className="bg-slate-950 text-slate-400 text-[10px] uppercase border-b border-slate-800">
              <tr>
                <th className="p-2.5">Epoch</th>
                <th className="p-2.5">Clear-Sky</th>
                <th className="p-2.5">Cloud/Shadow</th>
                <th className="p-2.5">Snow/Ice Area (BBox)</th>
                <th className="p-2.5">Snow/Ice % of Clear</th>
                <th className="p-2.5">Open Water (NDWI)</th>
                <th className="p-2.5">Mean NDSI</th>
                <th className="p-2.5">Real Granules Processed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 text-slate-200">
              {dataset.landsatHlsl30Epochs.map((ep) => (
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
                  <td className="p-2.5 text-slate-400">{ep.cloudMaskedPct}%</td>
                  <td className="p-2.5 font-semibold text-sky-300">
                    {ep.snowIceAreaKm2.toFixed(1)} km²
                  </td>
                  <td className="p-2.5 text-cyan-300">
                    {ep.snowIceFractionOfClearPct !== null ? `${ep.snowIceFractionOfClearPct}%` : "N/A"}
                  </td>
                  <td className="p-2.5 text-amber-300">{ep.openWaterAreaKm2.toFixed(2)} km²</td>
                  <td className="p-2.5">{ep.meanClearNdsi !== null ? ep.meanClearNdsi.toFixed(3) : "N/A"}</td>
                  <td className="p-2.5 text-[10px] text-slate-400">
                    {ep.granulesUsed.length} tiles (
                    {ep.granulesUsed
                      .slice(0, 3)
                      .map((g) => `${g.mgrsTile} ${g.acquisitionDate}`)
                      .join(", ")}
                    {ep.granulesUsed.length > 3 ? ` +${ep.granulesUsed.length - 3}` : ""})
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="p-3 rounded-lg bg-slate-950/75 border border-slate-800 text-[11px] text-slate-400 space-y-1">
          <div className="font-mono text-[10px] text-amber-300 uppercase font-semibold">
            Scientific Interpretation Caveats (Full BBox Optical NDSI/NDWI)
          </div>
          <ul className="list-disc pl-4 space-y-0.5">
            {dataset.landsatHlsl30Epochs[0]?.scientificCaveats.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </div>
      </div>

      {/* Part 2: Authentic ICESat-2 ATL06 HDF5 Laser Altimetry & Repeat-Track Differences */}
      <div className="space-y-3 pt-2 border-t border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-mono uppercase text-emerald-300 font-semibold">
            2. ICESat-2 ATL06 V007 Direct HDF5 Elevation Transects (C3564876127-NSIDC_CPRD)
          </h3>
          <span className="text-[10px] font-mono text-slate-400">
            Filtered: atl06_quality_summary == 0 • WGS84 Ellipsoidal Height (h_li ± h_li_sigma)
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 font-mono text-xs">
          {dataset.icesat2Atl06Tracks.map((tr) => (
            <div key={tr.granuleId} className="p-3.5 rounded-xl bg-slate-950/80 border border-slate-800 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-white font-semibold">
                  RGT {tr.rgt} (Cycle {tr.cycle ?? "?"}) • {tr.acquisitionDate}
                </span>
                <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[9.5px]">
                  {tr.dataType}
                </span>
              </div>
              <div className="text-[10px] text-slate-400 truncate" title={tr.title}>
                {tr.title} ({tr.granuleSizeMb} MB HDF5)
              </div>
              <div className="grid grid-cols-3 gap-2 pt-1.5 border-t border-slate-800 text-[10.5px]">
                <div>
                  <span className="text-slate-500 block text-[9px]">MEDIAN h_li</span>
                  <span className="text-sky-300 font-bold">{tr.medianHeightWgs84M.toFixed(1)} m</span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[9px]">MEAN ± SIGMA</span>
                  <span className="text-white">
                    {tr.meanHeightWgs84M.toFixed(1)} ± {tr.meanUncertaintySigmaM.toFixed(2)} m
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[9px]">QA SEGMENTS</span>
                  <span className="text-emerald-300">
                    {tr.validQualitySegments.toLocaleString()} ({tr.qualityPassRatePct}%)
                  </span>
                </div>
              </div>
              <div className="text-[10px] text-slate-500">
                Range: {tr.minHeightM}m – {tr.maxHeightM}m • Beams: {tr.beamsWithData.join(", ")}
              </div>
            </div>
          ))}
        </div>

        {/* Spatially Collocated Same-RGT Repeat-Track Elevation Changes (or honest mid-latitude off-pointing note) */}
        {dataset.icesat2RepeatTrackChanges.length > 0 ? (
          <div className="space-y-2">
            <div className="text-[10.5px] font-mono text-sky-300 uppercase font-semibold">
              Spatially Collocated Same-RGT Repeat-Track Elevation Differences (≤150 m match radius)
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 font-mono text-xs">
              {dataset.icesat2RepeatTrackChanges.map((chg) => (
                <div
                  key={`${chg.rgt}-${chg.earlierDate}-${chg.laterDate}`}
                  className="p-3.5 rounded-xl bg-slate-950/90 border border-sky-500/30 space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-white font-semibold">
                      RGT {chg.rgt}: {chg.earlierDate} → {chg.laterDate}
                    </span>
                    <span className="text-sky-300 font-bold">
                      Δh = {chg.medianDeltaHeightM >= 0 ? "+" : ""}
                      {chg.medianDeltaHeightM.toFixed(2)} m
                    </span>
                  </div>
                  <div className="text-[10.5px] text-slate-300">
                    Rate:{" "}
                    <strong>
                      {chg.annualizedMedianRateMPerYr !== null
                        ? `${chg.annualizedMedianRateMPerYr >= 0 ? "+" : ""}${chg.annualizedMedianRateMPerYr.toFixed(2)} m/yr`
                        : "N/A"}
                    </strong>{" "}
                    • Propagated σ: ±{chg.meanPropagatedSigmaM.toFixed(3)} m • Matched pairs:{" "}
                    {chg.matchedSegmentPairs.toLocaleString()}
                  </div>
                  <p className="text-[10px] text-slate-400 font-sans">{chg.caveat}</p>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="p-3 rounded-lg bg-slate-950/75 border border-slate-800 text-[11px] text-slate-300">
            <strong className="text-sky-300 font-mono text-[10px] uppercase">
              Repeat-Track Collocation Note:{" "}
            </strong>
            0 segment pairs fell within ≤150 m between Cycle 23 (2024) and Cycle 33 (2026) due to
            ICESat-2 mid-latitude off-pointing across steep Karakoram terrain. Rather than fabricating
            an elevation thinning rate from non-collocated tracks, individual quality-filtered tracks
            are shown above; rigorous <code>dh/dt</code> requires differencing ATL06{" "}
            <code>h_li</code> against a co-registered reference DEM (e.g., NASADEM / Copernicus GLO-30).
          </div>
        )}
      </div>
    </section>
  );
}
