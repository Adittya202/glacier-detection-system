// Unified Single Source of Truth for GMEWS (Glacier Monitoring & Early Warning System)
// Team Poco • AI Congress

export type RiskTier = "Normal" | "Watch" | "Warning" | "Critical";

export type NasaDatasetName = "Landsat 8" | "Landsat 9" | "ICESat-2" | "MODIS";

export interface RiskTierDefinition {
  tier: RiskTier;
  colorName: "green" | "blue" | "amber" | "red";
  summary: string;
  actionGuidance: string;
  thresholds: {
    lakeExpansion6mPct: string;
    retreatRateMPerYr: string;
    elevationThinningMPerYr: string;
  };
  styles: {
    badge: string;
    badgeSolid: string;
    dot: string;
    border: string;
    borderActive: string;
    accentBar: string;
    text: string;
  };
}

export const RISK_TIER_DEFINITIONS: Record<RiskTier, RiskTierDefinition> = {
  Normal: {
    tier: "Normal",
    colorName: "green",
    summary: "No significant anomalies detected",
    actionGuidance: "Continue routine 6-month satellite observation cadence.",
    thresholds: {
      lakeExpansion6mPct: "< 5% over 6 months",
      retreatRateMPerYr: "< 10 m/yr terminus retreat",
      elevationThinningMPerYr: "< 0.5 m/yr surface thinning",
    },
    styles: {
      badge: "bg-emerald-500/15 text-emerald-300 border border-emerald-500/35",
      badgeSolid: "bg-emerald-500 text-white",
      dot: "bg-emerald-400",
      border: "border-emerald-500/35 hover:border-emerald-500/70",
      borderActive: "border-emerald-500 ring-1 ring-emerald-500/60",
      accentBar: "bg-emerald-500",
      text: "text-emerald-400",
    },
  },
  Watch: {
    tier: "Watch",
    colorName: "blue",
    summary: "Unusual environmental changes observed",
    actionGuidance: "Increase spectral monitoring (NDSI/NDWI) and track next satellite pass.",
    thresholds: {
      lakeExpansion6mPct: "5% – 15% over 6 months",
      retreatRateMPerYr: "10 – 25 m/yr terminus retreat",
      elevationThinningMPerYr: "0.5 – 1.5 m/yr surface thinning",
    },
    styles: {
      badge: "bg-sky-500/15 text-sky-300 border border-sky-500/35",
      badgeSolid: "bg-sky-500 text-white",
      dot: "bg-sky-400",
      border: "border-sky-500/35 hover:border-sky-500/70",
      borderActive: "border-sky-500 ring-1 ring-sky-500/60",
      accentBar: "bg-sky-500",
      text: "text-sky-400",
    },
  },
  Warning: {
    tier: "Warning",
    colorName: "amber",
    summary: "Multiple indicators exceed defined thresholds",
    actionGuidance: "Escalate to cryosphere specialists and review downstream hazard models.",
    thresholds: {
      lakeExpansion6mPct: "15% – 30% over 6 months",
      retreatRateMPerYr: "25 – 50 m/yr terminus retreat",
      elevationThinningMPerYr: "1.5 – 2.5 m/yr surface thinning",
    },
    styles: {
      badge: "bg-amber-500/15 text-amber-300 border border-amber-500/35",
      badgeSolid: "bg-amber-500 text-white",
      dot: "bg-amber-400",
      border: "border-amber-500/40 hover:border-amber-500/70",
      borderActive: "border-amber-500 ring-1 ring-amber-500/60",
      accentBar: "bg-amber-500",
      text: "text-amber-400",
    },
  },
  Critical: {
    tier: "Critical",
    colorName: "red",
    summary: "Urgent expert verification and disaster review required",
    actionGuidance: "Immediate specialist verification and civil authority notification (decision-support).",
    thresholds: {
      lakeExpansion6mPct: "> 30% over 6 months",
      retreatRateMPerYr: "> 50 m/yr terminus retreat",
      elevationThinningMPerYr: "> 2.5 m/yr surface thinning",
    },
    styles: {
      badge: "bg-rose-500/20 text-rose-300 border border-rose-500/40",
      badgeSolid: "bg-rose-500 text-white",
      dot: "bg-rose-500",
      border: "border-rose-500/40 hover:border-rose-500/70",
      borderActive: "border-rose-500 ring-1 ring-rose-500/60",
      accentBar: "bg-rose-500",
      text: "text-rose-400",
    },
  },
};

export interface RiskEvaluationInput {
  lakeExpansion6mPct: number;
  retreatRateMPerYr: number;
  elevationThinningMPerYr: number;
}

export interface RiskEvaluationResult {
  tier: RiskTier;
  triggeredRules: string[];
  metrics: RiskEvaluationInput;
  definition: RiskTierDefinition;
}

