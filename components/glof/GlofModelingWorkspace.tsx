"use client";

import React, { useState, useRef, useEffect, useMemo } from "react";
import {
  runGlofScenarioSimulation,
  type SimulatedSettlementOutcome,
} from "@/lib/scientific-models";

interface ScenarioPreset {
  id: string;
  name: string;
  breachWidth: number;
  waterHead: number;
  impulseWave: number;
  reservoirStorage: number;
  manningN: number;
  description: string;
}

const SCENARIO_PRESETS: ScenarioPreset[] = [
  {
    id: "moderate_melt",
    name: "Moderate Breach",
    breachWidth: 48.0,
    waterHead: 16.0,
    impulseWave: 4.0,
    reservoirStorage: 32.0,
    manningN: 0.065,
    description: "Moderate moraine incision with higher valley roughness (n = 0.065).",
  },
  {
    id: "serac_impact",
    name: "Serac Overtopping",
    breachWidth: 85.0,
    waterHead: 24.0,
    impulseWave: 12.0,
    reservoirStorage: 78.2,
    manningN: 0.06,
    description: "Experimental overtopping wave scenario at Teram Shehr threshold.",
  },
  {
    id: "catastrophic_overtop",
    name: "Extreme Scenario",
    breachWidth: 124.0,
    waterHead: 32.0,
    impulseWave: 20.0,
    reservoirStorage: 104.5,
    manningN: 0.055,
    description: "High-head sensitivity test with wider breach and lower roughness.",
  },
];

