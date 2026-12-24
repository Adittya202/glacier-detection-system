"use client";

import React, { useEffect, useState, useMemo, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSidebar } from "@/context/SidebarContext";
import {
  GLACIER_CATALOG,
  GLACIER_REGIONS,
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

interface SystemStatusSummary {
  status: "OPERATIONAL" | "DEGRADED" | "OFFLINE";
  retrievalStatus: "LIVE" | "CACHED" | "UNAVAILABLE";
  latestAcquisitionDate: string | null;
  checkedAt: string | null;
  totalVerifiedGranules: number;
  authConfigured: boolean;
}

const STATIC_WORKSPACE_INDEX: SearchResultItem[] = [
  { id: "ws-ai", category: "Docs & Workspace", title: "AI Intelligence Hub (Mastra + MCP)", subtitle: "Telemetry Auditor & Cryosphere Risk Analyst multi-agent briefing workflow", href: "/ai-intelligence", badge: "AI" },
  { id: "ws-ts", category: "Docs & Workspace", title: "Historical Time-Series & NASA Derived Data", subtitle: "2024–2026 NASA GeoTIFF/HDF5, 2017–2024 Synthetic Baseline & Live CMR", href: "/time-series" },
  { id: "ws-alerts", category: "Docs & Workspace", title: "Automated Risk Assessment & Expert Verification", subtitle: "Normal / Watch / Warning / Critical Provisional Engine", href: "/alerts" },
  { id: "ws-obs", category: "Docs & Workspace", title: "NASA Observations & Spectral Inspector", subtitle: "Live CMR Granules (HLSL30, ATL06, MODIS) & Public Browse", href: "/observations" },
  { id: "ws-inv", category: "Docs & Workspace", title: "Investigation Workspace (Before/After Swipe)", subtitle: "Draggable split-view, GeoJSON export & spectral overlays", href: "/investigate" },
  { id: "ws-glof", category: "Docs & Workspace", title: "GLOF Experimental Scenario Simulator", subtitle: "Froehlich (2008) & Manning-Strickler Dynamic Flood Waves", href: "/glof-modeling" },
  { id: "ws-pipe", category: "Docs & Workspace", title: "Pipeline & Ingestion Status", subtitle: "Live NASA CMR discovery vs. raw raster processing boundaries", href: "/pipeline" },
  { id: "ws-brief", category: "Docs & Workspace", title: "Executive Risk Briefings", subtitle: "Printable & Markdown decision-support reports", href: "/briefings" },
  { id: "ws-docs", category: "Docs & Workspace", title: "YC Pitch Deck & Technical Documentation", subtitle: "Team Poco • AI Congress Whitepaper (/docs)", href: "/docs" },
];

export default function Header() {
  const router = useRouter();
  const { isCollapsed, toggleSidebar } = useSidebar();
  const [utcTime, setUtcTime] = useState("UTC --:--:--");
  const [searchQuery, setSearchQuery] = useState("");
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isRegionOpen, setIsRegionOpen] = useState(false);
  const [selectedRegionId, setSelectedRegionId] = useState("siachen");
  const [systemStatus, setSystemStatus] = useState<SystemStatusSummary | null>(null);
  const [sessionAdminId, setSessionAdminId] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    const checkSession = () => {
      fetch("/api/auth/session")
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!cancelled) {
            setSessionAdminId(data?.authenticated && data?.adminId ? data.adminId : null);
          }
        })
        .catch(() => {});
    };
    checkSession();
    window.addEventListener("gmews-auth-changed", checkSession);
    return () => {
      cancelled = true;
      window.removeEventListener("gmews-auth-changed", checkSession);
    };
  }, []);

  const handleLogout = async () => {
    setSigningOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      setSessionAdminId(null);
    } finally {
      router.push("/");
      router.refresh();
      setSigningOut(false);
    }
  };

  const selectedRegion = useMemo(
    () => GLACIER_REGIONS.find((r) => r.id === selectedRegionId) ?? GLACIER_REGIONS[0],
    [selectedRegionId]
  );

  const criticalCount = useMemo(
    () => Object.values(MONITORED_SITES).filter((s) => s.riskTier === "Critical").length,
    []
  );

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setUtcTime(`UTC ${now.toISOString().substring(11, 19)}`);
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const probe = () => {
      fetch("/api/system-status")
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!cancelled && data) {
            setSystemStatus({
              status: data.status ?? "OFFLINE",
              retrievalStatus: data.retrievalStatus ?? "UNAVAILABLE",
              latestAcquisitionDate: data.latestAcquisitionDate ?? null,
              checkedAt: data.checkedAt ?? null,
              totalVerifiedGranules: data.totalVerifiedGranules ?? 0,
              authConfigured: Boolean(data.authConfigured),
            });
          }
        })
        .catch(() => {
          if (!cancelled) {
            setSystemStatus({
              status: "OFFLINE",
              retrievalStatus: "UNAVAILABLE",
              latestAcquisitionDate: null,
              checkedAt: null,
              totalVerifiedGranules: 0,
              authConfigured: false,
            });
          }
        });
    };
    probe();
    const timer = setInterval(probe, 5 * 60 * 1000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  // Global Cmd+K / Ctrl+K shortcut & Escape close
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setIsSearchOpen(true);
        setIsRegionOpen(false);
        setTimeout(() => searchInputRef.current?.focus(), 0);
      } else if (e.key === "Escape") {
        setIsSearchOpen(false);
        setIsRegionOpen(false);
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
      subtitle: `${d.agency} • ${d.verifiedCollectionIds.join(", ")}`,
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

  const handleSelectRegion = (regionId: string) => {
    setSelectedRegionId(regionId);
    setIsRegionOpen(false);
    router.push(`/observations?region=${regionId}`);
  };

  const cmrDotClass =
    systemStatus?.status === "OPERATIONAL"
      ? "bg-emerald-400"
      : systemStatus?.status === "DEGRADED"
      ? "bg-amber-400"
      : systemStatus === null
      ? "bg-slate-500 animate-pulse"
      : "bg-rose-400";

  const cmrLabel =
    systemStatus === null
      ? "Checking NASA CMR..."
      : systemStatus.status === "OPERATIONAL"
      ? `NASA CMR ${systemStatus.retrievalStatus}`
      : systemStatus.status === "DEGRADED"
      ? "NASA CMR Degraded"
      : "NASA CMR Offline";

  const cmrSubLabel =
    systemStatus?.latestAcquisitionDate
      ? `Acq ${systemStatus.latestAcquisitionDate}${
          systemStatus.checkedAt ? ` • Ret ${systemStatus.checkedAt.slice(11, 16)} UTC` : ""
        }`
      : systemStatus === null
      ? "Siachen Probe"
      : "No Live Feed";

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

        <Link href="/" className="flex items-center gap-2.5">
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
        </Link>

        <div className="h-5 w-px bg-slate-800 hidden sm:block" />

        {/* Interactive Region Selector */}
        <div className="relative hidden sm:block">
          <button
            onClick={() => setIsRegionOpen((prev) => !prev)}
            aria-expanded={isRegionOpen}
            className="flex items-center gap-2 px-2.5 py-1 rounded-lg bg-slate-900/60 border border-slate-800 hover:border-slate-700 text-xs text-slate-200 transition-all hover:bg-slate-800/40"
          >
            <span className="material-symbols-outlined text-[15px] text-sky-400">landscape</span>
            <span className="font-medium text-[11px]">{selectedRegion.name.split(" &")[0]}</span>
            <span className="text-[10px] font-mono text-emerald-400 font-normal">
              {selectedRegion.coords}
            </span>
            <span className="material-symbols-outlined text-[14px] text-slate-400">expand_more</span>
          </button>

          {isRegionOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setIsRegionOpen(false)} />
              <div className="absolute left-0 top-10 w-80 z-50 rounded-xl bg-slate-950/95 border border-slate-700/80 shadow-2xl backdrop-blur-xl overflow-hidden">
                <div className="px-3 py-2 border-b border-slate-800 flex items-center justify-between text-[10px] font-mono text-slate-400">
                  <span>SELECT MONITORED REGION</span>
                  <span>NASA CMR BBOX</span>
                </div>
                <div className="divide-y divide-slate-800/60">
                  {GLACIER_REGIONS.map((region) => (
                    <button
                      key={region.id}
                      onClick={() => handleSelectRegion(region.id)}
                      className={`w-full px-3.5 py-2.5 text-left hover:bg-slate-800/70 transition-colors flex items-center justify-between gap-2 ${
                        region.id === selectedRegion.id ? "bg-sky-500/10" : ""
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-medium text-white truncate">
                            {region.name}
                          </span>
                          {region.isPrimaryFocus && (
                            <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30">
                              PRIMARY
                            </span>
                          )}
                        </div>
                        <p className="text-[10px] font-mono text-slate-400 mt-0.5">
                          {region.coords} • {region.region}
                        </p>
                      </div>
                      <span className="text-[10px] font-mono text-slate-300 shrink-0 px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700">
                        {region.riskTier}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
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
        {/* Live NASA CMR Sync Status Pill */}
        <Link
          href="/pipeline"
          title="Inspect live NASA CMR health and data provenance"
          className="hidden xl:flex items-center gap-2 px-2.5 py-1 rounded-lg bg-slate-900/80 border border-slate-800 hover:border-slate-700 text-xs transition-colors"
        >
          <span className={`w-2 h-2 rounded-full ${cmrDotClass}`} />
          <span className="text-slate-300 font-medium text-[11px]">{cmrLabel}</span>
          <span className="text-slate-500">•</span>
          <span className="text-slate-400 text-[10px] font-mono">{cmrSubLabel}</span>
        </Link>

        {/* Environmental Advisory Pill */}
        <Link
          href="/alerts"
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 text-xs font-medium transition-colors"
        >
          <span className="material-symbols-outlined text-[15px] text-rose-400">crisis_alert</span>
          <span className="text-[11px]">{criticalCount} Critical (Provisional)</span>
        </Link>

        {/* UTC Clock */}
        <div className="hidden 2xl:flex items-center px-2 py-1 rounded-lg bg-slate-900/80 border border-slate-800 text-[10px] font-mono text-slate-300">
          <span>{utcTime}</span>
        </div>

        <div className="h-5 w-px bg-slate-800 hidden sm:block" />

        {/* Team Poco Identity & Session Control */}
        <Link
          href="/docs#team"
          className="flex items-center gap-2 pl-1 hover:opacity-90 transition-opacity"
          title="Team Poco • AI Congress Documentation"
        >
          <div className="w-7 h-7 rounded-lg bg-gradient-to-tr from-sky-600 to-indigo-600 flex items-center justify-center text-white text-[11px] font-semibold shadow-sm">
            TP
          </div>
          <div className="hidden lg:flex flex-col text-left">
            <span className="text-xs font-medium text-slate-200 leading-tight">Team Poco</span>
            <span className="text-[10px] text-slate-400 leading-tight">AI Congress</span>
          </div>
        </Link>

        {sessionAdminId && (
          <button
            type="button"
            onClick={handleLogout}
            disabled={signingOut}
            title={`Signed in as ${sessionAdminId} — Sign Out`}
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900/80 hover:bg-slate-800 border border-slate-700 text-[11px] font-mono text-slate-300 hover:text-white transition-colors cursor-pointer disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-[15px] text-slate-400">logout</span>
            <span className="hidden xl:inline">{signingOut ? "Signing out..." : "Sign Out"}</span>
          </button>
        )}
      </div>
    </header>
  );
}