export function evaluateRiskTier(metrics: RiskEvaluationInput): RiskEvaluationResult {
  const triggeredRules: string[] = [];

  const isCriticalLake = metrics.lakeExpansion6mPct > 30;
  const isCriticalRetreat = metrics.retreatRateMPerYr > 50;
  const isCriticalThinning = metrics.elevationThinningMPerYr > 2.5;

  const isWarningLake = metrics.lakeExpansion6mPct >= 15;
  const isWarningRetreat = metrics.retreatRateMPerYr >= 25;
  const isWarningThinning = metrics.elevationThinningMPerYr >= 1.5;

  const isWatchLake = metrics.lakeExpansion6mPct >= 5;
  const isWatchRetreat = metrics.retreatRateMPerYr >= 10;
  const isWatchThinning = metrics.elevationThinningMPerYr >= 0.5;

  if (isCriticalLake) triggeredRules.push(`6-month lake expansion +${metrics.lakeExpansion6mPct.toFixed(1)}% (> 30% Critical)`);
  else if (isWarningLake) triggeredRules.push(`6-month lake expansion +${metrics.lakeExpansion6mPct.toFixed(1)}% (15–30% Warning)`);
  else if (isWatchLake) triggeredRules.push(`6-month lake expansion +${metrics.lakeExpansion6mPct.toFixed(1)}% (5–15% Watch)`);

  if (isCriticalRetreat) triggeredRules.push(`Glacier retreat ${metrics.retreatRateMPerYr.toFixed(1)} m/yr (> 50 m/yr Critical)`);
  else if (isWarningRetreat) triggeredRules.push(`Glacier retreat ${metrics.retreatRateMPerYr.toFixed(1)} m/yr (25–50 m/yr Warning)`);
  else if (isWatchRetreat) triggeredRules.push(`Glacier retreat ${metrics.retreatRateMPerYr.toFixed(1)} m/yr (10–25 m/yr Watch)`);

  if (isCriticalThinning) triggeredRules.push(`ICESat-2 thinning -${metrics.elevationThinningMPerYr.toFixed(2)} m/yr (> 2.5 m/yr Critical)`);
  else if (isWarningThinning) triggeredRules.push(`ICESat-2 thinning -${metrics.elevationThinningMPerYr.toFixed(2)} m/yr (1.5–2.5 m/yr Warning)`);
  else if (isWatchThinning) triggeredRules.push(`ICESat-2 thinning -${metrics.elevationThinningMPerYr.toFixed(2)} m/yr (0.5–1.5 m/yr Watch)`);

  let tier: RiskTier = "Normal";
  if (isCriticalLake || isCriticalRetreat || isCriticalThinning) {
    tier = "Critical";
  } else if (isWarningLake || isWarningRetreat || isWarningThinning) {
    tier = "Warning";
  } else if (isWatchLake || isWatchRetreat || isWatchThinning) {
    tier = "Watch";
  }

  if (triggeredRules.length === 0) {
    triggeredRules.push("All indicators within nominal baseline thresholds");
  }

  return {
    tier,
    triggeredRules,
    metrics,
    definition: RISK_TIER_DEFINITIONS[tier],
  };
}

export interface NasaDataSourceSpec {
  id: string;
  name: NasaDatasetName;
  agency: string;
  purpose: string;
  spatialResolution: string;
  revisitCadence: string;
  cmrShortNames: string[];
  primaryIndices: string[];
}

export const NASA_DATA_SOURCES: NasaDataSourceSpec[] = [
  {
    id: "landsat-8",
    name: "Landsat 8",
    agency: "NASA / USGS",
    purpose: "Monitoring glacier boundaries, snow cover (NDSI), and proglacial lake area changes (NDWI).",
    spatialResolution: "30m multispectral / 15m panchromatic",
    revisitCadence: "16 days",
    cmrShortNames: ["HLSL30", "LANDSAT_8_C1", "L8_L2SP"],
    primaryIndices: ["NDSI", "NDWI", "FCC", "NIR/SWIR"],
  },
  {
    id: "landsat-9",
    name: "Landsat 9",
    agency: "NASA / USGS",
    purpose: "High-radiometric glacier boundary delineation, lake expansion tracking, and SWIR thermal profiling.",
    spatialResolution: "30m multispectral / 15m panchromatic",
    revisitCadence: "16 days (8-day combined with Landsat 8)",
    cmrShortNames: ["HLSL30", "LANDSAT_9_C2", "L9_L2SP"],
    primaryIndices: ["NDSI", "NDWI", "FCC", "SWIR Thermal"],
  },
  {
    id: "icesat-2",
    name: "ICESat-2",
    agency: "NASA",
    purpose: "Laser altimetry (ATLAS ATL06) for glacier surface elevation change and thinning rate measurement.",
    spatialResolution: "0.7m along-track / 40m posted land-ice segments",
    revisitCadence: "91 days exact repeat",
    cmrShortNames: ["ATL06"],
    primaryIndices: ["Land Ice Height (h_li)", "Elevation Thinning Rate"],
  },
  {
    id: "modis",
    name: "MODIS",
    agency: "NASA (Terra & Aqua)",
    purpose: "Broader regional snow-cover extent, albedo trends, and seasonal ablation monitoring across Karakoram/Himalaya.",
    spatialResolution: "250m – 500m",
    revisitCadence: "1–2 days",
    cmrShortNames: ["MOD10A1", "MYD10A1", "MOD09GA"],
    primaryIndices: ["NDSI Snow Cover", "Surface Albedo"],
  },
];

export interface GlacierRegion {
  id: string;
  name: string;
  code: string;
  region: string;
  isPrimaryFocus: boolean;
  coords: string;
  lat: number;
  lon: number;
  bbox: string; // west,south,east,north
  areaKm2: number;
  glacialLakeAreaKm2: number;
  meanElevationM: number;
  riskTier: RiskTier;
  metrics: RiskEvaluationInput;
  description: string;
  datasets: NasaDatasetName[];
}

