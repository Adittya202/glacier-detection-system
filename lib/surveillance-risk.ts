// Shared Surveillance Hub Risk Classification & Glacier Registry Source
// Ensures 100% mathematical parity between Surveillance Hub (/dashboard),
// Alerts & Events (/alerts), Observations (/api/observations), and AI Intelligence Hub (/ai-intelligence).

import {
  GLACIER_REGIONS,
  MONITORED_SITES,
  RISK_TIER_DEFINITIONS,
  SIACHEN_HISTORICAL_RECORDS,
  evaluateRiskAssessment,
  type DataProvenanceType,
  type GlacierRegion,
  type MonitoredSite,
  type RiskAssessmentResult,
  type RiskTier,
} from "@/lib/gmews-data";

export type SurveillanceScopeId =
  | "siachen_basin"
  | "teram_shehr"
  | "siachen_trunk"
  | "saltoro_ridge"
  | "nubra_snout";

export interface GlacierAiSupportEntry {
  glacierId: string;
  name: string;
  region: string;
  boundingBox: string;
  crs: string;
  supportedForAi: boolean;
  hasVerifiedNasaDataset: boolean;
  datasetSourceFile: string | null;
  statusNote: string;
}

export interface SurveillanceSiteSummary {
  id: string;
  name: string;
  code: string;
  coords: string;
  elevation: string;
  riskTier: RiskTier;
  dataType: DataProvenanceType;
  confidence: "High" | "Moderate" | "Low";
  volume: string;
  volumeTrend: string;
  displacement: string;
  riskFactor: string;
  description: string;
  provenanceNote: string;
  metrics: {
    lakeExpansion6mPct: number | null;
    retreatRateMPerYr: number | null;
    elevationThinningMPerYr: number | null;
  };
  triggeredRules: string[];
  missingIndicators: string[];
  indicatorBreakdown: RiskAssessmentResult["indicatorBreakdown"];
}

export interface SurveillanceRiskSnapshot {
  glacierId: string;
  glacierName: string;
  scopeId: SurveillanceScopeId;
  scopeLabel: string;
  regionName: string;
  boundingBox: string;
  coords: string;
  riskTier: RiskTier;
  highestBasinTier: RiskTier;
  regionalTrunkTier: RiskTier;
  sourceModule: string;
  sourceFunction: string;
  provisionalStatus: "PROVISIONAL_UNVALIDATED";
  provisionalNotice: string;
  dataType: DataProvenanceType;
  confidence: "High" | "Moderate" | "Low";
  aggregationRule: string;
  explanation: string;
  actionGuidance: string;
  uncertaintyNote: string;
  triggeredRules: string[];
  missingIndicators: string[];
  indicatorBreakdown: RiskAssessmentResult["indicatorBreakdown"];
  tierCounts: Record<RiskTier, number>;
  drivingSiteId: string;
  drivingSiteName: string;
  monitoredSites: SurveillanceSiteSummary[];
  historicalBaselineLatestLabel: string;
  historicalBaselineDataType: DataProvenanceType;
}

const TIER_RANK: Record<RiskTier, number> = {
  Normal: 0,
  Watch: 1,
  Warning: 2,
  Critical: 3,
};

/**
 * Structured registry of glaciers in GMEWS.
 * Currently only Siachen Glacier has an audited NASA-derived GeoTIFF + HDF5 dataset;
 * additional glaciers can be onboarded later by attaching their own verified dataset & bbox.
 */
export const GLACIER_AI_REGISTRY: GlacierAiSupportEntry[] = GLACIER_REGIONS.map(
  (region: GlacierRegion) => {
    const isSiachen = region.id === "siachen";
    return {
      glacierId: region.id,
      name: region.name,
      region: region.region,
      boundingBox: region.bbox,
      crs: isSiachen ? "EPSG:32643 (WGS84 / UTM Zone 43N)" : "UTM (Not yet processed)",
      supportedForAi: isSiachen,
      hasVerifiedNasaDataset: isSiachen,
      datasetSourceFile: isSiachen ? "data/nasa-derived-siachen.json" : null,
      statusNote: isSiachen
        ? "Primary supported glacier with audited Landsat HLSL30 (6 epochs) and ICESat-2 ATL06 (3 tracks) plus live NASA CMR cross-check."
        : "NASA CMR metadata coverage verified, but no processed raster/HDF5 derived dataset exists yet. Not enabled for AI risk synthesis.",
    };
  }
);

