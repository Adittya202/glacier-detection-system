"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSidebar } from "@/context/SidebarContext";
import { MONITORED_SITES } from "@/lib/gmews-data";

interface NavItem {
  id: string;
  label: string;
  icon: string;
  href: string;
  badge?: string;
  badgeClass?: string;
}

interface SidebarSystemStatus {
  status: "OPERATIONAL" | "DEGRADED" | "OFFLINE";
  retrievalStatus: "LIVE" | "CACHED" | "UNAVAILABLE";
  totalVerifiedGranules: number;
  latestAcquisitionDate: string | null;
  checkedAt: string | null;
  authConfigured: boolean;
}

export default function Sidebar() {
  const pathname = usePathname();
  const { isCollapsed, toggleSidebar } = useSidebar();
  const [status, setStatus] = useState<SidebarSystemStatus | null>(null);

  const criticalCount = useMemo(
    () => Object.values(MONITORED_SITES).filter((s) => s.riskTier === "Critical").length,
    []
  );

  useEffect(() => {
    let cancelled = false;
    const probe = () => {
      fetch("/api/system-status")
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!cancelled && data) {
            setStatus({
              status: data.status ?? "OFFLINE",
              retrievalStatus: data.retrievalStatus ?? "UNAVAILABLE",
              totalVerifiedGranules: data.totalVerifiedGranules ?? 0,
              latestAcquisitionDate: data.latestAcquisitionDate ?? null,
              checkedAt: data.checkedAt ?? null,
              authConfigured: Boolean(data.authConfigured),
            });
          }
        })
        .catch(() => {
          if (!cancelled) {
            setStatus({
              status: "OFFLINE",
              retrievalStatus: "UNAVAILABLE",
              totalVerifiedGranules: 0,
              latestAcquisitionDate: null,
              checkedAt: null,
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

  const navItems: NavItem[] = useMemo(
    () => [
      { id: "overview", label: "Overview", icon: "dashboard", href: "/" },
      {
        id: "ai-intelligence",
        label: "AI Intelligence Hub",
        icon: "auto_awesome",
        href: "/ai-intelligence",
        badge: "AI",
        badgeClass: "bg-purple-500/20 text-purple-300 font-semibold",
      },
      { id: "investigate", label: "Investigate", icon: "explore", href: "/investigate" },
      { id: "glof-modeling", label: "GLOF Modeling", icon: "schema", href: "/glof-modeling" },
      { id: "dashboard", label: "Surveillance Hub", icon: "monitoring", href: "/dashboard" },
      { id: "glaciers", label: "Glaciers & Lakes", icon: "terrain", href: "/glaciers" },
      { id: "observations", label: "Observations", icon: "satellite_alt", href: "/observations" },
      {
        id: "alerts-and-events",
        label: "Alerts & Events",
        icon: "crisis_alert",
        href: "/alerts",
        badge: `${criticalCount} Crit (Prov.)`,
        badgeClass: "bg-rose-500/20 text-rose-300 font-medium",
      },
      { id: "time-series", label: "Time Series", icon: "stacked_line_chart", href: "/time-series" },
      { id: "pipeline-jobs", label: "Pipeline Jobs", icon: "sync_alt", href: "/pipeline" },
      { id: "data-sources", label: "Data Sources", icon: "dataset", href: "/data-sources" },
      { id: "briefings", label: "Briefings", icon: "summarize", href: "/briefings" },
      { id: "docs", label: "Documentation & Pitch", icon: "menu_book", href: "/docs", badge: "Docs", badgeClass: "bg-sky-500/20 text-sky-300 font-semibold" },
    ],
    [criticalCount]
  );

  const healthLabel =
    status === null
      ? "PROBING"
      : status.status === "OPERATIONAL"
      ? `CMR ${status.retrievalStatus}`
      : status.status === "DEGRADED"
      ? "DEGRADED"
      : "OFFLINE";

  const healthColorClass =
    status?.status === "OPERATIONAL"
      ? "text-emerald-400"
      : status?.status === "DEGRADED"
      ? "text-amber-400"
      : status === null
      ? "text-slate-400"
      : "text-rose-400";

  const healthBarClass =
    status?.status === "OPERATIONAL"
      ? "bg-emerald-400 w-full"
      : status?.status === "DEGRADED"
      ? "bg-amber-400 w-2/3"
      : status === null
      ? "bg-slate-600 w-1/3"
      : "bg-rose-500 w-1/4";

  return (
    <aside
      className={`fixed left-0 top-0 h-full bg-surface-container-lowest border-r border-outline-variant/40 z-50 flex flex-col justify-between select-none transition-all duration-300 ease-in-out ${
        isCollapsed ? "w-16" : "w-64"
      }`}
    >
      <div className="flex flex-col">
        {/* Header Branding & Collapse Toggle */}
        <div
          className={`h-12 border-b border-outline-variant/30 flex items-center bg-surface-container-low transition-all ${
            isCollapsed ? "justify-center px-2" : "justify-between px-space-md"
          }`}
        >
          {!isCollapsed && (
            <div className="flex items-center gap-space-sm overflow-hidden whitespace-nowrap">
              <span className="material-symbols-outlined text-[15px] text-sky-400 shrink-0">public</span>
              <span className="font-label-sm text-[11px] uppercase tracking-wider text-on-surface font-semibold truncate">
                EARTH OBSERVATION
              </span>
            </div>
          )}

          {isCollapsed && (
            <span className="material-symbols-outlined text-[16px] text-sky-400">public</span>
          )}

          <button
            onClick={toggleSidebar}
            className="p-1 rounded text-outline hover:text-on-surface hover:bg-surface-container-high transition-colors"
            title={isCollapsed ? "Expand Sidebar" : "Collapse Sidebar"}
          >
            <span className="material-symbols-outlined text-[18px]">
              {isCollapsed ? "menu" : "menu_open"}
            </span>
          </button>
        </div>

        {/* Navigation Items */}
        <nav className="flex flex-col py-space-sm gap-0.5">
          {navItems.map((item) => {
            const isActive = pathname === item.href;

            return (
              <div key={item.id} className="relative group">
                <Link
                  href={item.href}
                  className={`flex items-center transition-colors font-label-md text-[11px] ${
                    isCollapsed
                      ? "justify-center h-10 px-0 mx-2 rounded-lg"
                      : "justify-between px-space-md py-space-sm"
                  } ${
                    isActive
                      ? isCollapsed
                        ? "bg-surface-container-high text-primary ring-1 ring-primary/40 font-semibold"
                        : "bg-surface-container-high text-primary border-l-2 border-primary font-medium"
                      : isCollapsed
                      ? "text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface"
                      : "text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface border-l-2 border-transparent"
                  }`}
                >
                  <div
                    className={`flex items-center ${
                      isCollapsed ? "justify-center" : "gap-space-md"
                    }`}
                  >
                    <span className="material-symbols-outlined text-[17px]">
                      {item.icon}
                    </span>
                    {!isCollapsed && (
                      <span className="whitespace-nowrap">{item.label}</span>
                    )}
                  </div>

                  {!isCollapsed && item.badge && (
                    <span
                      className={`font-label-sm text-[9px] px-1 py-0.2 rounded font-mono ${
                        item.badgeClass || ""
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </Link>

                {/* Hover Tooltip when Collapsed */}
                {isCollapsed && (
                  <div className="absolute left-full top-1/2 -translate-y-1/2 ml-2 px-2.5 py-1 bg-surface-container-high border border-outline-variant/60 text-on-surface text-[11px] font-label-md rounded shadow-xl pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap z-50">
                    <div className="flex items-center gap-1.5">
                      <span>{item.label}</span>
                      {item.badge && (
                        <span className="text-[9px] text-error font-mono font-bold">
                          [{item.badge}]
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </nav>
      </div>

      {/* Honest NASA CMR Status & Links */}
      <div className="border-t border-outline-variant/30 bg-surface-container-lowest flex flex-col gap-space-sm">
        {!isCollapsed ? (
          <div className="p-space-md flex flex-col gap-space-sm">
            <Link
              href="/pipeline"
              className="bg-surface-container-low border border-outline-variant/30 hover:border-outline-variant/60 p-space-sm flex flex-col gap-space-xs rounded transition-colors"
            >
              <div className="flex items-center justify-between">
                <span className="font-label-sm text-[10px] text-on-surface-variant">
                  NASA CMR API
                </span>
                <span className={`font-label-sm text-[10px] font-semibold font-mono ${healthColorClass}`}>
                  {healthLabel}
                </span>
              </div>
              <div className="w-full bg-surface-container-highest h-1 rounded-full overflow-hidden">
                <div className={`h-1 transition-all ${healthBarClass}`} />
              </div>
              <span
                className="font-label-sm text-[9px] text-on-surface-variant/80 truncate font-mono"
                title={
                  status
                    ? `Latest NASA Acquisition: ${status.latestAcquisitionDate ?? "N/A"} | Last CMR Retrieval: ${status.checkedAt ?? "N/A"} | Periodic revisit (not real-time)`
                    : "Probing NASA CMR"
                }
              >
                {status?.totalVerifiedGranules
                  ? `${status.totalVerifiedGranules.toLocaleString()} granules • Acq ${status.latestAcquisitionDate ?? "N/A"}${
                      status.checkedAt ? ` • Ret ${status.checkedAt.slice(11, 16)} UTC` : ""
                    }`
                  : status === null
                  ? "Querying HLSL30, ATL06, MOD10A1..."
                  : "CMR unreachable — check network"}
              </span>
            </Link>

            <div className="flex flex-col gap-space-xs pt-space-xs">
              <Link
                href="/data-sources"
                className="flex items-center gap-space-sm px-space-xs py-1 text-on-surface-variant hover:text-on-surface font-label-sm text-[10px] transition-colors text-left"
              >
                <span className="material-symbols-outlined text-[14px]">
                  settings
                </span>
                <span>NASA Sources &amp; Auth</span>
              </Link>
              <Link
                href="/docs"
                className="flex items-center gap-space-sm px-space-xs py-1 text-on-surface-variant hover:text-on-surface font-label-sm text-[10px] transition-colors text-left"
              >
                <span className="material-symbols-outlined text-[14px]">
                  description
                </span>
                <span>System Documentation &amp; Pitch</span>
              </Link>
            </div>
          </div>
        ) : (
          <div className="py-3 flex flex-col items-center gap-2">
            <Link
              href="/pipeline"
              className="relative group cursor-pointer p-1.5 rounded hover:bg-surface-container"
              title={`NASA CMR Status: ${healthLabel}`}
            >
              <span
                className={`w-2.5 h-2.5 rounded-full block ${
                  status?.status === "OPERATIONAL"
                    ? "bg-emerald-400"
                    : status?.status === "DEGRADED"
                    ? "bg-amber-400"
                    : "bg-rose-400"
                }`}
              />
              <div className="absolute left-full top-1/2 -translate-y-1/2 ml-2 px-2 py-0.5 bg-surface-container-high border border-outline-variant/60 text-on-surface text-[10px] font-mono rounded shadow-lg pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap z-50">
                NASA CMR: {healthLabel}
              </div>
            </Link>

            <Link
              href="/data-sources"
              className="p-2 text-outline hover:text-on-surface hover:bg-surface-container-high rounded transition-colors"
              title="NASA Sources & Auth"
            >
              <span className="material-symbols-outlined text-[17px]">
                settings
              </span>
            </Link>
          </div>
        )}
      </div>
    </aside>
  );
}