export const GLACIER_REGIONS: GlacierRegion[] = [
  {
    id: "siachen",
    name: "Siachen Glacier",
    code: "GL-SIACHEN-01",
    region: "Eastern Karakoram",
    isPrimaryFocus: true,
    coords: "35.42° N, 77.10° E",
    lat: 35.42,
    lon: 77.1,
    bbox: "76.75,35.15,77.45,35.75",
    areaKm2: 712.0,
    glacialLakeAreaKm2: 2.84,
    meanElevationM: 5364,
    riskTier: "Warning",
    metrics: {
      lakeExpansion6mPct: 18.4,
      retreatRateMPerYr: 28.5,
      elevationThinningMPerYr: 1.85,
    },
    description:
      "Primary GMEWS monitoring target (76 km trunk from Indira Col to Nubra snout) tracked at 6-month intervals via Landsat 8/9, ICESat-2, and MODIS.",
    datasets: ["Landsat 8", "Landsat 9", "ICESat-2", "MODIS"],
  },
  {
    id: "imja",
    name: "Imja Glacier & Imja Tsho",
    code: "GL-KHUMBU-03",
    region: "Khumbu Himalaya, Nepal",
    isPrimaryFocus: false,
    coords: "27.90° N, 86.93° E",
    lat: 27.9,
    lon: 86.93,
    bbox: "86.85,27.84,87.02,27.96",
    areaKm2: 34.8,
    glacialLakeAreaKm2: 1.62,
    meanElevationM: 5010,
    riskTier: "Critical",
    metrics: {
      lakeExpansion6mPct: 32.5,
      retreatRateMPerYr: 54.0,
      elevationThinningMPerYr: 2.65,
    },
    description:
      "Rapidly expanding moraine-dammed proglacial lake in the Everest region serving as a high-priority Himalayan GLOF benchmark.",
    datasets: ["Landsat 8", "Landsat 9", "ICESat-2", "MODIS"],
  },
  {
    id: "tsho_rolpa",
    name: "Trakarding Glacier & Tsho Rolpa",
    code: "GL-ROLWALING-02",
    region: "Rolwaling Valley, Nepal",
    isPrimaryFocus: false,
    coords: "27.86° N, 86.48° E",
    lat: 27.86,
    lon: 86.48,
    bbox: "86.40,27.80,86.56,27.92",
    areaKm2: 28.4,
    glacialLakeAreaKm2: 1.54,
    meanElevationM: 4580,
    riskTier: "Warning",
    metrics: {
      lakeExpansion6mPct: 16.2,
      retreatRateMPerYr: 31.0,
      elevationThinningMPerYr: 1.72,
    },
    description:
      "One of Nepal's largest moraine-dammed glacial lakes with active ice-core moraine thinning monitored for downstream flood preparedness.",
    datasets: ["Landsat 8", "Landsat 9", "ICESat-2", "MODIS"],
  },
  {
    id: "gangotri",
    name: "Gangotri Glacier",
    code: "GL-GARHWAL-01",
    region: "Garhwal Himalaya, India",
    isPrimaryFocus: false,
    coords: "30.92° N, 79.08° E",
    lat: 30.92,
    lon: 79.08,
    bbox: "78.95,30.78,79.22,31.02",
    areaKm2: 143.6,
    glacialLakeAreaKm2: 0.78,
    meanElevationM: 4720,
    riskTier: "Watch",
    metrics: {
      lakeExpansion6mPct: 9.4,
      retreatRateMPerYr: 19.5,
      elevationThinningMPerYr: 1.12,
    },
    description:
      "Major Bhagirathi headwater glacier showing persistent snout retreat at Gaumukh and supraglacial pond coalescence.",
    datasets: ["Landsat 8", "Landsat 9", "ICESat-2", "MODIS"],
  },
  {
    id: "baltoro",
    name: "Baltoro Glacier",
    code: "GL-KARAKORAM-05",
    region: "Central Karakoram",
    isPrimaryFocus: false,
    coords: "35.74° N, 76.38° E",
    lat: 35.74,
    lon: 76.38,
    bbox: "76.10,35.58,76.68,35.88",
    areaKm2: 524.0,
    glacialLakeAreaKm2: 1.15,
    meanElevationM: 4860,
    riskTier: "Normal",
    metrics: {
      lakeExpansion6mPct: 3.4,
      retreatRateMPerYr: 6.2,
      elevationThinningMPerYr: 0.34,
    },
    description:
      "Debris-mantled Karakoram trunk glacier exhibiting near-balanced mass trends used as a regional stability reference.",
    datasets: ["Landsat 8", "Landsat 9", "ICESat-2", "MODIS"],
  },
];

export interface SiachenFaciesBreakdown {
  fpzPct: number; // Firn / Percolation Zone
  wszPct: number; // Wet Snow Zone
  bizPct: number; // Bare Ice Zone
  dcizPct: number; // Debris-Covered Ice Zone
  totalAblationPct: number;
}

export interface HistoricalSnapshot {
  id: string;
  glacierId: string;
  date: string; // YYYY-MM-DD
  label: string; // e.g., "Jan 2017"
  year: number;
  season: "January" | "July";
  glacierAreaKm2: number;
  glacialLakeAreaKm2: number;
  meanSurfaceElevationM: number;
  massBalanceMweYr: number;
  lakeExpansion6mPct: number;
  retreatRateMPerYr: number;
  elevationThinningMPerYr: number;
  riskTier: RiskTier;
  facies: SiachenFaciesBreakdown;
  dataSources: NasaDatasetName[];
}