export const VALID_SURVEILLANCE_SCOPES: SurveillanceScopeId[] = [
  "siachen_basin",
  "teram_shehr",
  "siachen_trunk",
  "saltoro_ridge",
  "nubra_snout",
];

function evaluateSite(site: MonitoredSite): {
  summary: SurveillanceSiteSummary;
  evaluation: RiskAssessmentResult;
} {
  const evaluation = evaluateRiskAssessment({
    lakeExpansion6mPct: site.metrics.lakeExpansion6mPct,
    retreatRateMPerYr: site.metrics.retreatRateMPerYr,
    elevationThinningMPerYr: site.metrics.elevationThinningMPerYr,
    dataType: site.dataType,
    dataSources: ["Landsat 8/9 (HLSL30)", "ICESat-2 (ATL06)"],
    uncertaintyNote: site.provenanceNote,
  });

  return {
    evaluation,
    summary: {
      id: site.id,
      name: site.name,
      code: site.code,
      coords: site.coords,
      elevation: site.elevation,
      riskTier: evaluation.tier,
      dataType: evaluation.dataType,
      confidence: evaluation.confidence,
      volume: site.volume,
      volumeTrend: site.volumeTrend,
      displacement: site.displacement,
      riskFactor: site.riskFactor,
      description: site.description,
      provenanceNote: site.provenanceNote,
      metrics: site.metrics,
      triggeredRules: evaluation.triggeredRules,
      missingIndicators: evaluation.missingIndicators,
      indicatorBreakdown: evaluation.indicatorBreakdown,
    },
  };
}

/**
 * Single authoritative source of Siachen's current risk classification for both
 * the Surveillance Hub (/dashboard) and the AI Intelligence Hub (/ai-intelligence).
 */
