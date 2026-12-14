// GMEWS Scientific Computation & Risk Evaluation Library
// All formulas, assumptions, units, and provisional limitations are explicitly documented.

export type RiskTier = "Normal" | "Watch" | "Warning" | "Critical";

export type DataProvenanceType = "NASA_OBSERVED" | "DERIVED" | "SYNTHETIC";

export type RetrievalStatus =
  | "LIVE"
  | "CACHED"
  | "DERIVED"
  | "SYNTHETIC"
  | "UNAVAILABLE";

// ============================================================================
// 1. REMOTE SENSING SPECTRAL INDICES & INSTRUMENT BAND MAPPINGS
// ============================================================================

export interface InstrumentBandSpec {
  instrument: string;
  collectionId: string;
  spatialResolutionM: number;
  crs: string;
  greenBand: string;
  redBand: string;
  nirBand: string;
  swir1Band: string;
  qaMaskBand: string;
  notes: string;
}

export const INSTRUMENT_BAND_SPECS: Record<string, InstrumentBandSpec> = {
  HLSL30: {
    instrument: "Landsat 8 OLI / Landsat 9 OLI-2 (NASA HLSL30 v2.0)",
    collectionId: "C2021957657-LPCLOUD",
    spatialResolutionM: 30,
    crs: "MGRS UTM (EPSG:32643 for Siachen Zone 43N)",
    greenBand: "B03 (0.53–0.59 µm)",
    redBand: "B04 (0.64–0.67 µm)",
    nirBand: "B05 (0.85–0.88 µm)",
    swir1Band: "B06 (1.57–1.65 µm)",
    qaMaskBand: "Fmask (bit 0 cirrus, bits 1–3 cloud/adjacent/shadow, bit 4 snow/ice, bit 5 water, 255 nodata)",
    notes: "Collection-2-derived surface reflectance (scale 0.0001, offset 0, nodata -9999), BRDF-normalized, gridded to 30 m MGRS tiles.",
  },
  LANDSAT_C2_L2: {
    instrument: "USGS Landsat 8 OLI / Landsat 9 OLI-2 Collection 2 Level-2",
    collectionId: "landsat-c2-l2 (USGS / Planetary Computer STAC)",
    spatialResolutionM: 30,
    crs: "UTM (EPSG:32643 for Siachen Path 148 Row 035/036)",
    greenBand: "SR_B3 (0.53–0.59 µm)",
    redBand: "SR_B4 (0.64–0.67 µm)",
    nirBand: "SR_B5 (0.85–0.88 µm)",
    swir1Band: "SR_B6 (1.57–1.65 µm)",
    qaMaskBand: "QA_PIXEL (dilated cloud, cirrus, cloud, cloud shadow, snow, water)",
    notes: "Scale factor: reflectance = DN * 0.0000275 - 0.2.",
  },
  MODIS_TERRA: {
    instrument: "MODIS Terra (MOD10A1 V007 / MOD09GA V061)",
    collectionId: "C3835767770-NSIDC_CPRD / C2202497474-LPCLOUD",
    spatialResolutionM: 500,
    crs: "MODIS Sinusoidal Grid (Tile h24v05 for Siachen)",
    greenBand: "Band 4 (0.545–0.565 µm)",
    redBand: "Band 1 (0.620–0.670 µm)",
    nirBand: "Band 2 (0.841–0.876 µm)",
    swir1Band: "Band 6 (1.628–1.652 µm)",
    qaMaskBand: "NDSI_Snow_Cover_Basic_QA / state_1km",
    notes: "500 m pixels are suitable for regional snow-cover monitoring, not small lake boundaries.",
  },
  MODIS_AQUA: {
    instrument: "MODIS Aqua (MYD10A1 V007)",
    collectionId: "C3870558188-NSIDC_CPRD",
    spatialResolutionM: 500,
    crs: "MODIS Sinusoidal Grid (Tile h24v05 for Siachen)",
    greenBand: "Band 4 (0.545–0.565 µm)",
    redBand: "Band 1 (0.620–0.670 µm)",
    nirBand: "Band 2 (0.841–0.876 µm)",
    swir1Band: "Band 7 (2.105–2.155 µm, Band 6 detector fallback)",
    qaMaskBand: "NDSI_Snow_Cover_Basic_QA",
    notes: "Aqua MODIS Band 6 detectors degraded on orbit; MYD10A1 uses Band 7 quantitative restoration.",
  },
};