// 6-month interval historical records for Siachen Glacier (Jan & Jul, 2017–2026)
// Facies & mass balance trajectories aligned with 2017–2024 Siachen study baseline and 2025–2026 continuation
export const SIACHEN_HISTORICAL_RECORDS: HistoricalSnapshot[] = [
  {
    id: "siachen-2017-01",
    glacierId: "siachen",
    date: "2017-01-15",
    label: "Jan 2017",
    year: 2017,
    season: "January",
    glacierAreaKm2: 721.4,
    glacialLakeAreaKm2: 1.42,
    meanSurfaceElevationM: 5376.8,
    massBalanceMweYr: -0.92,
    lakeExpansion6mPct: 2.1,
    retreatRateMPerYr: 8.5,
    elevationThinningMPerYr: 0.48,
    riskTier: "Normal",
    facies: { fpzPct: 2.64, wszPct: 18.86, bizPct: 34.28, dcizPct: 44.23, totalAblationPct: 78.50 },
    dataSources: ["Landsat 8", "MODIS"],
  },
  {
    id: "siachen-2017-07",
    glacierId: "siachen",
    date: "2017-07-15",
    label: "Jul 2017",
    year: 2017,
    season: "July",
    glacierAreaKm2: 720.8,
    glacialLakeAreaKm2: 1.54,
    meanSurfaceElevationM: 5376.1,
    massBalanceMweYr: -0.92,
    lakeExpansion6mPct: 8.5,
    retreatRateMPerYr: 11.2,
    elevationThinningMPerYr: 0.70,
    riskTier: "Watch",
    facies: { fpzPct: 2.64, wszPct: 18.86, bizPct: 34.28, dcizPct: 44.23, totalAblationPct: 78.50 },
    dataSources: ["Landsat 8", "MODIS"],
  },
  {
    id: "siachen-2018-01",
    glacierId: "siachen",
    date: "2018-01-15",
    label: "Jan 2018",
    year: 2018,
    season: "January",
    glacierAreaKm2: 720.5,
    glacialLakeAreaKm2: 1.52,
    meanSurfaceElevationM: 5375.9,
    massBalanceMweYr: -0.58,
    lakeExpansion6mPct: 1.4,
    retreatRateMPerYr: 9.0,
    elevationThinningMPerYr: 0.45,
    riskTier: "Normal",
    facies: { fpzPct: 2.66, wszPct: 22.64, bizPct: 32.20, dcizPct: 42.50, totalAblationPct: 74.70 },
    dataSources: ["Landsat 8", "MODIS"],
  },
  {
    id: "siachen-2018-07",
    glacierId: "siachen",
    date: "2018-07-15",
    label: "Jul 2018",
    year: 2018,
    season: "July",
    glacierAreaKm2: 719.9,
    glacialLakeAreaKm2: 1.63,
    meanSurfaceElevationM: 5375.3,
    massBalanceMweYr: -0.58,
    lakeExpansion6mPct: 7.2,
    retreatRateMPerYr: 12.1,
    elevationThinningMPerYr: 0.62,
    riskTier: "Watch",
    facies: { fpzPct: 2.66, wszPct: 22.64, bizPct: 32.20, dcizPct: 42.50, totalAblationPct: 74.70 },
    dataSources: ["Landsat 8", "MODIS"],
  },
  {
    id: "siachen-2019-01",
    glacierId: "siachen",
    date: "2019-01-15",
    label: "Jan 2019",
    year: 2019,
    season: "January",
    glacierAreaKm2: 719.6,
    glacialLakeAreaKm2: 1.61,
    meanSurfaceElevationM: 5375.0,
    massBalanceMweYr: -0.04,
    lakeExpansion6mPct: 1.2,
    retreatRateMPerYr: 7.4,
    elevationThinningMPerYr: 0.35,
    riskTier: "Normal",
    facies: { fpzPct: 2.67, wszPct: 18.87, bizPct: 34.67, dcizPct: 43.79, totalAblationPct: 78.45 },
    dataSources: ["Landsat 8", "ICESat-2", "MODIS"],
  },
  {
    id: "siachen-2019-07",
    glacierId: "siachen",
    date: "2019-07-15",
    label: "Jul 2019",
    year: 2019,
    season: "July",
    glacierAreaKm2: 719.1,
    glacialLakeAreaKm2: 1.71,
    meanSurfaceElevationM: 5374.5,
    massBalanceMweYr: -0.04,
    lakeExpansion6mPct: 6.2,
    retreatRateMPerYr: 10.8,
    elevationThinningMPerYr: 0.55,
    riskTier: "Watch",
    facies: { fpzPct: 2.67, wszPct: 18.87, bizPct: 34.67, dcizPct: 43.79, totalAblationPct: 78.45 },
    dataSources: ["Landsat 8", "ICESat-2", "MODIS"],
  },
  {
    id: "siachen-2020-01",
    glacierId: "siachen",
    date: "2020-01-15",
    label: "Jan 2020",
    year: 2020,
    season: "January",
    glacierAreaKm2: 719.0,
    glacialLakeAreaKm2: 1.68,
    meanSurfaceElevationM: 5374.4,
    massBalanceMweYr: 0.12,
    lakeExpansion6mPct: 1.8,
    retreatRateMPerYr: 6.5,
    elevationThinningMPerYr: 0.22,
    riskTier: "Normal",
    facies: { fpzPct: 2.67, wszPct: 24.52, bizPct: 29.46, dcizPct: 43.35, totalAblationPct: 72.81 },
    dataSources: ["Landsat 8", "ICESat-2", "MODIS"],
  },
  {
    id: "siachen-2020-07",
    glacierId: "siachen",
    date: "2020-07-15",
    label: "Jul 2020",
    year: 2020,
    season: "July",
    glacierAreaKm2: 718.6,
    glacialLakeAreaKm2: 1.75,
    meanSurfaceElevationM: 5374.0,
    massBalanceMweYr: 0.12,
    lakeExpansion6mPct: 4.2,
    retreatRateMPerYr: 9.2,
    elevationThinningMPerYr: 0.40,
    riskTier: "Normal",
    facies: { fpzPct: 2.67, wszPct: 24.52, bizPct: 29.46, dcizPct: 43.35, totalAblationPct: 72.81 },
    dataSources: ["Landsat 8", "ICESat-2", "MODIS"],
  },
  {
    id: "siachen-2021-01",
    glacierId: "siachen",
    date: "2021-01-15",
    label: "Jan 2021",
    year: 2021,
    season: "January",
    glacierAreaKm2: 718.1,
    glacialLakeAreaKm2: 1.79,
    meanSurfaceElevationM: 5373.4,
    massBalanceMweYr: -0.68,
    lakeExpansion6mPct: 2.3,
    retreatRateMPerYr: 11.4,
    elevationThinningMPerYr: 0.68,
    riskTier: "Watch",
    facies: { fpzPct: 2.62, wszPct: 22.89, bizPct: 31.16, dcizPct: 43.32, totalAblationPct: 74.48 },
    dataSources: ["Landsat 8", "ICESat-2", "MODIS"],
  },
  {
    id: "siachen-2021-07",
    glacierId: "siachen",
    date: "2021-07-15",
    label: "Jul 2021",
    year: 2021,
    season: "July",
    glacierAreaKm2: 717.4,
    glacialLakeAreaKm2: 1.96,
    meanSurfaceElevationM: 5372.5,
    massBalanceMweYr: -0.68,
    lakeExpansion6mPct: 9.5,
    retreatRateMPerYr: 16.8,
    elevationThinningMPerYr: 0.92,
    riskTier: "Watch",
    facies: { fpzPct: 2.62, wszPct: 22.89, bizPct: 31.16, dcizPct: 43.32, totalAblationPct: 74.48 },
    dataSources: ["Landsat 8", "ICESat-2", "MODIS"],
  },
  {
    id: "siachen-2022-01",
    glacierId: "siachen",
    date: "2022-01-15",
    label: "Jan 2022",
    year: 2022,
    season: "January",
    glacierAreaKm2: 716.8,
    glacialLakeAreaKm2: 1.94,
    meanSurfaceElevationM: 5371.7,
    massBalanceMweYr: -1.16,
    lakeExpansion6mPct: 3.1,
    retreatRateMPerYr: 14.2,
    elevationThinningMPerYr: 1.05,
    riskTier: "Watch",
    facies: { fpzPct: 2.56, wszPct: 35.93, bizPct: 29.09, dcizPct: 32.42, totalAblationPct: 61.52 },
    dataSources: ["Landsat 8", "Landsat 9", "ICESat-2", "MODIS"],
  },
  {
    id: "siachen-2022-07",
    glacierId: "siachen",
    date: "2022-07-15",
    label: "Jul 2022",
    year: 2022,
    season: "July",
    glacierAreaKm2: 715.9,
    glacialLakeAreaKm2: 2.24,
    meanSurfaceElevationM: 5370.4,
    massBalanceMweYr: -1.16,
    lakeExpansion6mPct: 15.5,
    retreatRateMPerYr: 25.4,
    elevationThinningMPerYr: 1.54,
    riskTier: "Warning",
    facies: { fpzPct: 2.56, wszPct: 35.93, bizPct: 29.09, dcizPct: 32.42, totalAblationPct: 61.52 },
    dataSources: ["Landsat 8", "Landsat 9", "ICESat-2", "MODIS"],
  },
  {
    id: "siachen-2023-01",
    glacierId: "siachen",
    date: "2023-01-15",
    label: "Jan 2023",
    year: 2023,
    season: "January",
    glacierAreaKm2: 715.4,
    glacialLakeAreaKm2: 2.18,
    meanSurfaceElevationM: 5369.6,
    massBalanceMweYr: -0.82,
    lakeExpansion6mPct: 4.8,
    retreatRateMPerYr: 17.6,
    elevationThinningMPerYr: 1.15,
    riskTier: "Watch",
    facies: { fpzPct: 2.65, wszPct: 29.17, bizPct: 28.22, dcizPct: 39.96, totalAblationPct: 68.18 },
    dataSources: ["Landsat 8", "Landsat 9", "ICESat-2", "MODIS"],
  },
  {
    id: "siachen-2023-07",
    glacierId: "siachen",
    date: "2023-07-15",
    label: "Jul 2023",
    year: 2023,
    season: "July",
    glacierAreaKm2: 714.6,
    glacialLakeAreaKm2: 2.46,
    meanSurfaceElevationM: 5368.5,
    massBalanceMweYr: -0.82,
    lakeExpansion6mPct: 12.8,
    retreatRateMPerYr: 22.0,
    elevationThinningMPerYr: 1.38,
    riskTier: "Watch",
    facies: { fpzPct: 2.65, wszPct: 29.17, bizPct: 28.22, dcizPct: 39.96, totalAblationPct: 68.18 },
    dataSources: ["Landsat 8", "Landsat 9", "ICESat-2", "MODIS"],
  },
  {
    id: "siachen-2024-01",
    glacierId: "siachen",
    date: "2024-01-15",
    label: "Jan 2024",
    year: 2024,
    season: "January",
    glacierAreaKm2: 714.1,
    glacialLakeAreaKm2: 2.38,
    meanSurfaceElevationM: 5367.8,
    massBalanceMweYr: -0.64,
    lakeExpansion6mPct: 5.2,
    retreatRateMPerYr: 19.4,
    elevationThinningMPerYr: 1.24,
    riskTier: "Watch",
    facies: { fpzPct: 2.62, wszPct: 19.02, bizPct: 37.99, dcizPct: 40.37, totalAblationPct: 78.35 },
    dataSources: ["Landsat 8", "Landsat 9", "ICESat-2", "MODIS"],
  },
  {
    id: "siachen-2024-07",
    glacierId: "siachen",
    date: "2024-07-15",
    label: "Jul 2024",
    year: 2024,
    season: "July",
    glacierAreaKm2: 713.4,
    glacialLakeAreaKm2: 2.74,
    meanSurfaceElevationM: 5366.6,
    massBalanceMweYr: -0.64,
    lakeExpansion6mPct: 15.1,
    retreatRateMPerYr: 26.2,
    elevationThinningMPerYr: 1.56,
    riskTier: "Warning",
    facies: { fpzPct: 2.62, wszPct: 19.02, bizPct: 37.99, dcizPct: 40.37, totalAblationPct: 78.35 },
    dataSources: ["Landsat 8", "Landsat 9", "ICESat-2", "MODIS"],
  },
  {
    id: "siachen-2025-01",
    glacierId: "siachen",
    date: "2025-01-15",
    label: "Jan 2025",
    year: 2025,
    season: "January",
    glacierAreaKm2: 713.0,
    glacialLakeAreaKm2: 2.61,
    meanSurfaceElevationM: 5365.9,
    massBalanceMweYr: -0.89,
    lakeExpansion6mPct: 6.4,
    retreatRateMPerYr: 21.8,
    elevationThinningMPerYr: 1.42,
    riskTier: "Watch",
    facies: { fpzPct: 2.58, wszPct: 18.42, bizPct: 38.45, dcizPct: 40.55, totalAblationPct: 79.00 },
    dataSources: ["Landsat 8", "Landsat 9", "ICESat-2", "MODIS"],
  },
  {
    id: "siachen-2025-07",
    glacierId: "siachen",
    date: "2025-07-15",
    label: "Jul 2025",
    year: 2025,
    season: "July",
    glacierAreaKm2: 712.5,
    glacialLakeAreaKm2: 3.04,
    meanSurfaceElevationM: 5364.8,
    massBalanceMweYr: -0.89,
    lakeExpansion6mPct: 16.5,
    retreatRateMPerYr: 27.6,
    elevationThinningMPerYr: 1.71,
    riskTier: "Warning",
    facies: { fpzPct: 2.58, wszPct: 18.42, bizPct: 38.45, dcizPct: 40.55, totalAblationPct: 79.00 },
    dataSources: ["Landsat 8", "Landsat 9", "ICESat-2", "MODIS"],
  },
  {
    id: "siachen-2026-01",
    glacierId: "siachen",
    date: "2026-01-15",
    label: "Jan 2026",
    year: 2026,
    season: "January",
    glacierAreaKm2: 712.3,
    glacialLakeAreaKm2: 2.91,
    meanSurfaceElevationM: 5364.4,
    massBalanceMweYr: -1.04,
    lakeExpansion6mPct: 7.8,
    retreatRateMPerYr: 24.0,
    elevationThinningMPerYr: 1.60,
    riskTier: "Warning",
    facies: { fpzPct: 2.55, wszPct: 17.95, bizPct: 38.90, dcizPct: 40.60, totalAblationPct: 79.50 },
    dataSources: ["Landsat 8", "Landsat 9", "ICESat-2", "MODIS"],
  },
  {
    id: "siachen-2026-07",
    glacierId: "siachen",
    date: "2026-07-15",
    label: "Jul 2026",
    year: 2026,
    season: "July",
    glacierAreaKm2: 712.0,
    glacialLakeAreaKm2: 3.45,
    meanSurfaceElevationM: 5363.2,
    massBalanceMweYr: -1.04,
    lakeExpansion6mPct: 18.6,
    retreatRateMPerYr: 28.5,
    elevationThinningMPerYr: 1.85,
    riskTier: "Warning",
    facies: { fpzPct: 2.55, wszPct: 17.95, bizPct: 38.90, dcizPct: 40.60, totalAblationPct: 79.50 },
    dataSources: ["Landsat 8", "Landsat 9", "ICESat-2", "MODIS"],
  },
];