export function getSiachenSurveillanceRiskSnapshot(
  scopeId: SurveillanceScopeId = "siachen_basin"
): SurveillanceRiskSnapshot {
  const siachenRegion =
    GLACIER_REGIONS.find((r) => r.id === "siachen") ?? GLACIER_REGIONS[0];

  const regionalEval = evaluateRiskAssessment({
    ...siachenRegion.metrics,
    dataType: siachenRegion.dataType,
    dataSources: siachenRegion.datasets,
    uncertaintyNote:
      "Siachen regional indicator metrics in lib/gmews-data.ts are provisional SYNTHETIC demonstration baselines; authentic NASA-derived measurements live in data/nasa-derived-siachen.json.",
  });

  const evaluatedSites = Object.values(MONITORED_SITES).map(evaluateSite);
  const monitoredSites = evaluatedSites.map((item) => item.summary);

  const tierCounts: Record<RiskTier, number> = {
    Normal: 0,
    Watch: 0,
    Warning: 0,
    Critical: 0,
  };

  let highestEntry = evaluatedSites[0];
  for (const entry of evaluatedSites) {
    tierCounts[entry.evaluation.tier] += 1;
    if (TIER_RANK[entry.evaluation.tier] > TIER_RANK[highestEntry.evaluation.tier]) {
      highestEntry = entry;
    }
  }

  const latestNonUnavailableHistorical = [...SIACHEN_HISTORICAL_RECORDS]
    .reverse()
    .find((snap) => snap.retrievalStatus !== "UNAVAILABLE");

  // Specific Surveillance Hub site scope (teram_shehr, siachen_trunk, saltoro_ridge, nubra_snout)
  const matchedSite =
    scopeId === "siachen_basin"
      ? null
      : evaluatedSites.find((entry) => entry.summary.id === scopeId) ?? null;

  if (matchedSite) {
    const ev = matchedSite.evaluation;
    return {
      glacierId: "siachen",
      glacierName: "Siachen Glacier",
      scopeId,
      scopeLabel: matchedSite.summary.name,
      regionName: siachenRegion.region,
      boundingBox: siachenRegion.bbox,
      coords: matchedSite.summary.coords,
      riskTier: ev.tier,
      highestBasinTier: highestEntry.evaluation.tier,
      regionalTrunkTier: regionalEval.tier,
      sourceModule: "lib/gmews-data.ts (MONITORED_SITES) + lib/scientific-models.ts",
      sourceFunction: "evaluateRiskAssessment()",
      provisionalStatus: ev.provisionalStatus,
      provisionalNotice: ev.provisionalNotice,
      dataType: ev.dataType,
      confidence: ev.confidence,
      aggregationRule: ev.aggregationRule,
      explanation: ev.explanation,
      actionGuidance: RISK_TIER_DEFINITIONS[ev.tier].actionGuidance,
      uncertaintyNote: ev.uncertaintyNote,
      triggeredRules: ev.triggeredRules,
      missingIndicators: ev.missingIndicators,
      indicatorBreakdown: ev.indicatorBreakdown,
      tierCounts,
      drivingSiteId: matchedSite.summary.id,
      drivingSiteName: matchedSite.summary.name,
      monitoredSites,
      historicalBaselineLatestLabel: latestNonUnavailableHistorical?.label ?? "Jul 2024",
      historicalBaselineDataType: latestNonUnavailableHistorical?.dataType ?? "SYNTHETIC",
    };
  }

  // Default: Overall Siachen Glacier Basin Surveillance status (matches Surveillance Hub Highest Provisional Tier card)
  const basinEval = highestEntry.evaluation;
  return {
    glacierId: "siachen",
    glacierName: "Siachen Glacier",
    scopeId: "siachen_basin",
    scopeLabel: "Siachen Glacier — Overall Basin Surveillance (4 Monitored Sectors)",
    regionName: siachenRegion.region,
    boundingBox: siachenRegion.bbox,
    coords: siachenRegion.coords,
    riskTier: basinEval.tier,
    highestBasinTier: basinEval.tier,
    regionalTrunkTier: regionalEval.tier,
    sourceModule: "lib/gmews-data.ts (MONITORED_SITES & GLACIER_REGIONS) + lib/scientific-models.ts",
    sourceFunction: "evaluateRiskAssessment() [max tier across 4 Surveillance Hub sectors]",
    provisionalStatus: basinEval.provisionalStatus,
    provisionalNotice: basinEval.provisionalNotice,
    dataType: basinEval.dataType,
    confidence: basinEval.confidence,
    aggregationRule:
      "Basin Surveillance Tier = max(evaluateRiskAssessment(sector)) across the 4 Siachen Surveillance Hub sectors (matching the Surveillance Hub 'Highest Provisional Tier' card).",
    explanation: `Surveillance Hub classifies Siachen Basin at ${basinEval.tier} overall (driven by ${highestEntry.summary.name}: ${basinEval.tier}), while the Central Trunk regional baseline is ${regionalEval.tier}. Breakdown: ${tierCounts.Critical} Critical, ${tierCounts.Warning} Warning, ${tierCounts.Watch} Watch, ${tierCounts.Normal} Normal. All 4 sector indicator sets are currently tagged ${basinEval.dataType} (provisional unvalidated baselines).`,
    actionGuidance: RISK_TIER_DEFINITIONS[basinEval.tier].actionGuidance,
    uncertaintyNote:
      "Surveillance Hub sector classifications currently use SYNTHETIC demonstration indicator values (6-month lake expansion %, terminus retreat m/yr, thinning m/yr). Authentic NASA-derived Landsat HLSL30 & ICESat-2 ATL06 baselines are stored in data/nasa-derived-siachen.json, where thinning rate (dh/dt) remains disabled pending DEM co-registration.",
    triggeredRules: [
      `Highest sector driver — ${highestEntry.summary.name} (${basinEval.tier}): ${basinEval.triggeredRules.join("; ")}`,
      `Regional Central Trunk (Siachen Glacier — ${regionalEval.tier}): ${regionalEval.triggeredRules.join("; ")}`,
    ],
    missingIndicators: basinEval.missingIndicators,
    indicatorBreakdown: basinEval.indicatorBreakdown,
    tierCounts,
    drivingSiteId: highestEntry.summary.id,
    drivingSiteName: highestEntry.summary.name,
    monitoredSites,
    historicalBaselineLatestLabel: latestNonUnavailableHistorical?.label ?? "Jul 2024",
    historicalBaselineDataType: latestNonUnavailableHistorical?.dataType ?? "SYNTHETIC",
  };
}