function clampIndex(v: number): number {
  return Math.max(-1, Math.min(1, v));
}

/** Normalized Difference Snow Index (Hall et al., 1995): (Green - SWIR1) / (Green + SWIR1) */
export function computeNDSI(green: number, swir1: number): number | null {
  const denom = green + swir1;
  if (!Number.isFinite(green) || !Number.isFinite(swir1) || Math.abs(denom) < 1e-9) {
    return null;
  }
  return clampIndex((green - swir1) / denom);
}

/**
 * McFeeters (1996) NDWI — used by GMEWS for open water in snow-covered glacial basins:
 * (Green - NIR) / (Green + NIR)  [HLSL30: (B03 - B05) / (B03 + B05)]
 * Preferred over MNDWI in cryosphere terrain because snow/ice has low NIR contrast vs Green,
 * whereas SWIR1 absorption causes MNDWI to confuse snow/ice with liquid water.
 */
export function computeNDWI_McFeeters(green: number, nir: number): number | null {
  const denom = green + nir;
  if (!Number.isFinite(green) || !Number.isFinite(nir) || Math.abs(denom) < 1e-9) {
    return null;
  }
  return clampIndex((green - nir) / denom);
}

/**
 * Xu (2006) Modified NDWI (MNDWI): (Green - SWIR1) / (Green + SWIR1) [HLSL30: (B03 - B06) / (B03 + B06)].
 * Provided for spectral reference only — NOT used for glacial lake masking because its formula
 * uses the exact same bands as NDSI and yields strong positive values over snow and glacier ice.
 */
export function computeMNDWI_Xu(green: number, swir1: number): number | null {
  const denom = green + swir1;
  if (!Number.isFinite(green) || !Number.isFinite(swir1) || Math.abs(denom) < 1e-9) {
    return null;
  }
  return clampIndex((green - swir1) / denom);
}

/** NIR / SWIR1 band ratio for clean glacier ice vs. debris mantle separation */
export function computeNirSwirRatio(nir: number, swir1: number): number | null {
  if (!Number.isFinite(nir) || !Number.isFinite(swir1) || swir1 <= 1e-6) {
    return null;
  }
  return nir / swir1;
}

/** Convert pixel count in an equal-area / UTM projection to km² */
export function pixelCountToAreaKm2(pixelCount: number, pixelSizeM: number): number {
  if (!Number.isFinite(pixelCount) || !Number.isFinite(pixelSizeM) || pixelCount < 0 || pixelSizeM <= 0) {
    return 0;
  }
  return (pixelCount * pixelSizeM * pixelSizeM) / 1_000_000;
}

// ============================================================================
// 2. CENTRALIZED 4-TIER RISK ASSESSMENT ENGINE (PROVISIONAL THRESHOLDS)
// ============================================================================

export interface RiskTierStyle {
  badge: string;
  badgeSolid: string;
  dot: string;
  border: string;
  borderActive: string;
  accentBar: string;
  text: string;
}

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
  styles: RiskTierStyle;
}