// Map-focused Siachen Basin sites shared by Mission Control & Surveillance Hub
export interface MonitoredSite {
  id: string;
  name: string;
  code: string;
  riskTier: RiskTier;
  coords: string;
  elevation: string;
  velocity: string;
  volume: string;
  volumeTrend: string;
  displacement: string;
  riskFactor: string;
  description: string;
  lastSync: string;
  focalPoint: { x: number; y: number };
  metrics: RiskEvaluationInput;
}

export const MONITORED_SITES: Record<string, MonitoredSite> = {
  teram_shehr: {
    id: "teram_shehr",
    name: "Teram Shehr Subglacial Basin",
    code: "GL-SIACHEN-04",
    riskTier: "Critical",
    coords: "35.480° N, 77.180° E",
    elevation: "4,780m ASL",
    velocity: "+112% surge accel",
    volume: "78.2M m³",
    volumeTrend: "+42.0% vol",
    displacement: "-2.8m (ICESat-2)",
    riskFactor: "Expert Verification Required",
    description:
      "Multiple moraine and subglacial dam integrity thresholds exceeded. Proglacial melt volume reached historical seasonal peak.",
    lastSync: "14m ago",
    focalPoint: { x: 530, y: 260 },
    metrics: {
      lakeExpansion6mPct: 42.0,
      retreatRateMPerYr: 56.2,
      elevationThinningMPerYr: 2.8,
    },
  },
  siachen_trunk: {
    id: "siachen_trunk",
    name: "Siachen Glacier (Central Trunk)",
    code: "SM-01",
    riskTier: "Warning",
    coords: "35.420° N, 77.100° E",
    elevation: "5,364m ASL",
    velocity: "0.28 m/day",
    volume: "612 km² total ice",
    volumeTrend: "+18 cm/yr drift",
    displacement: "-1.85m/yr (ICESat-2)",
    riskFactor: "Transverse shear zone",
    description:
      "Landsat 9 & ICESat-2 observations reveal accelerated crevasse widening and basal sliding across the central 22 km monitoring corridor.",
    lastSync: "28m ago",
    focalPoint: { x: 340, y: 230 },
    metrics: {
      lakeExpansion6mPct: 18.6,
      retreatRateMPerYr: 28.5,
      elevationThinningMPerYr: 1.85,
    },
  },
  saltoro_ridge: {
    id: "saltoro_ridge",
    name: "Saltoro Hanging Wall Serac",
    code: "SR-08",
    riskTier: "Warning",
    coords: "35.380° N, 76.980° E",
    elevation: "6,120m ASL",
    velocity: "+14 cm/month",
    volume: "420,000 m³ mass",
    volumeTrend: "Detachment creep",
    displacement: "Factor 1.14 Marginal",
    riskFactor: "Avalanche chute hazard",
    description:
      "Landsat 9 SWIR thermal anomaly indicates shear fracturing along hanging ice cleavage plane above the upper basin corridor.",
    lastSync: "48m ago",
    focalPoint: { x: 180, y: 210 },
    metrics: {
      lakeExpansion6mPct: 16.4,
      retreatRateMPerYr: 32.0,
      elevationThinningMPerYr: 1.9,
    },
  },
  nubra_snout: {
    id: "nubra_snout",
    name: "Nubra Valley Outflow Snout",
    code: "NB-02",
    riskTier: "Watch",
    coords: "35.180° N, 77.220° E",
    elevation: "3,620m ASL",
    velocity: "142 m³/s Q_outflow",
    volume: "Terminal moraine",
    volumeTrend: "Sediment bulk 1.65x",
    displacement: "+0.4m gauge rise",
    riskFactor: "Downstream Watch",
    description:
      "Meltwater discharge gauging and MODIS snowmelt imagery show elevated seasonal runoff into the Upper Shyok tributary basin.",
    lastSync: "1h 10m ago",
    focalPoint: { x: 320, y: 420 },
    metrics: {
      lakeExpansion6mPct: 9.8,
      retreatRateMPerYr: 14.5,
      elevationThinningMPerYr: 0.95,
    },
  },
};

