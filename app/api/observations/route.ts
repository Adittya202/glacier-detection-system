import { NextRequest, NextResponse } from "next/server";
import {
  GLACIER_REGIONS,
  MONITORED_SITES,
  NASA_DATA_SOURCES,
  RISK_TIER_DEFINITIONS,
  SIACHEN_HISTORICAL_RECORDS,
  evaluateRiskTier,
  type NasaDatasetName,
  type RiskTier,
} from "@/lib/gmews-data";

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;

  const glacierId = searchParams.get("glacierId") || "siachen";
  const season = searchParams.get("season"); // "January" | "July"
  const riskTier = searchParams.get("riskTier") as RiskTier | null;
  const dataset = searchParams.get("dataset") as NasaDatasetName | null;
  const startYearParam = searchParams.get("startYear");
  const endYearParam = searchParams.get("endYear");

  const startYear = startYearParam ? Number(startYearParam) : undefined;
  const endYear = endYearParam ? Number(endYearParam) : undefined;

  let historicalSnapshots = SIACHEN_HISTORICAL_RECORDS.filter((record) => {
    if (glacierId && glacierId !== "all" && record.glacierId !== glacierId) {
      return false;
    }
    if (season && (season === "January" || season === "July") && record.season !== season) {
      return false;
    }
    if (riskTier && record.riskTier !== riskTier) {
      return false;
    }
    if (dataset && !record.dataSources.includes(dataset)) {
      return false;
    }
    if (startYear !== undefined && !Number.isNaN(startYear) && record.year < startYear) {
      return false;
    }
    if (endYear !== undefined && !Number.isNaN(endYear) && record.year > endYear) {
      return false;
    }
    return true;
  });

  // Evaluate active risks dynamically from unified thresholds
  const regionEvaluations = GLACIER_REGIONS.map((region) => ({
    ...region,
    riskEvaluation: evaluateRiskTier(region.metrics),
  }));

  const siteEvaluations = Object.values(MONITORED_SITES).map((site) => ({
    ...site,
    riskEvaluation: evaluateRiskTier(site.metrics),
  }));

  const filteredSiteEvaluations = riskTier
    ? siteEvaluations.filter((site) => site.riskEvaluation.tier === riskTier)
    : siteEvaluations;

  const tierCounts: Record<RiskTier, number> = {
    Normal: 0,
    Watch: 0,
    Warning: 0,
    Critical: 0,
  };
  for (const site of siteEvaluations) {
    tierCounts[site.riskEvaluation.tier] += 1;
  }

  return NextResponse.json({
    meta: {
      system: "GMEWS",
      team: "Team Poco",
      generatedAt: new Date().toISOString(),
      filters: {
        glacierId,
        season: season || "all",
        riskTier: riskTier || "all",
        dataset: dataset || "all",
        startYear: startYear ?? null,
        endYear: endYear ?? null,
      },
    },
    summary: {
      totalHistoricalSnapshots: historicalSnapshots.length,
      latestSnapshot:
        historicalSnapshots.length > 0
          ? historicalSnapshots[historicalSnapshots.length - 1]
          : null,
      activeRiskCounts: tierCounts,
    },
    riskDefinitions: RISK_TIER_DEFINITIONS,
    dataSources: NASA_DATA_SOURCES,
    regions: regionEvaluations,
    monitoredSites: filteredSiteEvaluations,
    historicalSnapshots,
  });
}