export const RISK_TIER_DEFINITIONS: Record<RiskTier, RiskTierDefinition> = {
  Normal: {
    tier: "Normal",
    colorName: "green",
    summary: "No provisional anomaly thresholds exceeded",
    actionGuidance: "Maintain routine semi-annual satellite metadata tracking and archive review.",
    thresholds: {
      lakeExpansion6mPct: "< 5% over 6 months (provisional)",
      retreatRateMPerYr: "< 10 m/yr terminus retreat (provisional)",
      elevationThinningMPerYr: "< 0.5 m/yr surface thinning (provisional)",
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
    summary: "Moderate environmental change observed (provisional threshold)",
    actionGuidance: "Prioritize next cloud-free Landsat/HLS pass and inspect ICESat-2 tracks.",
    thresholds: {
      lakeExpansion6mPct: "5% – 15% over 6 months (provisional)",
      retreatRateMPerYr: "10 – 25 m/yr terminus retreat (provisional)",
      elevationThinningMPerYr: "0.5 – 1.5 m/yr surface thinning (provisional)",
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
    summary: "Elevated change indicator exceeds provisional warning bound",
    actionGuidance: "Flag for cryosphere specialist review and cross-check multi-sensor imagery.",
    thresholds: {
      lakeExpansion6mPct: "15% – 30% over 6 months (provisional)",
      retreatRateMPerYr: "25 – 50 m/yr terminus retreat (provisional)",
      elevationThinningMPerYr: "1.5 – 2.5 m/yr surface thinning (provisional)",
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
    summary: "Urgent specialist verification required (provisional threshold)",
    actionGuidance:
      "Immediate glaciologist review & authority briefing (decision-support only; does not trigger automated evacuation).",
    thresholds: {
      lakeExpansion6mPct: "> 30% over 6 months (provisional)",
      retreatRateMPerYr: "> 50 m/yr terminus retreat (provisional)",
      elevationThinningMPerYr: "> 2.5 m/yr surface thinning (provisional)",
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

export interface RiskAssessmentInput {
  lakeExpansion6mPct: number | null;
  retreatRateMPerYr: number | null;
  elevationThinningMPerYr: number | null;
  dataSources?: string[];
  dataType?: DataProvenanceType;
  uncertaintyNote?: string;
}

export interface IndicatorEvaluation {
  id: "lakeExpansion6mPct" | "retreatRateMPerYr" | "elevationThinningMPerYr";
  label: string;
  value: number | null;
  unit: string;
  tier: RiskTier | "UNAVAILABLE";
  thresholdCrossed: string;
}

export interface RiskAssessmentResult {
  tier: RiskTier;
  insufficientEvidence: boolean;
  availableIndicatorCount: number;
  missingIndicators: string[];
  indicatorBreakdown: IndicatorEvaluation[];
  triggeredRules: string[];
  aggregationRule: string;
  provisionalStatus: "PROVISIONAL_UNVALIDATED";
  provisionalNotice: string;
  evaluationDate: string;
  dataSources: string[];
  dataType: DataProvenanceType;
  confidence: "High" | "Moderate" | "Low";
  uncertaintyNote: string;
  explanation: string;
  definition: RiskTierDefinition;
}

const TIER_RANK: Record<RiskTier, number> = {
  Normal: 0,
  Watch: 1,
  Warning: 2,
  Critical: 3,
};

function classifyScalar(
  value: number | null,
  watchMin: number,
  warningMin: number,
  criticalExclusive: number
): RiskTier | "UNAVAILABLE" {
  if (value === null || !Number.isFinite(value)) return "UNAVAILABLE";
  if (value > criticalExclusive) return "Critical";
  if (value >= warningMin) return "Warning";
  if (value >= watchMin) return "Watch";
  return "Normal";
}

/**
 * Centralized 4-tier risk evaluation with conservative worst-case aggregation across
 * non-null indicators. Missing indicators are explicitly tracked and never coerced to 0.
 */
export function evaluateRiskAssessment(input: RiskAssessmentInput): RiskAssessmentResult {
  const lakeTier = classifyScalar(input.lakeExpansion6mPct, 5, 15, 30);
  const retreatTier = classifyScalar(input.retreatRateMPerYr, 10, 25, 50);
  const thinningTier = classifyScalar(input.elevationThinningMPerYr, 0.5, 1.5, 2.5);

  const indicatorBreakdown: IndicatorEvaluation[] = [
    {
      id: "lakeExpansion6mPct",
      label: "6-Month Glacial Lake Area Expansion (NDWI)",
      value: input.lakeExpansion6mPct,
      unit: "%",
      tier: lakeTier,
      thresholdCrossed:
        lakeTier === "UNAVAILABLE"
          ? "Measurement unavailable (excluded from escalation)"
          : lakeTier === "Critical"
          ? "> 30% provisional Critical threshold"
          : lakeTier === "Warning"
          ? "15–30% provisional Warning threshold"
          : lakeTier === "Watch"
          ? "5–15% provisional Watch threshold"
          : "< 5% provisional Normal baseline",
    },
    {
      id: "retreatRateMPerYr",
      label: "Glacier Terminus Retreat Rate (NDSI)",
      value: input.retreatRateMPerYr,
      unit: "m/yr",
      tier: retreatTier,
      thresholdCrossed:
        retreatTier === "UNAVAILABLE"
          ? "Measurement unavailable (excluded from escalation)"
          : retreatTier === "Critical"
          ? "> 50 m/yr provisional Critical threshold"
          : retreatTier === "Warning"
          ? "25–50 m/yr provisional Warning threshold"
          : retreatTier === "Watch"
          ? "10–25 m/yr provisional Watch threshold"
          : "< 10 m/yr provisional Normal baseline",
    },
    {
      id: "elevationThinningMPerYr",
      label: "Surface Elevation Thinning (ICESat-2 ATL06)",
      value: input.elevationThinningMPerYr,
      unit: "m/yr",
      tier: thinningTier,
      thresholdCrossed:
        thinningTier === "UNAVAILABLE"
          ? "Measurement unavailable (excluded from escalation)"
          : thinningTier === "Critical"
          ? "> 2.5 m/yr provisional Critical threshold"
          : thinningTier === "Warning"
          ? "1.5–2.5 m/yr provisional Warning threshold"
          : thinningTier === "Watch"
          ? "0.5–1.5 m/yr provisional Watch threshold"
          : "< 0.5 m/yr provisional Normal baseline",
    },
  ];

  const available = indicatorBreakdown.filter((i) => i.tier !== "UNAVAILABLE");
  const missingIndicators = indicatorBreakdown
    .filter((i) => i.tier === "UNAVAILABLE")
    .map((i) => i.label);

  const insufficientEvidence = available.length === 0;

  let finalTier: RiskTier = "Normal";
  for (const ind of available) {
    const t = ind.tier as RiskTier;
    if (TIER_RANK[t] > TIER_RANK[finalTier]) {
      finalTier = t;
    }
  }

  const triggeredRules = available
    .filter((ind) => ind.tier !== "Normal")
    .map((ind) => `${ind.label}: ${ind.value}${ind.unit} (${ind.thresholdCrossed})`);

  if (insufficientEvidence) {
    triggeredRules.push("Insufficient verified measurements — cannot escalate risk tier.");
  } else if (triggeredRules.length === 0) {
    triggeredRules.push("All available indicators fall within provisional Normal baselines.");
  }

  const dataType: DataProvenanceType = input.dataType ?? "SYNTHETIC";
  let confidence: "High" | "Moderate" | "Low" = "Low";
  if (dataType === "SYNTHETIC" || insufficientEvidence) {
    confidence = "Low";
  } else if (available.length === 3) {
    confidence = "High";
  } else if (available.length === 2) {
    confidence = "Moderate";
  }

  const explanation = insufficientEvidence
    ? "No valid satellite measurements are currently available for this site; risk defaults to Normal with Low confidence pending observation."
    : `Conservative worst-case aggregation across ${available.length}/3 available indicators yields ${finalTier} tier (${
        missingIndicators.length > 0 ? `${missingIndicators.length} indicator(s) missing` : "complete indicator set"
      }, provenance: ${dataType}).`;

  return {
    tier: finalTier,
    insufficientEvidence,
    availableIndicatorCount: available.length,
    missingIndicators,
    indicatorBreakdown,
    triggeredRules,
    aggregationRule:
      "Conservative max-severity aggregation: Final Tier = max(tier_i) over non-null indicators. Missing values are excluded and never treated as 0.",
    provisionalStatus: "PROVISIONAL_UNVALIDATED",
    provisionalNotice:
      "Thresholds are provisional engineering bounds for prototype demonstration and have not been empirically calibrated as an operational civil warning standard.",
    evaluationDate: new Date().toISOString(),
    dataSources: input.dataSources ?? ["Landsat 8/9 (HLSL30)", "ICESat-2 (ATL06)"],
    dataType,
    confidence,
    uncertaintyNote:
      input.uncertaintyNote ??
      (dataType === "SYNTHETIC"
        ? "Input metrics are demonstration values; authentic pixel/HDF5 processing requires NASA Earthdata Token."
        : "Subject to cloud-cover masking residual and ICESat-2 beam track spacing."),
    explanation,
    definition: RISK_TIER_DEFINITIONS[finalTier],
  };
}

// ============================================================================
// 3. EXPERIMENTAL GLOF SCENARIO SIMULATOR (FROEHLICH 2008 + MANNING-STRICKLER)
// ============================================================================

export interface GlofSimulationInputs {
  breachWidthM: number; // Average breach width B (m)
  waterHeadM: number; // Depth of water above breach invert h_w (m)
  impulseWaveM: number; // Overtopping impulse wave amplitude (m)
  reservoirStorageMillionM3: number; // Impounded lake volume V_w (10^6 m^3)
  manningN?: number; // Channel roughness n (default 0.06 for steep boulder valley)
}

export interface DownstreamChannelNode {
  id: string;
  name: string;
  code: string;
  distanceKm: number; // Approximate river chainage from breach origin (km)
  elevationM: number; // Approximate valley floor elevation (m ASL)
  channelWidthM: number; // Approximate effective valley bottom width (m)
  infra: string;
  safeReference: string;
  safeAltitudeM: number;
  x: number; // Schematic SVG coordinate (0 - 800)
  y: number; // Schematic SVG coordinate (0 - 500)
}

export interface SimulatedSettlementOutcome extends DownstreamChannelNode {
  attenuatedPeakQ: number; // m^3/s
  velocityMs: number; // m/s (Manning-Strickler)
  peakDepthM: number; // m
  arrivalMinutes: number; // minutes from breach initiation
  arrivalTimeStr: string;
  bedSlope: number; // dimensionless S
}

export interface HydrographPoint {
  timeMin: number;
  dischargeM3s: number;
}

export interface GlofSimulationResult {
  validationStatus: "EXPERIMENTAL_SCENARIO_SIMULATOR";
  isValidatedForEvacuation: false;
  peakDischargeM3s: number;
  froehlichBasePeakM3s: number;
  effectiveHeadM: number;
  breachFormationMinutes: number;
  drainedVolumeMillionM3: number;
  manningN: number;
  hydrograph: HydrographPoint[];
  settlements: SimulatedSettlementOutcome[];
  assumptions: string[];
}

export const NUBRA_CHANNEL_NODES: DownstreamChannelNode[] = [
  {
    id: "breach_origin",
    name: "Teram Shehr Moraine Threshold",
    code: "NODE-01",
    distanceKm: 0,
    elevationM: 4780,
    channelWidthM: 85,
    infra: "Subglacial / proglacial moraine threshold",
    safeReference: "Upper Nunatak Ridge",
    safeAltitudeM: 5100,
    x: 680,
    y: 65,
  },
  {
    id: "nubra_snout",
    name: "Siachen Terminal Snout Gauge",
    code: "NODE-02",
    distanceKm: 18,
    elevationM: 3620,
    channelWidthM: 120,
    infra: "Upper Nubra outflow valley",
    safeReference: "Upper Glacial Terrace",
    safeAltitudeM: 3820,
    x: 510,
    y: 150,
  },
  {
    id: "warshi_panamik",
    name: "Warshi & Panamik Corridor",
    code: "NODE-03",
    distanceKm: 44,
    elevationM: 3180,
    channelWidthM: 180,
    infra: "Upper Nubra road corridor & settlements",
    safeReference: "East Valley Escarpment",
    safeAltitudeM: 3350,
    x: 410,
    y: 240,
  },
  {
    id: "sumur_confluence",
    name: "Sumur & Nubra-Shyok Confluence",
    code: "NODE-04",
    distanceKm: 76,
    elevationM: 3090,
    channelWidthM: 260,
    infra: "Nubra-Shyok bridge & alluvial valley floor",
    safeReference: "Sumur High Bench",
    safeAltitudeM: 3250,
    x: 290,
    y: 320,
  },
  {
    id: "diskit_valley",
    name: "Diskit & Lower Shyok Reach",
    code: "NODE-05",
    distanceKm: 108,
    elevationM: 3040,
    channelWidthM: 340,
    infra: "Alluvial river terraces & agricultural lands",
    safeReference: "Diskit Upper Terrace",
    safeAltitudeM: 3200,
    x: 160,
    y: 395,
  },
];

function formatMinutesLabel(mins: number): string {
  if (mins <= 0) return "T+0m";
  const h = Math.floor(mins / 60);
  const m = Math.round(mins % 60);
  return h > 0 ? `T+${h}h ${m.toString().padStart(2, "0")}m` : `T+${m}m`;
}

/**
 * Runs an experimental 1D empirical GLOF scenario simulation combining:
 * 1) Froehlich (2008) peak discharge & breach formation time
 * 2) Dynamic volume-conserving hydrograph Q(t)
 * 3) Manning-Strickler open-channel velocity & kinematic wave routing
 *
 * DISCLAIMER: Experimental scenario simulator only. Not calibrated with 2D DEM
 * shallow-water modeling or field bathymetry; must not be used for evacuation guarantees.
 */
export function runGlofScenarioSimulation(
  inputs: GlofSimulationInputs
): GlofSimulationResult {
  const g = 9.81;
  const manningN = inputs.manningN ?? 0.06;
  const VwM3 = Math.max(1e5, inputs.reservoirStorageMillionM3 * 1_000_000);
  const effectiveHeadM = Math.max(2, inputs.waterHeadM + 0.5 * inputs.impulseWaveM);

  // Froehlich (2008) empirical peak breach discharge: Q_p = 0.6071 * V_w^0.295 * h_w^1.24
  const froehlichBasePeakM3s = 0.6071 * Math.pow(VwM3, 0.295) * Math.pow(effectiveHeadM, 1.24);

  // Scale gently by ratio of user breach width to Froehlich expected breach width B_avg = 0.27 * V_w^(1/3)
  const expectedBreachWidthM = Math.max(15, 0.27 * Math.pow(VwM3, 1 / 3));
  const widthFactor = Math.sqrt(Math.max(0.25, Math.min(2.5, inputs.breachWidthM / expectedBreachWidthM)));
  const peakDischargeM3s = Math.round(froehlichBasePeakM3s * widthFactor);

  // Froehlich (2008) breach formation time: t_f (s) = 63.2 * sqrt(V_w / (g * h_w^2))
  const tfSeconds = 63.2 * Math.sqrt(VwM3 / (g * effectiveHeadM * effectiveHeadM));
  const breachFormationMinutes = Math.max(8, Math.min(140, Math.round(tfSeconds / 60)));

  // Estimated drainable fraction (~60% of total impounded storage above breach invert)
  const drainedVolumeMillionM3 = Number((inputs.reservoirStorageMillionM3 * 0.6).toFixed(1));

  // Generate dynamic 270-minute outflow hydrograph Q(t)
  const hydrograph: HydrographPoint[] = [];
  const decayTauMin = Math.max(20, (drainedVolumeMillionM3 * 1_000_000) / Math.max(1, peakDischargeM3s * 60));
  for (let t = 0; t <= 270; t += 10) {
    let q = 0;
    if (t <= breachFormationMinutes) {
      // Smooth quadratic rise to peak at t_f
      const frac = t / breachFormationMinutes;
      q = peakDischargeM3s * Math.pow(frac, 1.6);
    } else {
      // Exponential recession conserving approximate drainage time constant
      const dt = t - breachFormationMinutes;
      q = peakDischargeM3s * Math.exp(-dt / decayTauMin);
    }
    hydrograph.push({ timeMin: t, dischargeM3s: Math.round(q) });
  }

  // Downstream Manning-Strickler propagation across Nubra-Shyok channel nodes
  let cumulativeMinutes = 0;
  const settlements: SimulatedSettlementOutcome[] = NUBRA_CHANNEL_NODES.map((node, idx) => {
    const prev = idx > 0 ? NUBRA_CHANNEL_NODES[idx - 1] : node;
    const segDistKm = Math.max(0, node.distanceKm - prev.distanceKm);
    const elevDropM = Math.max(5, prev.elevationM - node.elevationM);
    // Bed slope S = deltaZ / deltaX (clamped to realistic mountain valley bounds 0.0015 – 0.08)
    const bedSlope =
      segDistKm > 0
        ? Math.max(0.0015, Math.min(0.08, elevDropM / (segDistKm * 1000)))
        : 0.045;

    // Empirical downstream flood attenuation factor (k = 0.012 / km)
    const attenuatedPeakQ = Math.round(peakDischargeM3s * Math.exp(-0.012 * node.distanceKm));

    // Wide rectangular channel approximation for Manning-Strickler:
    // Q = (1/n) * W * h^(5/3) * S^(1/2)  =>  h = (Q * n / (W * S^(1/2)))^(3/5)
    const rawDepth = Math.pow(
      (Math.max(10, attenuatedPeakQ) * manningN) / (node.channelWidthM * Math.sqrt(bedSlope)),
      0.6
    );
    const peakDepthM = Number(Math.max(0.3, Math.min(35, rawDepth)).toFixed(1));

    // Hydraulic radius R = (W * h) / (W + 2h)
    const hydraulicRadius =
      (node.channelWidthM * peakDepthM) / (node.channelWidthM + 2 * peakDepthM);

    // Manning-Strickler flow velocity: V = (1/n) * R^(2/3) * S^(1/2)
    const velocityMs = Number(
      Math.max(
        0.5,
        Math.min(18, (1 / manningN) * Math.pow(hydraulicRadius, 2 / 3) * Math.sqrt(bedSlope))
      ).toFixed(1)
    );

    // Kinematic flood-wave celerity c ≈ 1.3 * V for segment travel time
    if (segDistKm > 0) {
      const waveCelerityMs = Math.max(0.8, 1.3 * velocityMs);
      const segMinutes = (segDistKm * 1000) / (waveCelerityMs * 60);
      cumulativeMinutes += segMinutes;
    }

    const arrivalMinutes = Math.round(cumulativeMinutes);
    return {
      ...node,
      attenuatedPeakQ,
      velocityMs,
      peakDepthM,
      arrivalMinutes,
      arrivalTimeStr: formatMinutesLabel(arrivalMinutes),
      bedSlope: Number(bedSlope.toFixed(4)),
    };
  });

  return {
    validationStatus: "EXPERIMENTAL_SCENARIO_SIMULATOR",
    isValidatedForEvacuation: false,
    peakDischargeM3s,
    froehlichBasePeakM3s: Math.round(froehlichBasePeakM3s),
    effectiveHeadM: Number(effectiveHeadM.toFixed(1)),
    breachFormationMinutes,
    drainedVolumeMillionM3,
    manningN,
    hydrograph,
    settlements,
    assumptions: [
      "Peak outflow uses Froehlich (2008) empirical regression Q_p = 0.6071 * V_w^0.295 * h_eff^1.24 with breach-width scaling.",
      "Channel velocity uses 1D Manning-Strickler V = (1/n) * R^(2/3) * S^(1/2) with n = 0.06 (steep boulder-bed glacial valley).",
      "Cross-sections assume uniform rectangular valley bottoms without 2D DEM shallow-water routing, debris bulking, or bridge constriction.",
      "Experimental scenario simulator only — outputs are sensitivity estimates and NOT validated evacuation predictions.",
    ],
  };
}