export interface GlacierCatalogItem {
  id: string;
  name: string;
  code: string;
  sector:
    | "Main Siachen Trunk"
    | "Saltoro Flank"
    | "Teram Shehr"
    | "Nubra Basin"
    | "Shyok Confluence"
    | "Himalayan Reference";
  areaKm2: number;
  lengthKm: number;
  volumeKm3: number;
  elevationM: number;
  velocityCmDay: number;
  riskTier: RiskTier;
  trend: "Surging" | "Accelerating" | "Stable" | "Retreating";
  moraineStability: number; // 0 - 100%
  description: string;
  lastObservation: string;
  datasets: NasaDatasetName[];
}

export const GLACIER_CATALOG: GlacierCatalogItem[] = [
  {
    id: "siachen_main",
    name: "Siachen Glacier (Central Trunk)",
    code: "GL-SIACHEN-01",
    sector: "Main Siachen Trunk",
    areaKm2: 712,
    lengthKm: 76,
    volumeKm3: 340,
    elevationM: 5364,
    velocityCmDay: 28,
    riskTier: "Warning",
    trend: "Accelerating",
    moraineStability: 74,
    description:
      "Primary GMEWS focus: 76 km glacier trunk connecting Indira Col to Nubra terminal snout with active transverse crevasse dilation.",
    lastObservation: "28m ago (Landsat 9 / ICESat-2)",
    datasets: ["Landsat 8", "Landsat 9", "ICESat-2", "MODIS"],
  },
  {
    id: "teram_shehr",
    name: "Teram Shehr Subglacial Basin",
    code: "GL-SIACHEN-04",
    sector: "Teram Shehr",
    areaKm2: 185,
    lengthKm: 28,
    volumeKm3: 84,
    elevationM: 4780,
    velocityCmDay: 42,
    riskTier: "Critical",
    trend: "Surging",
    moraineStability: 48,
    description:
      "Major eastern tributary displaying rapid subglacial melt reservoir expansion (+42% volume) and marginal moraine dam factor.",
    lastObservation: "14m ago (Landsat 9)",
    datasets: ["Landsat 8", "Landsat 9", "ICESat-2", "MODIS"],
  },
  {
    id: "saltoro_serac",
    name: "Saltoro Hanging Wall Serac",
    code: "GL-SALTORO-09",
    sector: "Saltoro Flank",
    areaKm2: 94,
    lengthKm: 16,
    volumeKm3: 28,
    elevationM: 6120,
    velocityCmDay: 14,
    riskTier: "Warning",
    trend: "Accelerating",
    moraineStability: 42,
    description:
      "Steep hanging ice cleavage wall with 420,000 m³ mass detachment risk monitored by Landsat 9 SWIR and ICESat-2 tracks.",
    lastObservation: "48m ago (Landsat 9)",
    datasets: ["Landsat 9", "ICESat-2"],
  },
  {
    id: "bilafond_la",
    name: "Bilafond La Glacier",
    code: "GL-SALTORO-04",
    sector: "Saltoro Flank",
    areaKm2: 62,
    lengthKm: 12,
    volumeKm3: 19,
    elevationM: 5540,
    velocityCmDay: 6,
    riskTier: "Watch",
    trend: "Stable",
    moraineStability: 82,
    description:
      "Cold-ice alpine saddle glacier flanking the southwestern ridge with intact permafrost core.",
    lastObservation: "1h 12m ago (MODIS)",
    datasets: ["Landsat 8", "MODIS"],
  },
  {
    id: "lolofond",
    name: "Lolofond Tributary Glacier",
    code: "GL-SIACHEN-02",
    sector: "Main Siachen Trunk",
    areaKm2: 54,
    lengthKm: 11,
    volumeKm3: 14,
    elevationM: 5280,
    velocityCmDay: 8,
    riskTier: "Normal",
    trend: "Stable",
    moraineStability: 88,
    description:
      "Western tributary entering the middle Siachen trunk with stable supraglacial moraine cover.",
    lastObservation: "2h ago (Landsat 9)",
    datasets: ["Landsat 8", "Landsat 9"],
  },
  {
    id: "chong_kumdan",
    name: "Chong Kumdan Glacier",
    code: "GL-SHYOK-07",
    sector: "Shyok Confluence",
    areaKm2: 142,
    lengthKm: 24,
    volumeKm3: 52,
    elevationM: 4920,
    velocityCmDay: 32,
    riskTier: "Warning",
    trend: "Surging",
    moraineStability: 64,
    description:
      "Known Karakoram surge-type glacier periodically advancing into the Upper Shyok River channel.",
    lastObservation: "3h ago (Landsat 8)",
    datasets: ["Landsat 8", "Landsat 9", "MODIS"],
  },
  {
    id: "rimo_system",
    name: "Rimo Glacier System (North & Central)",
    code: "GL-SHYOK-01",
    sector: "Shyok Confluence",
    areaKm2: 286,
    lengthKm: 44,
    volumeKm3: 118,
    elevationM: 5680,
    velocityCmDay: 12,
    riskTier: "Watch",
    trend: "Stable",
    moraineStability: 78,
    description:
      "Vast ice field system draining eastward toward the Upper Shyok headwaters with cold-ice basal regime.",
    lastObservation: "3h 45m ago (ICESat-2)",
    datasets: ["ICESat-2", "MODIS"],
  },
  {
    id: "indira_col",
    name: "Indira Col Accumulation Névé",
    code: "GL-SIACHEN-00",
    sector: "Main Siachen Trunk",
    areaKm2: 96,
    lengthKm: 14,
    volumeKm3: 45,
    elevationM: 5753,
    velocityCmDay: 3,
    riskTier: "Normal",
    trend: "Stable",
    moraineStability: 96,
    description:
      "Northernmost headwall source of Siachen Glacier, cold-firn accumulation zone above 5,700 m.",
    lastObservation: "7h ago (ICESat-2)",
    datasets: ["ICESat-2", "MODIS"],
  },
  {
    id: "nubra_snout",
    name: "Nubra Valley Terminal Snout",
    code: "GL-NUBRA-01",
    sector: "Nubra Basin",
    areaKm2: 34,
    lengthKm: 7,
    volumeKm3: 8,
    elevationM: 3620,
    velocityCmDay: 18,
    riskTier: "Watch",
    trend: "Retreating",
    moraineStability: 62,
    description:
      "Terminal ablation snout discharging into the Nubra Riverbed with debris mantle and seasonal meltwater surges.",
    lastObservation: "1h 10m ago (Landsat 9)",
    datasets: ["Landsat 8", "Landsat 9", "MODIS"],
  },
  {
    id: "imja_ref",
    name: "Imja Glacier & Imja Tsho (Ref)",
    code: "GL-KHUMBU-03",
    sector: "Himalayan Reference",
    areaKm2: 35,
    lengthKm: 10,
    volumeKm3: 11,
    elevationM: 5010,
    velocityCmDay: 24,
    riskTier: "Critical",
    trend: "Retreating",
    moraineStability: 46,
    description:
      "Himalayan reference glacier in Khumbu, Nepal exhibiting rapid moraine-dammed lake growth used to calibrate NDWI alerts.",
    lastObservation: "2h 15m ago (Landsat 9)",
    datasets: ["Landsat 8", "Landsat 9", "ICESat-2", "MODIS"],
  },
  {
    id: "tsho_rolpa_ref",
    name: "Trakarding & Tsho Rolpa (Ref)",
    code: "GL-ROLWALING-02",
    sector: "Himalayan Reference",
    areaKm2: 28,
    lengthKm: 9,
    volumeKm3: 9,
    elevationM: 4580,
    velocityCmDay: 19,
    riskTier: "Warning",
    trend: "Retreating",
    moraineStability: 54,
    description:
      "Rolwaling Valley reference basin with high-volume proglacial lake monitored for moraine-core ice melt.",
    lastObservation: "4h ago (ICESat-2)",
    datasets: ["Landsat 8", "Landsat 9", "ICESat-2", "MODIS"],
  },
  {
    id: "gangotri_ref",
    name: "Gangotri Glacier (Ref)",
    code: "GL-GARHWAL-01",
    sector: "Himalayan Reference",
    areaKm2: 144,
    lengthKm: 30,
    volumeKm3: 48,
    elevationM: 4720,
    velocityCmDay: 15,
    riskTier: "Watch",
    trend: "Retreating",
    moraineStability: 72,
    description:
      "Garhwal Himalaya reference trunk glacier monitored for long-term Gaumukh snout retreat and NDSI snowline shift.",
    lastObservation: "5h ago (MODIS)",
    datasets: ["Landsat 8", "Landsat 9", "ICESat-2", "MODIS"],
  },
  {
    id: "baltoro_ref",
    name: "Baltoro Glacier (Ref)",
    code: "GL-KARAKORAM-05",
    sector: "Himalayan Reference",
    areaKm2: 524,
    lengthKm: 63,
    volumeKm3: 245,
    elevationM: 4860,
    velocityCmDay: 11,
    riskTier: "Normal",
    trend: "Stable",
    moraineStability: 89,
    description:
      "Central Karakoram reference trunk glacier providing a nominal-risk baseline for regional mass-balance comparison.",
    lastObservation: "6h ago (Landsat 8)",
    datasets: ["Landsat 8", "Landsat 9", "ICESat-2", "MODIS"],
  },
];

