import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import {
  GLACIER_REGIONS,
  MONITORED_SITES,
  NASA_DATA_SOURCES,
  RISK_TIER_DEFINITIONS,
  SIACHEN_HISTORICAL_RECORDS,
  VERIFIED_NASA_COLLECTIONS,
  buildProvenanceObservations,
  evaluateRiskAssessment,
  type NasaDatasetName,
  type RiskTier,
} from "@/lib/gmews-data";
import type { NasaDerivedSiachenDataset } from "@/lib/nasa-derived-types";

function loadDerivedSiachenDataset(): NasaDerivedSiachenDataset | null {
  try {
    const p = path.resolve(process.cwd(), "data", "nasa-derived-siachen.json");
    if (!fs.existsSync(p)) return null;
    return JSON.parse(fs.readFileSync(p, "utf8")) as NasaDerivedSiachenDataset;
  } catch {
    return null;
  }
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;

  const glacierId = searchParams.get("glacierId") || "siachen";
  const season = searchParams.get("season");
  const riskTier = searchParams.get("riskTier") as RiskTier | null;
  const dataset = searchParams.get("dataset") as NasaDatasetName | null;
  const startYearParam = searchParams.get("startYear");
  const endYearParam = searchParams.get("endYear");

  const startYear = startYearParam ? Number(startYearParam) : undefined;
  const endYear = endYearParam ? Number(endYearParam) : undefined;

  const historicalSnapshots = SIACHEN_HISTORICAL_RECORDS.filter((record) => {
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

  const regionEvaluations = GLACIER_REGIONS.map((region) => ({
    ...region,
    riskEvaluation: evaluateRiskAssessment({
      ...region.metrics,
      dataType: region.dataType,
      dataSources: region.datasets,
    }),
  }));

  const siteEvaluations = Object.values(MONITORED_SITES).map((site) => ({
    ...site,
    riskEvaluation: evaluateRiskAssessment({
      ...site.metrics,
      dataType: site.dataType,
      dataSources: ["Landsat 8/9 (HLSL30)", "ICESat-2 (ATL06)"],
    }),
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

  const provenanceObservations = buildProvenanceObservations(glacierId);
  const nasaDerivedSiachen = loadDerivedSiachenDataset();

  return NextResponse.json({
    meta: {
      system: "GMEWS",
      team: "Team Poco",
      generatedAt: new Date().toISOString(),
      provenanceNotice: nasaDerivedSiachen
        ? "Authentic 2024–2026 Landsat HLSL30 GeoTIFF (NDSI/NDWI) & ICESat-2 ATL06 HDF5 measurements are provided in nasaDerivedSiachen. Legacy 2017–2024 presentation figures remain strictly separated as UNVERIFIED/SYNTHETIC."
        : "Historical 2017–2024 figures are preserved as UNVERIFIED/SYNTHETIC demonstration baselines; 2025–2026 processed metrics are UNAVAILABLE pending authenticated raster/HDF5 extraction. Live NASA granule metadata is served by /api/nasa-search.",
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
      availableSnapshotsCount: historicalSnapshots.filter(
        (s) => s.retrievalStatus !== "UNAVAILABLE"
      ).length,
      unavailableSnapshotsCount: historicalSnapshots.filter(
        (s) => s.retrievalStatus === "UNAVAILABLE"
      ).length,
      activeRiskCounts: tierCounts,
    },
    verifiedCollections: VERIFIED_NASA_COLLECTIONS,
    riskDefinitions: RISK_TIER_DEFINITIONS,
    dataSources: NASA_DATA_SOURCES,
    regions: regionEvaluations,
    monitoredSites: filteredSiteEvaluations,
    historicalSnapshots,
    provenanceObservations,
    nasaDerivedSiachen,
  });
}
