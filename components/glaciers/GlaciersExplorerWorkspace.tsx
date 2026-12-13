"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import {
  GLACIER_CATALOG,
  RISK_TIER_DEFINITIONS,
  type GlacierCatalogItem,
  type RiskTier,
} from "@/lib/gmews-data";

export default function GlaciersExplorerWorkspace() {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedSector, setSelectedSector] = useState<string>("All");
  const [selectedRisk, setSelectedRisk] = useState<"All" | RiskTier>("All");
  const [sortBy, setSortBy] = useState<keyof GlacierCatalogItem>("areaKm2");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [viewMode, setViewMode] = useState<"grid" | "table">("grid");
  const [activeGlacier, setActiveGlacier] = useState<GlacierCatalogItem | null>(GLACIER_CATALOG[0]);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const filteredGlaciers = useMemo(() => {
    return GLACIER_CATALOG.filter((g) => {
      const q = searchQuery.toLowerCase();
      const matchesSearch =
        g.name.toLowerCase().includes(q) ||
        g.code.toLowerCase().includes(q) ||
        g.sector.toLowerCase().includes(q);
      const matchesSector = selectedSector === "All" || g.sector === selectedSector;
      const matchesRisk = selectedRisk === "All" || g.riskTier === selectedRisk;
      return matchesSearch && matchesSector && matchesRisk;
    }).sort((a, b) => {
      const valA = a[sortBy];
      const valB = b[sortBy];
      if (typeof valA === "number" && typeof valB === "number") {
        return sortOrder === "desc" ? valB - valA : valA - valB;
      }
      return sortOrder === "desc"
        ? String(valB).localeCompare(String(valA))
        : String(valA).localeCompare(String(valB));
    });
  }, [searchQuery, selectedSector, selectedRisk, sortBy, sortOrder]);

  const handleSort = (field: keyof GlacierCatalogItem) => {
    if (sortBy === field) {
      setSortOrder(sortOrder === "desc" ? "asc" : "desc");
    } else {
      setSortBy(field);
      setSortOrder("desc");
    }
  };

  const openGlacierDrawer = (glacier: GlacierCatalogItem) => {
    setActiveGlacier(glacier);
    setDrawerOpen(true);
  };

  const resetFilters = () => {
    setSearchQuery("");
    setSelectedSector("All");
    setSelectedRisk("All");
  };

  return (
    <div className="flex-1 flex flex-col h-[calc(100vh-52px)] overflow-hidden bg-[#080c14] text-slate-200 select-none">
      {/* Top Header & Search Bar */}
      <section className="shrink-0 p-4 border-b border-slate-800/80 bg-slate-950/60 backdrop-blur-md flex flex-col lg:flex-row items-start lg:items-center justify-between gap-3.5">
        <div className="flex flex-col">
          <div className="flex flex-wrap items-center gap-2">
            <span className="material-symbols-outlined text-[18px] text-sky-400">terrain</span>
            <h1 className="font-heading font-bold text-base text-white tracking-tight">
              Glaciers &amp; Subglacial Basins Catalog
            </h1>
            <span className="px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700/60 text-[10px] font-mono text-slate-300">
              {filteredGlaciers.length} of {GLACIER_CATALOG.length} Assets
            </span>
            <span className="px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-[10px] font-mono text-amber-300">
              Baseline Attributes: SYNTHETIC • NASA CMR BBox Live
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Eastern Karakoram primary focus (Siachen) + 4 Himalayan reference glaciers with live NASA CMR bounding boxes.
          </p>
        </div>

        <div className="flex items-center gap-3 w-full lg:w-auto">
          <div className="relative flex-1 lg:w-72">
            <span className="material-symbols-outlined absolute left-2.5 top-2 text-[16px] text-slate-400">
              search
            </span>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search glacier name, ID or sector..."
              className="w-full h-8 pl-8 pr-3 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-sky-500/70"
            />
          </div>

          <div className="flex items-center p-0.5 rounded-lg bg-slate-900 border border-slate-800">
            <button
              onClick={() => setViewMode("grid")}
              className={`p-1.5 rounded ${
                viewMode === "grid" ? "bg-slate-800 text-white" : "text-slate-400 hover:text-white"
              }`}
              title="Grid Card View"
            >
              <span className="material-symbols-outlined text-[16px]">grid_view</span>
            </button>
            <button
              onClick={() => setViewMode("table")}
              className={`p-1.5 rounded ${
                viewMode === "table" ? "bg-slate-800 text-white" : "text-slate-400 hover:text-white"
              }`}
              title="Dense Table View"
            >
              <span className="material-symbols-outlined text-[16px]">view_list</span>
            </button>
          </div>
        </div>
      </section>

      {/* Filter Ribbon Strip */}
      <section className="shrink-0 px-4 py-2.5 border-b border-slate-800/60 bg-[#090e18] flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-1.5 overflow-x-auto py-0.5">
          <span className="text-[11px] text-slate-500 uppercase font-mono mr-1">Sector:</span>
          {[
            "All",
            "Main Siachen Trunk",
            "Saltoro Flank",
            "Teram Shehr",
            "Nubra Basin",
            "Shyok Confluence",
            "Himalayan Reference",
          ].map((sector) => (
            <button
              key={sector}
              onClick={() => setSelectedSector(sector)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-all whitespace-nowrap ${
                selectedSector === sector
                  ? "bg-sky-500 text-white shadow-sm"
                  : "bg-slate-900/80 text-slate-400 hover:text-white hover:bg-slate-800"
              }`}
            >
              {sector}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <span className="text-[11px] text-slate-500 uppercase font-mono mr-1">Risk:</span>
          {(["All", "Critical", "Warning", "Watch", "Normal"] as const).map((risk) => (
            <button
              key={risk}
              onClick={() => setSelectedRisk(risk)}
              className={`px-2 py-0.5 rounded text-[11px] transition-all ${
                selectedRisk === risk
                  ? risk === "All"
                    ? "bg-slate-700 text-white font-medium"
                    : `${RISK_TIER_DEFINITIONS[risk].styles.badgeSolid} font-medium`
                  : "bg-slate-900/80 text-slate-400 hover:text-white hover:bg-slate-800"
              }`}
            >
              {risk}
            </button>
          ))}
        </div>
      </section>

      {/* Main Catalog Workspace with Detail Drawer */}
      <div className="flex-1 flex overflow-hidden relative">
        <div className="flex-1 overflow-y-auto p-4 lg:p-5">
          {filteredGlaciers.length === 0 ? (
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-10 text-center space-y-3">
              <p className="text-sm font-mono text-slate-300">
                No glacier assets match your current search or filter criteria.
              </p>
              <button
                onClick={resetFilters}
                className="px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs font-mono"
              >
                Reset All Filters
              </button>
            </div>
          ) : viewMode === "grid" ? (
            <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-4">
              {filteredGlaciers.map((g) => {
                const isSelected = activeGlacier?.id === g.id;
                return (
                  <div
                    key={g.id}
                    onClick={() => openGlacierDrawer(g)}
                    className={`p-4 rounded-xl bg-slate-900/60 border cursor-pointer transition-all shadow-sm flex flex-col gap-3 relative overflow-hidden backdrop-blur-md hover:bg-slate-800/50 ${
                      isSelected
                        ? "border-sky-500 ring-1 ring-sky-500/40"
                        : "border-slate-800 hover:border-slate-700"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-col">
                        <span className="font-heading font-semibold text-sm text-white leading-tight">
                          {g.name}
                        </span>
                        <span className="text-[10px] font-mono text-slate-400 mt-0.5">
                          {g.code} • {g.sector}
                        </span>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[9px] font-semibold font-mono whitespace-nowrap uppercase ${
                          RISK_TIER_DEFINITIONS[g.riskTier].styles.badge
                        }`}
                      >
                        {g.riskTier}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 p-2.5 rounded-lg bg-slate-950/60 border border-slate-800/80 text-[11px] font-mono">
                      <div className="flex flex-col">
                        <span className="text-[9px] text-slate-500 uppercase font-sans">Area</span>
                        <span className="text-white font-semibold">{g.areaKm2} km²</span>
                      </div>
                      <div className="flex flex-col">
                        <span className="text-[9px] text-slate-500 uppercase font-sans">Volume</span>
                        <span className="text-white font-semibold">{g.volumeKm3} km³</span>
                      </div>
                      <div className="flex flex-col">
                        <span className="text-[9px] text-slate-500 uppercase font-sans">Elevation</span>
                        <span className="text-sky-400 font-semibold">{g.elevationM} m</span>
                      </div>
                    </div>

                    <p className="text-xs text-slate-300 line-clamp-2 leading-relaxed">
                      {g.description}
                    </p>

                    <div className="flex items-center justify-between pt-2 border-t border-slate-800/70 text-[10px] text-slate-400 font-mono">
                      <span className="truncate">{g.datasets.join(" • ")}</span>
                      <span className="text-sky-400 flex items-center gap-0.5 font-sans font-medium shrink-0">
                        <span>Inspect Asset</span>
                        <span className="material-symbols-outlined text-[13px]">arrow_forward</span>
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-xl border border-slate-800 overflow-x-auto bg-slate-900/60 shadow-lg">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-950/80 border-b border-slate-800 text-[10px] uppercase font-mono text-slate-400">
                  <tr>
                    <th onClick={() => handleSort("name")} className="p-3 cursor-pointer hover:text-white">
                      Glacier Asset {sortBy === "name" && (sortOrder === "desc" ? "↓" : "↑")}
                    </th>
                    <th onClick={() => handleSort("sector")} className="p-3 cursor-pointer hover:text-white">
                      Sector
                    </th>
                    <th onClick={() => handleSort("areaKm2")} className="p-3 cursor-pointer hover:text-white font-mono">
                      Area {sortBy === "areaKm2" && (sortOrder === "desc" ? "↓" : "↑")}
                    </th>
                    <th onClick={() => handleSort("volumeKm3")} className="p-3 cursor-pointer hover:text-white font-mono">
                      Volume {sortBy === "volumeKm3" && (sortOrder === "desc" ? "↓" : "↑")}
                    </th>
                    <th onClick={() => handleSort("elevationM")} className="p-3 cursor-pointer hover:text-white font-mono">
                      Mean Elev {sortBy === "elevationM" && (sortOrder === "desc" ? "↓" : "↑")}
                    </th>
                    <th className="p-3">Provisional Tier</th>
                    <th className="p-3">Provenance</th>
                    <th className="p-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {filteredGlaciers.map((g) => (
                    <tr
                      key={g.id}
                      onClick={() => openGlacierDrawer(g)}
                      className={`hover:bg-slate-800/40 cursor-pointer transition-colors ${
                        activeGlacier?.id === g.id ? "bg-slate-800/60" : ""
                      }`}
                    >
                      <td className="p-3">
                        <div className="font-semibold text-white">{g.name}</div>
                        <div className="text-[10px] font-mono text-slate-400">{g.code}</div>
                      </td>
                      <td className="p-3 text-slate-300">{g.sector}</td>
                      <td className="p-3 font-mono text-slate-200">{g.areaKm2} km²</td>
                      <td className="p-3 font-mono text-slate-200">{g.volumeKm3} km³</td>
                      <td className="p-3 font-mono text-slate-300">{g.elevationM} m</td>
                      <td className="p-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[9px] font-semibold font-mono uppercase ${
                            RISK_TIER_DEFINITIONS[g.riskTier].styles.badge
                          }`}
                        >
                          {g.riskTier}
                        </span>
                      </td>
                      <td className="p-3 font-mono text-[10px] text-amber-300">{g.dataType}</td>
                      <td className="p-3 text-right">
                        <span className="text-sky-400 font-medium text-xs">Inspect</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Right Side: Analytical Detail Drawer */}
        {drawerOpen && activeGlacier && (
          <aside className="w-88 2xl:w-96 bg-slate-950/95 border-l border-slate-800 p-5 flex flex-col gap-4 overflow-y-auto z-30 shadow-2xl backdrop-blur-md">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex flex-col">
                <span className="font-mono text-[10px] text-sky-400 font-medium">
                  {activeGlacier.code} • {activeGlacier.dataType}
                </span>
                <span className="font-heading font-bold text-base text-white">
                  {activeGlacier.name}
                </span>
              </div>
              <button
                onClick={() => setDrawerOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            {/* NASA Bounding Box & Coverage Card (Replaces fake Sentinel-1 Coherence) */}
            <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 space-y-2">
              <div className="flex items-center justify-between text-[10px] font-mono">
                <span className="text-sky-300 uppercase font-semibold">NASA CMR Spatial Window</span>
                <span className="text-slate-400">{activeGlacier.elevationM} m ASL</span>
              </div>
              <div className="p-2 rounded bg-slate-950 border border-slate-800 text-[11px] font-mono text-emerald-300">
                BBOX: {activeGlacier.bbox}
              </div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {activeGlacier.datasets.map((ds) => (
                  <span
                    key={ds}
                    className="px-2 py-0.5 rounded bg-sky-500/10 border border-sky-500/25 text-[10px] font-mono text-sky-300"
                  >
                    {ds}
                  </span>
                ))}
              </div>
            </div>

            {/* Scientific Diagnostics Matrix */}
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between p-2.5 rounded-lg bg-slate-900 border border-slate-800">
                <span className="text-slate-400">Baseline Stability Index:</span>
                <div className="flex items-center gap-2">
                  <div className="w-20 bg-slate-800 h-1.5 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        activeGlacier.moraineStability > 75
                          ? "bg-emerald-400"
                          : activeGlacier.moraineStability > 50
                          ? "bg-amber-400"
                          : "bg-rose-500"
                      }`}
                      style={{ width: `${activeGlacier.moraineStability}%` }}
                    />
                  </div>
                  <span className="font-mono font-bold text-white">
                    {activeGlacier.moraineStability}%
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 font-mono">
                <div className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 flex flex-col">
                  <span className="text-[10px] text-slate-500 font-sans">Baseline Trend</span>
                  <span className="text-sm font-semibold text-white mt-0.5">{activeGlacier.trend}</span>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 flex flex-col">
                  <span className="text-[10px] text-slate-500 font-sans">Linear Length</span>
                  <span className="text-sm font-semibold text-sky-400 mt-0.5">
                    {activeGlacier.lengthKm} km
                  </span>
                </div>
              </div>

              <div className="p-3 rounded-lg bg-slate-900 border border-slate-800 flex flex-col gap-1.5">
                <span className="text-[10px] text-slate-400 uppercase font-sans font-medium">
                  Provenance &amp; Notes
                </span>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {activeGlacier.description}
                </p>
              </div>
            </div>

            {/* Cross-Platform Deep Links */}
            <div className="mt-auto flex flex-col gap-2 pt-3 border-t border-slate-800">
              <Link
                href={`/observations?bbox=${encodeURIComponent(activeGlacier.bbox)}&name=${encodeURIComponent(activeGlacier.name)}`}
                className="w-full py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold text-center shadow-sm transition-all flex items-center justify-center gap-1.5"
              >
                <span>Query Live NASA CMR Granules</span>
                <span className="material-symbols-outlined text-[15px]">satellite_alt</span>
              </Link>
              <Link
                href="/investigate"
                className="w-full py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 text-xs font-medium text-center border border-slate-800 transition-all"
              >
                Open Investigation Workspace
              </Link>
              <Link
                href="/glof-modeling"
                className="w-full py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 text-xs font-medium text-center border border-slate-800 transition-all"
              >
                Experimental GLOF Simulator
              </Link>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