export interface TelemetryStreamItem {
  id: string;
  time: string;
  source: string;
  sourceType: "usgs" | "esa" | "cv" | "alert" | "harmony" | "modis";
  title: string;
  description: string;
}

export const INITIAL_TELEMETRY_STREAM: TelemetryStreamItem[] = [
  {
    id: "1",
    time: "11:38",
    source: "LANDSAT 9",
    sourceType: "usgs",
    title: "Landsat 9 L2 Surface Reflectance",
    description: "NDSI/NDWI orthorectification and cloud masking complete for Path 148, Row 035 (Siachen sector).",
  },
  {
    id: "2",
    time: "11:24",
    source: "CV ENGINE",
    sourceType: "cv",
    title: "NDWI Lake Boundary Mask Generated",
    description: "Proglacial water delineation complete for Teram Shehr subglacial basin (+42.0% seasonal volume).",
  },
  {
    id: "3",
    time: "10:48",
    source: "ALERT ENGINE",
    sourceType: "alert",
    title: "Risk Rule Escalated to Critical",
    description: "Multi-indicator rule elevated Teram Shehr status to Critical — flagged for expert verification.",
  },
  {
    id: "4",
    time: "10:12",
    source: "ICESat-2",
    sourceType: "harmony",
    title: "ICESat-2 ATL06 Height Profile",
    description: "214 elevation photons aligned via NASA Harmony along Siachen Central Transect Track #0721.",
  },
  {
    id: "5",
    time: "09:44",
    source: "MODIS",
    sourceType: "modis",
    title: "MODIS MOD10A1 Regional Snow Cover",
    description: "500 m NDSI snow-cover composite updated across Eastern Karakoram and Upper Shyok catchment.",
  },
  {
    id: "6",
    time: "09:15",
    source: "LANDSAT 8",
    sourceType: "usgs",
    title: "Landsat 8 Baseline Comparison",
    description: "6-month seasonal delta (Jan vs. Jul) computed for Siachen ablation zones (BIZ & DCIZ).",
  },
];