export default function GlofModelingWorkspace() {
  const mapRef = useRef<HTMLDivElement>(null);

  const [activeTab, setActiveTab] = useState<"breach" | "settlements" | "assumptions">("breach");
  const [selectedPresetId, setSelectedPresetId] = useState<string>("serac_impact");

  // Physical inputs for Froehlich (2008) & Manning-Strickler
  const [breachWidth, setBreachWidth] = useState<number>(85.0);
  const [waterHead, setWaterHead] = useState<number>(24.0);
  const [impulseWave, setImpulseWave] = useState<number>(12.0);
  const [reservoirStorage, setReservoirStorage] = useState<number>(78.2);
  const [manningN, setManningN] = useState<number>(0.06);

  // Timeline Scrubber (0 to 270 min)
  const [timelineMinutes, setTimelineMinutes] = useState<number>(40);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);

  // Map Pan & Zoom
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [dragStart, setDragStart] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  // Map Layer Toggles
  const [showInundation, setShowInundation] = useState<boolean>(true);
  const [showVelocity, setShowVelocity] = useState<boolean>(true);
  const [showSafeRefs, setShowSafeRefs] = useState<boolean>(true);

  const [selectedNodeId, setSelectedNodeId] = useState<string>("nubra_snout");

  // RUN REAL DYNAMIC FROEHLICH (2008) + MANNING-STRICKLER SIMULATION
  const simulation = useMemo(
    () =>
      runGlofScenarioSimulation({
        breachWidthM: breachWidth,
        waterHeadM: waterHead,
        impulseWaveM: impulseWave,
        reservoirStorageMillionM3: reservoirStorage,
        manningN,
      }),
    [breachWidth, waterHead, impulseWave, reservoirStorage, manningN]
  );

  const selectedNode: SimulatedSettlementOutcome = useMemo(
    () =>
      simulation.settlements.find((s) => s.id === selectedNodeId) ??
      simulation.settlements[1],
    [simulation.settlements, selectedNodeId]
  );

  // Dynamically generate SVG Hydrograph points from simulation.hydrograph!
  const hydrographSvg = useMemo(() => {
    const maxQ = Math.max(1000, simulation.peakDischargeM3s * 1.12);
    const pts = simulation.hydrograph.map((pt) => {
      const x = (pt.timeMin / 270) * 300;
      const y = 94 - (pt.dischargeM3s / maxQ) * 84;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    const polyline = pts.join(" ");
    const polygon = `0,95 ${polyline} 300,95`;
    return { polyline, polygon, maxQ };
  }, [simulation]);

  const applyPreset = (preset: ScenarioPreset) => {
    setSelectedPresetId(preset.id);
    setBreachWidth(preset.breachWidth);
    setWaterHead(preset.waterHead);
    setImpulseWave(preset.impulseWave);
    setReservoirStorage(preset.reservoirStorage);
    setManningN(preset.manningN);
  };

  useEffect(() => {
    if (!isPlaying) return;
    const timer = setInterval(() => {
      setTimelineMinutes((prev) => {
        if (prev >= 270) {
          setIsPlaying(false);
          return 270;
        }
        return Math.min(270, prev + 1 * playbackSpeed);
      });
    }, 200);
    return () => clearInterval(timer);
  }, [isPlaying, playbackSpeed]);

  const formatTime = (mins: number) => {
    const h = Math.floor(mins / 60);
    const m = Math.floor(mins % 60);
    return `T+${h.toString().padStart(2, "0")}h ${m.toString().padStart(2, "0")}m`;
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    setIsDragging(true);
    setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    setPan({ x: e.clientX - dragStart.x, y: e.clientY - dragStart.y });
  };

  const handleMouseUp = () => setIsDragging(false);

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.15 : 0.88;
    setZoom((prev) => Math.min(Math.max(prev * factor, 0.75), 3.5));
  };

  const focusSettlement = (node: SimulatedSettlementOutcome) => {
    setSelectedNodeId(node.id);
    if (mapRef.current) {
      const rect = mapRef.current.getBoundingClientRect();
      const targetX = (node.x / 800) * rect.width;
      const targetY = (node.y / 500) * rect.height;
      setZoom(1.3);
      setPan({
        x: rect.width / 2 - targetX * 1.3,
        y: rect.height / 2 - targetY * 1.3,
      });
    }
  };

  const handleExportScenarioJson = () => {
    const exportObj = {
      exportedAt: new Date().toISOString(),
      disclaimer:
        "EXPERIMENTAL SCENARIO SIMULATOR — Not calibrated with 2D DEM shallow-water modeling; must not be used for evacuation guarantees.",
      inputs: {
        breachWidthM: breachWidth,
        waterHeadM: waterHead,
        impulseWaveM: impulseWave,
        reservoirStorageMillionM3: reservoirStorage,
        manningN,
      },
      outputs: simulation,
    };
    const blob = new Blob([JSON.stringify(exportObj, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `gmews-glof-scenario-${selectedPresetId}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex-1 flex flex-col h-[calc(100vh-52px)] overflow-hidden p-3.5 bg-[#080c14] text-slate-200 select-none gap-2.5">
      {/* MANDATORY EXPERIMENTAL SCENARIO SIMULATOR BANNER */}
      <div className="shrink-0 px-3.5 py-2 rounded-lg bg-amber-500/10 border border-amber-500/35 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 text-amber-200">
          <span className="material-symbols-outlined text-[16px] text-amber-400">science</span>
          <strong className="font-mono uppercase text-amber-300">
            Experimental 1D Scenario Simulator:
          </strong>
          <span>
            Uses Froehlich (2008) peak breach &amp; Manning-Strickler 1D channel routing. Sensitivity
            estimates only — <strong>NOT validated for civil evacuation timing</strong>.
          </span>
        </div>
        <button
          onClick={handleExportScenarioJson}
          className="px-2.5 py-1 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[10.5px] font-mono text-sky-300 shrink-0"
        >
          Export Scenario JSON
        </button>
      </div>

      {/* 2-COLUMN WORKSPACE */}
      <div className="flex-1 grid grid-cols-1 xl:grid-cols-12 gap-3.5 min-h-0 overflow-hidden">
        {/* LEFT: SCHEMATIC CHANNEL ROUTING CANVAS */}
        <div className="xl:col-span-8 2xl:col-span-8 flex flex-col h-full min-h-0 rounded-xl bg-slate-900/60 border border-slate-800 overflow-hidden relative shadow-xl backdrop-blur-md">
          <div className="absolute top-3.5 left-3.5 right-3.5 z-20 flex flex-wrap items-center justify-between gap-3 pointer-events-none">
            <div className="pointer-events-auto flex items-center p-1 rounded-lg bg-slate-950/85 backdrop-blur-md border border-slate-700/60 shadow-lg gap-1">
              <span className="font-mono text-[10px] text-slate-400 px-2 uppercase hidden sm:inline">
                PRESET:
              </span>
              {SCENARIO_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  onClick={() => applyPreset(preset)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                    selectedPresetId === preset.id
                      ? "bg-sky-500 text-slate-950 font-semibold"
                      : "text-slate-300 hover:text-white hover:bg-slate-800/80"
                  }`}
                  title={preset.description}
                >
                  {preset.name}
                </button>
              ))}
            </div>

            <div className="pointer-events-auto flex items-center gap-2">
              <div className="flex items-center p-1 rounded-lg bg-slate-950/85 backdrop-blur-md border border-slate-700/60 shadow-lg gap-1">
                <button
                  onClick={() => setShowInundation(!showInundation)}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-medium ${
                    showInundation ? "bg-rose-500/20 text-rose-300 border border-rose-500/30" : "text-slate-400"
                  }`}
                >
                  Corridor
                </button>
                <button
                  onClick={() => setShowVelocity(!showVelocity)}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-medium ${
                    showVelocity ? "bg-sky-500/20 text-sky-300 border border-sky-500/30" : "text-slate-400"
                  }`}
                >
                  Flow Path
                </button>
                <button
                  onClick={() => setShowSafeRefs(!showSafeRefs)}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-medium ${
                    showSafeRefs ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30" : "text-slate-400"
                  }`}
                >
                  High Ground
                </button>
              </div>
              <div className="flex items-center p-1 rounded-lg bg-slate-950/85 border border-slate-700/60 gap-0.5">
                <button
                  onClick={() => setZoom((z) => Math.min(z * 1.2, 3.5))}
                  className="p-1.5 text-slate-400 hover:text-white rounded hover:bg-slate-800"
                  title="Zoom In"
                >
                  <span className="material-symbols-outlined text-[16px]">add</span>
                </button>
                <button
                  onClick={() => setZoom((z) => Math.max(z * 0.8, 0.75))}
                  className="p-1.5 text-slate-400 hover:text-white rounded hover:bg-slate-800"
                  title="Zoom Out"
                >
                  <span className="material-symbols-outlined text-[16px]">remove</span>
                </button>
                <button
                  onClick={() => {
                    setZoom(1);
                    setPan({ x: 0, y: 0 });
                  }}
                  className="p-1.5 text-slate-400 hover:text-white rounded hover:bg-slate-800"
                  title="Reset View"
                >
                  <span className="material-symbols-outlined text-[16px]">center_focus_strong</span>
                </button>
              </div>
            </div>
          </div>

          <div
            ref={mapRef}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
            onWheel={handleWheel}
            className={`relative w-full h-full overflow-hidden ${isDragging ? "cursor-grabbing" : "cursor-grab"}`}
          >
            <div
              className="relative w-full h-full origin-center transition-transform duration-75 ease-out"
              style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}
            >
              <div
                className="absolute inset-0 w-full h-full bg-cover bg-center filter saturate-75 contrast-125"
                style={{ backgroundImage: `url('/images/glof-valley-sat.jpg')` }}
              />
              <div className="absolute inset-0 bg-[#080d1a]/60" />

              <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 800 500" preserveAspectRatio="xMidYMid slice">
                <defs>
                  <linearGradient id="floodGradSim" x1="100%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="#f43f5e" stopOpacity="0.82" />
                    <stop offset="40%" stopColor="#fb923c" stopOpacity="0.7" />
                    <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.45" />
                  </linearGradient>
                </defs>
                {showInundation && (
                  <path
                    d="M 680,65 Q 560,95 510,150 T 410,240 T 290,320 T 160,395 T 70,470"
                    fill="none"
                    stroke="url(#floodGradSim)"
                    strokeWidth={Math.min(54, Math.max(18, simulation.peakDischargeM3s / 320))}
                    strokeLinecap="round"
                  />
                )}
                {showVelocity && (
                  <path
                    d="M 660,70 Q 550,100 500,155 T 400,245 T 280,325 T 150,400 T 60,475"
                    fill="none"
                    stroke="#f1f5f9"
                    strokeWidth="2"
                    strokeDasharray="6,12"
                    strokeOpacity="0.7"
                  />
                )}
                {showSafeRefs && (
                  <g fill="none" stroke="#34d399" strokeWidth="2.2" strokeDasharray="5,6" opacity="0.85">
                    <path d="M 510,150 L 535,110 L 570,85" />
                    <path d="M 410,240 L 440,210 L 470,195" />
                    <path d="M 290,320 L 260,280 L 240,260" />
                    <path d="M 160,395 L 140,360 L 120,340" />
                  </g>
                )}
              </svg>

              {/* Dynamic Channel Node Markers (Updated Live by Manning-Strickler!) */}
              {simulation.settlements.map((node) => {
                const isSelected = selectedNode.id === node.id;
                const isReached = timelineMinutes >= node.arrivalMinutes;
                return (
                  <div
                    key={node.id}
                    onClick={() => focusSettlement(node)}
                    className="absolute pointer-events-auto cursor-pointer"
                    style={{
                      left: `${(node.x / 800) * 100}%`,
                      top: `${(node.y / 500) * 100}%`,
                      transform: "translate(-50%, -50%)",
                    }}
                  >
                    <div
                      className={`px-2.5 py-1.5 rounded-lg backdrop-blur-md shadow-xl flex items-center gap-2 transition-all ${
                        isSelected
                          ? "bg-slate-900/95 ring-2 ring-sky-400 border border-sky-400"
                          : "bg-slate-950/85 hover:bg-slate-900/95 border border-slate-700/60"
                      }`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full ${
                          isReached
                            ? "bg-rose-500"
                            : node.arrivalMinutes - timelineMinutes < 30
                            ? "bg-amber-400"
                            : "bg-emerald-400"
                        }`}
                      />
                      <span className="text-[11px] font-semibold text-slate-100 whitespace-nowrap">
                        {node.name}
                      </span>
                      <span className="px-1.5 py-0.5 bg-slate-800 text-sky-300 font-mono text-[10px] rounded">
                        {node.arrivalTimeStr}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Bottom Timeline Scrubber */}
          <div className="absolute bottom-3.5 left-3.5 right-3.5 z-20 p-3 rounded-xl bg-slate-950/90 backdrop-blur-md border border-slate-700/60 shadow-xl flex flex-col gap-2">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-3">
                <button
                  onClick={() => setIsPlaying(!isPlaying)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold"
                >
                  <span className="material-symbols-outlined text-[16px]">
                    {isPlaying ? "pause" : "play_arrow"}
                  </span>
                  <span>{isPlaying ? "Pause" : "Play Wave"}</span>
                </button>
                <div className="flex items-center bg-slate-800/80 border border-slate-700/60 rounded-md p-0.5 text-[11px] font-mono">
                  {[1, 2, 5].map((spd) => (
                    <button
                      key={spd}
                      onClick={() => setPlaybackSpeed(spd)}
                      className={`px-2 py-0.5 rounded ${
                        playbackSpeed === spd ? "bg-sky-500 text-slate-950 font-bold" : "text-slate-400 hover:text-white"
                      }`}
                    >
                      {spd}x
                    </button>
                  ))}
                </div>
                <span className="text-sm font-mono font-bold text-sky-400">{formatTime(timelineMinutes)}</span>
              </div>

              <span className="text-[11px] font-mono text-slate-400">
                Selected: {selectedNode.name} • Depth {selectedNode.peakDepthM}m • Vel {selectedNode.velocityMs} m/s
              </span>
            </div>

            <input
              type="range"
              min="0"
              max="270"
              step="1"
              value={timelineMinutes}
              onChange={(e) => setTimelineMinutes(parseInt(e.target.value, 10))}
              className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-sky-400"
            />
          </div>
        </div>

        {/* RIGHT: DYNAMIC HYDROLOGICAL PARAMETERS, ROUTING & ASSUMPTIONS */}
        <div className="xl:col-span-4 2xl:col-span-4 flex flex-col h-full min-h-0 rounded-xl bg-slate-900/60 border border-slate-800 overflow-hidden shadow-xl backdrop-blur-md">
          <div className="p-3.5 border-b border-slate-800 bg-slate-950/40 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-slate-100">
                  Froehlich &amp; Manning-Strickler Simulator
                </h2>
                <p className="text-[11px] text-slate-400 font-mono">
                  1D Nubra–Shyok Sensitivity Model (n = {manningN.toFixed(3)})
                </p>
              </div>
              <span className="px-2 py-0.5 rounded text-[9.5px] font-mono font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30">
                EXPERIMENTAL
              </span>
            </div>

            <div className="flex items-center p-1 bg-slate-950/80 border border-slate-800 rounded-lg gap-1">
              {(
                [
                  ["breach", "Breach & Q(t)"],
                  ["settlements", "Channel Nodes"],
                  ["assumptions", "Assumptions"],
                ] as const
              ).map(([tab, label]) => (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors ${
                    activeTab === tab
                      ? "bg-sky-500 text-slate-950 font-semibold"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
            {activeTab === "breach" && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="p-3 rounded-lg bg-slate-950/70 border border-slate-800">
                    <span className="text-[10px] text-slate-400 uppercase block">Peak Discharge (Q_p)</span>
                    <div className="text-lg font-bold font-mono text-rose-400 mt-0.5">
                      {simulation.peakDischargeM3s.toLocaleString()}{" "}
                      <span className="text-[11px] font-normal text-slate-500">m³/s</span>
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-950/70 border border-slate-800">
                    <span className="text-[10px] text-slate-400 uppercase block">Breach Time (t_f)</span>
                    <div className="text-lg font-bold font-mono text-sky-400 mt-0.5">
                      T+{simulation.breachFormationMinutes}m{" "}
                      <span className="text-[11px] font-normal text-slate-500">
                        ({simulation.drainedVolumeMillionM3}M m³)
                      </span>
                    </div>
                  </div>
                </div>

                {/* 100% DYNAMIC SVG HYDROGRAPH */}
                <div className="p-3 rounded-lg bg-slate-950/70 border border-slate-800 flex flex-col gap-2">
                  <div className="flex justify-between items-center text-[11px]">
                    <span className="font-semibold text-slate-300">Dynamic Outflow Hydrograph Q(t)</span>
                    <span className="font-mono text-rose-300">
                      Peak at T+{simulation.breachFormationMinutes}m
                    </span>
                  </div>
                  <div className="h-28 w-full relative flex flex-col justify-end pt-2">
                    <svg className="w-full h-20 overflow-visible" viewBox="0 0 300 100" preserveAspectRatio="none">
                      <polygon points={hydrographSvg.polygon} fill="#f43f5e" fillOpacity="0.2" />
                      <polyline points={hydrographSvg.polyline} fill="none" stroke="#f43f5e" strokeWidth="2.5" />
                      <line
                        x1={(timelineMinutes / 270) * 300}
                        y1="0"
                        x2={(timelineMinutes / 270) * 300}
                        y2="98"
                        stroke="#38bdf8"
                        strokeWidth="1.5"
                      />
                    </svg>
                    <div className="flex justify-between font-mono text-[9px] text-slate-500 pt-1 border-t border-slate-800">
                      <span>T+0</span>
                      <span>T+1h</span>
                      <span>T+2h</span>
                      <span>T+3h</span>
                      <span>T+4h 30m</span>
                    </div>
                  </div>
                </div>

                {/* 5 REAL PHYSICAL SLIDERS */}
                <div className="space-y-3">
                  <label className="block space-y-1">
                    <div className="flex justify-between">
                      <span className="text-slate-300">Breach Width (B_avg)</span>
                      <span className="font-mono text-sky-400 font-semibold">{breachWidth.toFixed(1)} m</span>
                    </div>
                    <input
                      type="range"
                      min="25"
                      max="150"
                      step="1"
                      value={breachWidth}
                      onChange={(e) => setBreachWidth(parseFloat(e.target.value))}
                      className="w-full h-1.5 bg-slate-800 rounded-lg accent-sky-400"
                    />
                  </label>

                  <label className="block space-y-1">
                    <div className="flex justify-between">
                      <span className="text-slate-300">Water Head above Invert (h_w)</span>
                      <span className="font-mono text-cyan-400 font-semibold">{waterHead.toFixed(1)} m</span>
                    </div>
                    <input
                      type="range"
                      min="6"
                      max="45"
                      step="0.5"
                      value={waterHead}
                      onChange={(e) => setWaterHead(parseFloat(e.target.value))}
                      className="w-full h-1.5 bg-slate-800 rounded-lg accent-cyan-400"
                    />
                  </label>

                  <label className="block space-y-1">
                    <div className="flex justify-between">
                      <span className="text-slate-300">Impulse Wave Amplitude</span>
                      <span className="font-mono text-amber-400 font-semibold">{impulseWave.toFixed(1)} m</span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="25"
                      step="0.5"
                      value={impulseWave}
                      onChange={(e) => setImpulseWave(parseFloat(e.target.value))}
                      className="w-full h-1.5 bg-slate-800 rounded-lg accent-amber-400"
                    />
                  </label>

                  <label className="block space-y-1">
                    <div className="flex justify-between">
                      <span className="text-slate-300">Impounded Lake Volume (V_w)</span>
                      <span className="font-mono text-emerald-400 font-semibold">{reservoirStorage.toFixed(1)} ×10⁶ m³</span>
                    </div>
                    <input
                      type="range"
                      min="10"
                      max="120"
                      step="0.5"
                      value={reservoirStorage}
                      onChange={(e) => setReservoirStorage(parseFloat(e.target.value))}
                      className="w-full h-1.5 bg-slate-800 rounded-lg accent-emerald-400"
                    />
                  </label>

                  <label className="block space-y-1">
                    <div className="flex justify-between">
                      <span className="text-slate-300">Manning Roughness (n)</span>
                      <span className="font-mono text-purple-300 font-semibold">{manningN.toFixed(3)}</span>
                    </div>
                    <input
                      type="range"
                      min="0.035"
                      max="0.100"
                      step="0.005"
                      value={manningN}
                      onChange={(e) => setManningN(parseFloat(e.target.value))}
                      className="w-full h-1.5 bg-slate-800 rounded-lg accent-purple-400"
                    />
                  </label>
                </div>
              </div>
            )}

            {activeTab === "settlements" && (
              <div className="space-y-2.5">
                <p className="text-[11px] text-slate-400">
                  All arrival times, flow depths, and velocities recalculate dynamically via 1D Manning-Strickler routing whenever sliders change.
                </p>
                {simulation.settlements.map((node) => {
                  const isSel = selectedNode.id === node.id;
                  return (
                    <button
                      key={node.id}
                      onClick={() => focusSettlement(node)}
                      className={`w-full p-3 rounded-xl border text-left transition-all space-y-1.5 ${
                        isSel ? "bg-slate-800/80 border-sky-500" : "bg-slate-950/70 border-slate-800 hover:border-slate-700"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-white">{node.name}</span>
                        <span className="px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 font-mono text-[10px]">
                          {node.arrivalTimeStr}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5 text-[10px] font-mono text-slate-300">
                        <span>Q: {node.attenuatedPeakQ.toLocaleString()} m³/s</span>
                        <span>Depth: {node.peakDepthM} m</span>
                        <span>Vel: {node.velocityMs} m/s</span>
                      </div>
                      <div className="text-[10px] font-mono text-slate-500">
                        Chainage {node.distanceKm} km • Slope S={node.bedSlope} • Width {node.channelWidthM} m
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {activeTab === "assumptions" && (
              <div className="space-y-3">
                <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/35 text-amber-200 space-y-1.5">
                  <div className="font-mono font-bold uppercase text-[11px] text-amber-300">
                    Validation Boundary ({simulation.validationStatus})
                  </div>
                  <p className="text-[11px] leading-relaxed">
                    This module is a simplified 1D empirical sensitivity tool. Operational GLOF hazard
                    mapping requires field lake bathymetry, high-resolution DEMs, and 2D shallow-water
                    solvers (such as HEC-RAS 2D or BASEMENT) calibrated by hydrologists.
                  </p>
                </div>

                <div className="p-3 rounded-lg bg-slate-950/80 border border-slate-800 space-y-1.5 font-mono text-[10.5px]">
                  <div className="text-sky-300 font-semibold uppercase">Equations Implemented</div>
                  <div>Froehlich (2008): Q_p = 0.6071 · V_w^0.295 · h_eff^1.24</div>
                  <div>Breach Time: t_f = 63.2 · sqrt(V_w / (g · h_eff²))</div>
                  <div>Manning-Strickler: V = (1/n) · R^(2/3) · S^(1/2)</div>
                  <div>Effective Head: h_eff = {simulation.effectiveHeadM} m</div>
                </div>

                <div className="p-3 rounded-lg bg-slate-950/80 border border-slate-800 space-y-1.5">
                  <div className="font-mono text-[10.5px] text-slate-400 uppercase font-semibold">
                    Documented Simplifications
                  </div>
                  <ul className="list-disc pl-4 space-y-1 text-[11px] text-slate-300">
                    {simulation.assumptions.map((a) => (
                      <li key={a}>{a}</li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
