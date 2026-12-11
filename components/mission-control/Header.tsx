"use client";

import React, { useEffect, useState, useMemo, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSidebar } from "@/context/SidebarContext";
import {
  GLACIER_CATALOG,
  MONITORED_SITES,
  NASA_DATA_SOURCES,
} from "@/lib/gmews-data";

interface SearchResultItem {
  id: string;
  category: "Glacier" | "Alert" | "NASA Source" | "Docs & Workspace";
  title: string;
  subtitle: string;
  href: string;
  badge?: string;
}

const STATIC_WORKSPACE_INDEX: SearchResultItem[] = [
  { id: "ws-ts", category: "Docs & Workspace", title: "Historical Time-Series & 6-Month Comparison", subtitle: "2017–2024 Mass Balance, Jan vs Jul, Facies & NASA CMR", href: "/time-series" },
  { id: "ws-alerts", category: "Docs & Workspace", title: "Automated Risk Assessment & Expert Verification", subtitle: "Normal / Watch / Warning / Critical Threshold Engine", href: "/alerts" },
  { id: "ws-obs", category: "Docs & Workspace", title: "NASA Observations & NDSI/NDWI Inspector", subtitle: "Landsat 8/9, ICESat-2, MODIS Spectral Analysis", href: "/observations" },
  { id: "ws-inv", category: "Docs & Workspace", title: "Investigation Workspace (Before/After Swipe)", subtitle: "Draggable split-view & NDSI/NDWI overlays", href: "/investigate" },
  { id: "ws-glof", category: "Docs & Workspace", title: "GLOF Hydrodynamic Modeling", subtitle: "Froehlich (2008) & Manning-Strickler Flood Waves", href: "/glof-modeling" },
  { id: "ws-pipe", category: "Docs & Workspace", title: "Pipeline Jobs", subtitle: "6-month automated satellite ingestion status", href: "/pipeline" },
  { id: "ws-brief", category: "Docs & Workspace", title: "Executive Risk Briefings", subtitle: "Printable & Markdown decision-support reports", href: "/briefings" },
  { id: "ws-docs", category: "Docs & Workspace", title: "YC Pitch Deck & Technical Documentation", subtitle: "Team Poco • AI Congress Whitepaper (/docs)", href: "/docs" },
];