export interface NasaGranuleRecord {
  id: string;
  title: string;
  dataset: string;
  shortName: string;
  timeStart: string;
  timeEnd: string;
  bbox: string;
  cloudCover?: number | null;
  browseUrl?: string | null;
  downloadUrl?: string | null;
  source: "live-cmr" | "cached-fallback";
}

export const CACHED_SIACHEN_NASA_GRANULES: NasaGranuleRecord[] = [
  {
    id: "G-SIACHEN-L9-20260715",
    title: "HLS.L30.T43SFU.2026196T053612.v2.0",
    dataset: "Landsat 8/9",
    shortName: "HLSL30",
    timeStart: "2026-07-15T05:36:12.000Z",
    timeEnd: "2026-07-15T05:36:36.000Z",
    bbox: "76.75,35.15,77.45,35.75",
    cloudCover: 4.2,
    browseUrl: "https://cmr.earthdata.nasa.gov/",
    downloadUrl: "https://search.earthdata.nasa.gov/search",
    source: "cached-fallback",
  },
  {
    id: "G-SIACHEN-L8-20260118",
    title: "HLS.L30.T43SFU.2026018T053804.v2.0",
    dataset: "Landsat 8/9",
    shortName: "HLSL30",
    timeStart: "2026-01-18T05:38:04.000Z",
    timeEnd: "2026-01-18T05:38:28.000Z",
    bbox: "76.75,35.15,77.45,35.75",
    cloudCover: 6.8,
    browseUrl: "https://cmr.earthdata.nasa.gov/",
    downloadUrl: "https://search.earthdata.nasa.gov/search",
    source: "cached-fallback",
  },
  {
    id: "G-SIACHEN-ATL06-20260711",
    title: "ATL06_20260711221509_07210803_006_01.h5",
    dataset: "ICESat-2",
    shortName: "ATL06",
    timeStart: "2026-07-11T22:15:09.000Z",
    timeEnd: "2026-07-11T22:21:44.000Z",
    bbox: "76.75,35.15,77.45,35.75",
    cloudCover: null,
    browseUrl: "https://cmr.earthdata.nasa.gov/",
    downloadUrl: "https://nsidc.org/data/atl06",
    source: "cached-fallback",
  },
  {
    id: "G-SIACHEN-MODIS-20260714",
    title: "MOD10A1.A2026195.h24v05.061.2026197031208.hdf",
    dataset: "MODIS",
    shortName: "MOD10A1",
    timeStart: "2026-07-14T00:00:00.000Z",
    timeEnd: "2026-07-14T23:59:59.000Z",
    bbox: "76.75,35.15,77.45,35.75",
    cloudCover: 11.4,
    browseUrl: "https://cmr.earthdata.nasa.gov/",
    downloadUrl: "https://nsidc.org/data/mod10a1",
    source: "cached-fallback",
  },
];