export default function Header() {
  const router = useRouter();
  const { isCollapsed, toggleSidebar } = useSidebar();
  const [utcTime, setUtcTime] = useState("UTC 11:42:08");
  const [searchQuery, setSearchQuery] = useState("");
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setUtcTime(`UTC ${now.toISOString().substring(11, 19)}`);
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  // Global Cmd+K / Ctrl+K shortcut & Escape close
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setIsSearchOpen(true);
        setTimeout(() => searchInputRef.current?.focus(), 0);
      } else if (e.key === "Escape") {
        setIsSearchOpen(false);
        searchInputRef.current?.blur();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const searchIndex: SearchResultItem[] = useMemo(() => {
    const glaciers: SearchResultItem[] = GLACIER_CATALOG.map((g) => ({
      id: `gl-${g.id}`,
      category: "Glacier",
      title: g.name,
      subtitle: `${g.code} • ${g.sector} • ${g.areaKm2} km²`,
      href: "/glaciers",
      badge: g.riskTier,
    }));

    const alerts: SearchResultItem[] = Object.values(MONITORED_SITES).map((s) => ({
      id: `al-${s.id}`,
      category: "Alert",
      title: s.name,
      subtitle: `${s.coords} • ${s.riskFactor}`,
      href: "/alerts",
      badge: s.riskTier,
    }));

    const sources: SearchResultItem[] = NASA_DATA_SOURCES.map((d) => ({
      id: `src-${d.id}`,
      category: "NASA Source",
      title: d.name,
      subtitle: `${d.agency} • ${d.primaryIndices.join(", ")}`,
      href: "/data-sources",
      badge: d.revisitCadence,
    }));

    return [...alerts, ...glaciers, ...sources, ...STATIC_WORKSPACE_INDEX];
  }, []);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return searchIndex.slice(0, 8);
    return searchIndex
      .filter(
        (item) =>
          item.title.toLowerCase().includes(q) ||
          item.subtitle.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q) ||
          (item.badge && item.badge.toLowerCase().includes(q))
      )
      .slice(0, 10);
  }, [searchIndex, searchQuery]);

  const handleSelectResult = (href: string) => {
    setIsSearchOpen(false);
    setSearchQuery("");
    router.push(href);
  };

  return (
    <header
      className={`fixed top-0 right-0 h-13 bg-slate-950/90 border-b border-slate-800/80 z-40 px-5 flex items-center justify-between gap-4 backdrop-blur-md transition-all duration-300 ease-in-out ${
        isCollapsed ? "left-16" : "left-64"
      }`}
    >
      {/* Brand & Sector */}
      <div className="flex items-center gap-4 shrink-0">
        <button
          onClick={toggleSidebar}
          className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/60 transition-colors md:hidden"
          title="Toggle Sidebar"
        >
          <span className="material-symbols-outlined text-[18px]">menu</span>
        </button>

        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg overflow-hidden flex items-center justify-center bg-sky-950/40 border border-sky-500/30">
            <Image
              src="/images/glacier-logo.png"
              alt="Glacier Monitor Logo"
              width={26}
              height={26}
              className="w-6 h-6 object-contain"
              priority
            />
          </div>
          <div className="flex flex-col">
            <div className="flex items-center gap-1.5">
              <span className="font-heading font-bold text-sm tracking-tight text-white">
                Glacier Monitor
              </span>
              <span className="text-[10px] font-mono uppercase px-1.5 py-0.2 rounded bg-sky-500/10 text-sky-400 border border-sky-500/20 font-medium">
                v2.8 EO
              </span>
            </div>
            <span className="text-[11px] text-slate-400 font-normal">
              Earth Observation &amp; Cryosphere Analytics
            </span>
          </div>
        </div>

        <div className="h-5 w-px bg-slate-800 hidden sm:block" />

        {/* Region Selector focused on Siachen */}
        <button className="hidden sm:flex items-center gap-2 px-2.5 py-1 rounded-lg bg-slate-900/60 border border-slate-800 hover:border-slate-700 text-xs text-slate-200 transition-all hover:bg-slate-800/40">
          <span className="material-symbols-outlined text-[15px] text-sky-400">landscape</span>
          <span className="font-medium text-[11px]">Siachen Basin</span>
          <span className="text-[10px] font-mono text-emerald-400 font-normal">35.42° N, 77.10° E</span>
          <span className="material-symbols-outlined text-[14px] text-slate-400">expand_more</span>
        </button>
      </div>

      {/* Global Search Bar (Cmd+K Interactive Palette) */}
      <div className="flex-1 max-w-md mx-4 hidden md:block relative">
        <div className="relative flex items-center">
          <span className="material-symbols-outlined absolute left-3 text-[16px] text-slate-400">
            search
          </span>
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onFocus={() => setIsSearchOpen(true)}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setIsSearchOpen(true);
            }}
            placeholder="Search glaciers, alerts, NASA datasets, or docs..."
            className="w-full h-8 pl-9 pr-12 rounded-lg bg-slate-900/80 border border-slate-800 focus:border-sky-500/70 focus:ring-1 focus:ring-sky-500/40 text-xs text-slate-200 placeholder:text-slate-500 transition-all font-sans"
          />
          <kbd className="absolute right-2.5 px-1.5 py-0.5 rounded bg-slate-800/80 border border-slate-700/60 text-[10px] font-mono text-slate-400">
            ⌘K
          </kbd>
        </div>

        {/* Live Search Results Dropdown */}
        {isSearchOpen && (
          <>
            <div
              className="fixed inset-0 z-40"
              onClick={() => setIsSearchOpen(false)}
            />
            <div className="absolute left-0 right-0 top-10 z-50 rounded-xl bg-slate-950/95 border border-slate-700/80 shadow-2xl backdrop-blur-xl overflow-hidden">
              <div className="px-3 py-2 border-b border-slate-800 flex items-center justify-between text-[10px] font-mono text-slate-400">
                <span>
                  {searchQuery.trim()
                    ? `${searchResults.length} matches for "${searchQuery}"`
                    : "Quick Jump — Glaciers, Alerts & Workspaces"}
                </span>
                <span>ESC to close</span>
              </div>
              <div className="max-h-80 overflow-y-auto divide-y divide-slate-800/60">
                {searchResults.length > 0 ? (
                  searchResults.map((item) => (
                    <button
                      key={item.id}
                      onClick={() => handleSelectResult(item.href)}
                      className="w-full px-3.5 py-2.5 text-left hover:bg-slate-800/70 transition-colors flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 rounded bg-slate-800 text-sky-300">
                            {item.category}
                          </span>
                          <span className="text-xs font-medium text-white truncate">
                            {item.title}
                          </span>
                        </div>
                        <p className="text-[10.5px] text-slate-400 truncate mt-0.5">
                          {item.subtitle}
                        </p>
                      </div>
                      {item.badge && (
                        <span className="text-[10px] font-mono text-slate-300 shrink-0 px-2 py-0.5 rounded bg-slate-900 border border-slate-700">
                          {item.badge}
                        </span>
                      )}
                    </button>
                  ))
                ) : (
                  <div className="p-4 text-center text-xs text-slate-500 font-mono">
                    No matching glaciers, alerts, or documentation sections.
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>

      {/* Right Controls & Status Indicators */}
      <div className="flex items-center gap-3 shrink-0">
        {/* Sync Status Pill */}
        <div className="hidden xl:flex items-center gap-2 px-2.5 py-1 rounded-lg bg-slate-900/80 border border-slate-800 text-xs">
          <span className="w-2 h-2 rounded-full bg-emerald-400" />
          <span className="text-slate-300 font-medium text-[11px]">NASA Harmony</span>
          <span className="text-slate-500">•</span>
          <span className="text-slate-400 text-[10px]">Synced 2m ago</span>
        </div>

        {/* Environmental Advisory Pill */}
        <Link
          href="/alerts"
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 text-xs font-medium transition-colors"
        >
          <span className="material-symbols-outlined text-[15px] text-rose-400">crisis_alert</span>
          <span className="text-[11px]">1 Critical Alert</span>
        </Link>

        {/* UTC Clock */}
        <div className="hidden 2xl:flex items-center px-2 py-1 rounded-lg bg-slate-900/80 border border-slate-800 text-[10px] font-mono text-slate-300">
          <span>{utcTime}</span>
        </div>

        <div className="h-5 w-px bg-slate-800 hidden sm:block" />

        {/* Operator Profile */}
        <div className="flex items-center gap-2 pl-1 cursor-pointer">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-tr from-sky-600 to-indigo-600 flex items-center justify-center text-white text-[11px] font-semibold shadow-sm">
            SC
          </div>
          <div className="hidden lg:flex flex-col text-left">
            <span className="text-xs font-medium text-slate-200 leading-tight">Dr. S. Chen</span>
            <span className="text-[10px] text-slate-400 leading-tight">Cryo Analyst</span>
          </div>
        </div>
      </div>
    </header>
  );
}
