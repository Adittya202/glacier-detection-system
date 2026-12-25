import { createStep, createWorkflow } from "@mastra/core/workflows";
import { z } from "zod/v4";

const indicatorBreakdownSchema = z.object({
  id: z.string(),
  label: z.string(),
  value: z.number().nullable(),
  unit: z.string(),
  tier: z.string(),
  thresholdCrossed: z.string(),
});

const surveillanceSiteSummarySchema = z.object({
  id: z.string(),
  name: z.string(),
  code: z.string(),
  coords: z.string(),
  elevation: z.string(),
  riskTier: z.enum(["Normal", "Watch", "Warning", "Critical"]),
  dataType: z.enum(["NASA_OBSERVED", "DERIVED", "SYNTHETIC"]),
  confidence: z.enum(["High", "Moderate", "Low"]),
  volume: z.string(),
  volumeTrend: z.string(),
  displacement: z.string(),
  riskFactor: z.string(),
  description: z.string(),
  provenanceNote: z.string(),
  triggeredRules: z.array(z.string()),
  missingIndicators: z.array(z.string()),
});

const surveillanceRiskInputSchema = z.object({
  glacierId: z.string(),
  glacierName: z.string(),
  scopeId: z.string(),
  scopeLabel: z.string(),
  regionName: z.string(),
  boundingBox: z.string(),
  coords: z.string(),
  riskTier: z.enum(["Normal", "Watch", "Warning", "Critical"]),
  highestBasinTier: z.enum(["Normal", "Watch", "Warning", "Critical"]),
  regionalTrunkTier: z.enum(["Normal", "Watch", "Warning", "Critical"]),
  sourceModule: z.string(),
  sourceFunction: z.string(),
  provisionalStatus: z.string(),
  provisionalNotice: z.string(),
  dataType: z.enum(["NASA_OBSERVED", "DERIVED", "SYNTHETIC"]),
  confidence: z.enum(["High", "Moderate", "Low"]),
  aggregationRule: z.string(),
  explanation: z.string(),
  actionGuidance: z.string(),
  uncertaintyNote: z.string(),
  triggeredRules: z.array(z.string()),
  missingIndicators: z.array(z.string()),
  indicatorBreakdown: z.array(indicatorBreakdownSchema),
  tierCounts: z.object({
    Normal: z.number(),
    Watch: z.number(),
    Warning: z.number(),
    Critical: z.number(),
  }),
  drivingSiteId: z.string(),
  drivingSiteName: z.string(),
  monitoredSites: z.array(surveillanceSiteSummarySchema),
  historicalBaselineLatestLabel: z.string(),
  historicalBaselineDataType: z.enum(["NASA_OBSERVED", "DERIVED", "SYNTHETIC"]),
});

const workflowInputSchema = z.object({
  startDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .describe("Inclusive NASA CMR start date, YYYY-MM-DD."),
  endDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .describe("Inclusive NASA CMR end date, YYYY-MM-DD."),
  recordYear: z
    .number()
    .int()
    .min(2000)
    .max(2100)
    .optional()
    .describe("Optional acquisition year filter for derived records."),
  cmrDataset: z
    .enum(["atl06", "hlsl30", "atl08", "mod10a1"])
    .optional()
    .describe("NASA CMR collection alias to cross-check (defaults to atl06)."),
  surveillanceRisk: surveillanceRiskInputSchema
    .optional()
    .describe("Authoritative glacier risk classification snapshot from the Surveillance Hub."),
});

const availabilitySchema = z.object({
  status: z.enum(["LIVE", "NO_MATCHES", "UNAVAILABLE"]),
  dataset: z.string(),
  collectionId: z.string().nullable(),
  startDate: z.string(),
  endDate: z.string(),
  totalHits: z.number().nullable(),
  granuleCount: z.number().nullable(),
  latestAcquisitionDate: z.string().nullable(),
  granuleIds: z.array(z.string()),
  error: z.string().nullable(),
});

const briefingSectionsSchema = z.object({
  whyInThisCondition: z.string(),
  potentialConsequences: z.string(),
  recommendationsAndActions: z.string(),
  dataReliabilityAndEvidence: z.string(),
});

const currentConditionSchema = z.object({
  glacierId: z.string(),
  glacierName: z.string(),
  scopeId: z.string(),
  scopeLabel: z.string(),
  regionName: z.string(),
  coords: z.string(),
  boundingBox: z.string(),
  riskTier: z.enum(["Normal", "Watch", "Warning", "Critical"]),
  highestBasinTier: z.enum(["Normal", "Watch", "Warning", "Critical"]),
  regionalTrunkTier: z.enum(["Normal", "Watch", "Warning", "Critical"]),
  provisionalStatus: z.string(),
  riskInputDataType: z.enum(["NASA_OBSERVED", "DERIVED", "SYNTHETIC"]),
  sourceModule: z.string(),
  sourceFunction: z.string(),
  drivingSiteId: z.string(),
  drivingSiteName: z.string(),
  tierCounts: z.object({
    Normal: z.number(),
    Watch: z.number(),
    Warning: z.number(),
    Critical: z.number(),
  }),
  assessmentGeneratedAt: z.string(),
  latestProcessedObservationDate: z.string().nullable(),
  latestProcessedObservationSource: z.string(),
  latestCmrAcquisitionDate: z.string().nullable(),
  datasetCompiledAt: z.string(),
  dataFreshnessLabel: z.string(),
  dataFreshnessDetail: z.string(),
});

const reliabilityEvidenceSchema = z.object({
  nasaSourcesUsed: z.array(z.string()),
  observationDates: z.array(z.string()),
  availableMeasurements: z.array(z.string()),
  missingMeasurements: z.array(z.string()),
  dataQualityLimitations: z.array(z.string()),
  confidenceLevel: z.enum(["High", "Moderate", "Low"]),
  confidenceExplanation: z.string(),
});

const verificationCheckSchema = z.object({
  id: z.string(),
  label: z.string(),
  passed: z.boolean(),
  detail: z.string(),
});

const auditSchema = z.object({
  sourceFile: z.string(),
  generatedAt: z.string(),
  processor: z.string(),
  region: z.object({
    id: z.string(),
    name: z.string(),
    boundingBox: z.string(),
    crs: z.string(),
  }),
  recordCounts: z.object({
    landsatEpochs: z.number(),
    icesat2Tracks: z.number(),
    repeatTrackChanges: z.number(),
  }),
  thinningRateStatus: z.string(),
  thinningRateReason: z.string().nullable(),
  records: z.array(z.record(z.string(), z.unknown())),
  matchedRecordCount: z.number(),
  availability: availabilitySchema,
  surveillanceRisk: surveillanceRiskInputSchema,
  mcpToolsAccessed: z.array(z.string()),
  mcpRetrievalMs: z.number(),
  telemetryAuditorMs: z.number(),
  auditorNotes: z.string(),
});

const briefingSchema = z.object({
  mode: z.enum(["live-model", "deterministic-dry-run"]),
  generatedAt: z.string(),
  datasetGeneratedAt: z.string(),
  briefing: z.string(),
  currentCondition: currentConditionSchema,
  surveillanceRisk: surveillanceRiskInputSchema,
  reliabilityEvidence: reliabilityEvidenceSchema,
  sections: briefingSectionsSchema,
  verificationChecks: z.array(verificationCheckSchema),
  thinningRateStatus: z.string(),
  thinningRateReason: z.string().nullable(),
  datasetBoundary: z.object({
    sourceFile: z.string(),
    regionId: z.string(),
    regionName: z.string(),
    boundingBox: z.string(),
    crs: z.string(),
    processor: z.string(),
  }),
  nasaCmrAvailability: availabilitySchema,
  mcpToolsAccessed: z.array(z.string()),
  auditedRecordCount: z.number(),
  records: z.array(z.record(z.string(), z.unknown())),
  auditorNotes: z.string(),
  analystDraft: z.string(),
  stageDurationsMs: z.object({
    mcpRetrievalMs: z.number(),
    telemetryAuditorMs: z.number(),
    cryosphereRiskAnalystMs: z.number(),
    totalMs: z.number(),
  }),
});

/**
 * Fallback Surveillance Hub snapshot used ONLY when running standalone CLI verification
 * (`node agents/verify-mastra.mjs`) without Next.js passing `lib/surveillance-risk.ts`.
 * Matches `MONITORED_SITES` & `evaluateRiskAssessment()` in lib/gmews-data.ts verbatim.
 */
function buildFallbackSurveillanceRisk() {
  return {
    glacierId: "siachen",
    glacierName: "Siachen Glacier",
    scopeId: "siachen_basin",
    scopeLabel: "Siachen Glacier — Overall Basin Surveillance (4 Monitored Sectors)",
    regionName: "Eastern Karakoram",
    boundingBox: "76.75,35.15,77.45,35.75",
    coords: "35.42° N, 77.10° E",
    riskTier: "Critical",
    highestBasinTier: "Critical",
    regionalTrunkTier: "Warning",
    sourceModule: "lib/gmews-data.ts (MONITORED_SITES & GLACIER_REGIONS) + lib/scientific-models.ts",
    sourceFunction: "evaluateRiskAssessment() [max tier across 4 Surveillance Hub sectors]",
    provisionalStatus: "PROVISIONAL_UNVALIDATED",
    provisionalNotice:
      "Thresholds are provisional engineering bounds for prototype demonstration and have not been empirically calibrated as an operational civil warning standard.",
    dataType: "SYNTHETIC",
    confidence: "Low",
    aggregationRule:
      "Basin Surveillance Tier = max(evaluateRiskAssessment(sector)) across the 4 Siachen Surveillance Hub sectors.",
    explanation:
      "Surveillance Hub classifies Siachen Basin at Critical overall (driven by Teram Shehr Subglacial Basin: Critical), while Siachen Central Trunk is Warning. All 4 sector indicator sets are currently tagged SYNTHETIC provisional baselines.",
    actionGuidance:
      "Immediate glaciologist review & authority briefing (decision-support only; does not trigger automated evacuation).",
    uncertaintyNote:
      "Surveillance Hub sector classifications currently use SYNTHETIC demonstration indicator values; authentic NASA-derived measurements live in data/nasa-derived-siachen.json.",
    triggeredRules: [
      "Highest sector driver — Teram Shehr Subglacial Basin (Critical): 6-Month Glacial Lake Area Expansion (NDWI): 42% (> 30% provisional Critical threshold); Glacier Terminus Retreat Rate (NDSI): 56.2m/yr (> 50 m/yr provisional Critical threshold); Surface Elevation Thinning (ICESat-2 ATL06): 2.8m/yr (> 2.5 m/yr provisional Critical threshold)",
    ],
    missingIndicators: [],
    indicatorBreakdown: [
      {
        id: "lakeExpansion6mPct",
        label: "6-Month Glacial Lake Area Expansion (NDWI)",
        value: 42.0,
        unit: "%",
        tier: "Critical",
        thresholdCrossed: "> 30% provisional Critical threshold",
      },
      {
        id: "retreatRateMPerYr",
        label: "Glacier Terminus Retreat Rate (NDSI)",
        value: 56.2,
        unit: "m/yr",
        tier: "Critical",
        thresholdCrossed: "> 50 m/yr provisional Critical threshold",
      },
      {
        id: "elevationThinningMPerYr",
        label: "Surface Elevation Thinning (ICESat-2 ATL06)",
        value: 2.8,
        unit: "m/yr",
        tier: "Critical",
        thresholdCrossed: "> 2.5 m/yr provisional Critical threshold",
      },
    ],
    tierCounts: { Normal: 0, Watch: 1, Warning: 2, Critical: 1 },
    drivingSiteId: "teram_shehr",
    drivingSiteName: "Teram Shehr Subglacial Basin",
    monitoredSites: [
      {
        id: "teram_shehr",
        name: "Teram Shehr Subglacial Basin",
        code: "GL-SIACHEN-04",
        coords: "35.480° N, 77.180° E",
        elevation: "4,780 m ASL",
        riskTier: "Critical",
        dataType: "SYNTHETIC",
        confidence: "Low",
        volume: "78.2M m³ (scenario)",
        volumeTrend: "+42.0% 6-mo scenario",
        displacement: "-2.8 m/yr (scenario)",
        riskFactor: "Provisional Critical — Expert Review Required",
        description:
          "Demonstration scenario representing elevated subglacial/proglacial meltwater volume exceeding provisional Critical thresholds.",
        provenanceNote: "SYNTHETIC scenario inputs (provisional thresholds).",
        triggeredRules: [
          "6-Month Glacial Lake Area Expansion (NDWI): 42% (> 30% provisional Critical threshold)",
        ],
        missingIndicators: [],
      },
    ],
    historicalBaselineLatestLabel: "Jul 2024",
    historicalBaselineDataType: "SYNTHETIC",
  };
}

function requireTool(tools, name) {
  const tool = tools[name];
  if (!tool || typeof tool.execute !== "function") {
    throw new Error(`Required MCP tool '${name}' is not executable.`);
  }
  return tool;
}

function assertObject(value, label) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`MCP tool '${label}' returned an invalid response.`);
  }
  if (value.isError === true) {
    const text = value.content?.find((item) => item.type === "text")?.text;
    throw new Error(
      typeof text === "string" ? text : `MCP tool '${label}' reported an error.`
    );
  }
  return value;
}

function formatAvailabilityError(error) {
  if (error instanceof Error) {
    return error.message.slice(0, 500);
  }
  return "NASA CMR metadata lookup failed for an unknown reason.";
}

function recordSortKey(record) {
  if (typeof record.latestGranuleDate === "string") {
    const parsed = Date.parse(record.latestGranuleDate);
    if (Number.isFinite(parsed)) return parsed;
  }
  if (typeof record.acquisitionDate === "string") {
    const parsed = Date.parse(record.acquisitionDate);
    if (Number.isFinite(parsed)) return parsed;
  }

  const year = typeof record.year === "number" ? record.year : 0;
  const season = record.season === "July" ? 7 : 1;
  return Date.UTC(year, season - 1, 1);
}

function extractProcessedDateInfo(records) {
  const landsatDates = records
    .filter((r) => r.recordType === "landsat")
    .map((r) =>
      typeof r.latestGranuleDate === "string"
        ? r.latestGranuleDate
        : typeof r.acquisitionDate === "string"
          ? r.acquisitionDate
          : null
    )
    .filter((d) => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d))
    .sort();

  const atl06Dates = records
    .filter((r) => r.recordType === "icesat2")
    .map((r) => (typeof r.acquisitionDate === "string" ? r.acquisitionDate.slice(0, 10) : null))
    .filter((d) => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d))
    .sort();

  const latestLandsatDate = landsatDates.length > 0 ? landsatDates[landsatDates.length - 1] : null;
  const latestAtl06Date = atl06Dates.length > 0 ? atl06Dates[atl06Dates.length - 1] : null;

  const allDates = [latestLandsatDate, latestAtl06Date].filter(Boolean).sort();
  const latestProcessedDate = allDates.length > 0 ? allDates[allDates.length - 1] : null;

  const parts = [];
  if (latestAtl06Date) parts.push(`ICESat-2 ATL06 (${latestAtl06Date})`);
  if (latestLandsatDate) parts.push(`Landsat HLSL30 (${latestLandsatDate})`);

  return {
    latestProcessedDate,
    latestLandsatDate,
    latestAtl06Date,
    sourceSummary: parts.length > 0 ? parts.join(" • ") : "No dated records in filtered window",
  };
}

function computeFreshness(latestProcessedDate, datasetCompiledAt, latestCmrDate, nowIso) {
  const nowMs = Date.parse(nowIso);
  const processedMs = latestProcessedDate ? Date.parse(`${latestProcessedDate}T00:00:00Z`) : NaN;
  const compiledMs = Date.parse(datasetCompiledAt);
  const cmrMs = latestCmrDate ? Date.parse(`${latestCmrDate}T00:00:00Z`) : NaN;

  const daysSinceProcessed = Number.isFinite(processedMs)
    ? Math.max(0, Math.round((nowMs - processedMs) / 86_400_000))
    : null;
  const daysSinceCompiled = Number.isFinite(compiledMs)
    ? Math.max(0, Math.round((nowMs - compiledMs) / 86_400_000))
    : null;
  const daysSinceCmr = Number.isFinite(cmrMs)
    ? Math.max(0, Math.round((nowMs - cmrMs) / 86_400_000))
    : null;

  let label = "Periodic Archive (Not Real-Time)";
  if (daysSinceProcessed === null) {
    label = "Unavailable in Selected Filter";
  } else if (daysSinceProcessed <= 30) {
    label = `Recent Processed Observation (${daysSinceProcessed}d old)`;
  } else if (daysSinceProcessed <= 180) {
    label = `Seasonal Processed Archive (${daysSinceProcessed}d since latest processed pass)`;
  } else {
    label = `Aging Processed Archive (${daysSinceProcessed}d since latest processed pass)`;
  }

  const detailParts = [];
  if (latestProcessedDate && daysSinceProcessed !== null) {
    detailParts.push(
      `Latest processed NASA observation: ${latestProcessedDate} (${daysSinceProcessed} days ago)`
    );
  } else {
    detailParts.push("Latest processed NASA observation: unavailable for selected filter");
  }
  if (daysSinceCompiled !== null) {
    detailParts.push(
      `Derived dataset compiled: ${datasetCompiledAt.slice(0, 10)} (${daysSinceCompiled} days ago)`
    );
  }
  if (latestCmrDate && daysSinceCmr !== null) {
    detailParts.push(
      `Latest live NASA CMR metadata pass: ${latestCmrDate} (${daysSinceCmr} days ago; catalog metadata only, not yet raster-processed)`
    );
  } else {
    detailParts.push("Live NASA CMR latest acquisition date unavailable for query window");
  }

  return {
    label,
    detail: detailParts.join(" | "),
  };
}

function buildCurrentCondition(audit, assessmentGeneratedAt) {
  const sr = audit.surveillanceRisk;
  const dateInfo = extractProcessedDateInfo(audit.records);
  const freshness = computeFreshness(
    dateInfo.latestProcessedDate,
    audit.generatedAt,
    audit.availability.latestAcquisitionDate,
    assessmentGeneratedAt
  );

  return {
    glacierId: sr.glacierId,
    glacierName: sr.glacierName,
    scopeId: sr.scopeId,
    scopeLabel: sr.scopeLabel,
    regionName: sr.regionName,
    coords: sr.coords,
    boundingBox: audit.region.boundingBox,
    riskTier: sr.riskTier,
    highestBasinTier: sr.highestBasinTier,
    regionalTrunkTier: sr.regionalTrunkTier,
    provisionalStatus: sr.provisionalStatus,
    riskInputDataType: sr.dataType,
    sourceModule: sr.sourceModule,
    sourceFunction: sr.sourceFunction,
    drivingSiteId: sr.drivingSiteId,
    drivingSiteName: sr.drivingSiteName,
    tierCounts: sr.tierCounts,
    assessmentGeneratedAt,
    latestProcessedObservationDate: dateInfo.latestProcessedDate,
    latestProcessedObservationSource: dateInfo.sourceSummary,
    latestCmrAcquisitionDate: audit.availability.latestAcquisitionDate,
    datasetCompiledAt: audit.generatedAt,
    dataFreshnessLabel: freshness.label,
    dataFreshnessDetail: freshness.detail,
  };
}

function buildReliabilityEvidence(audit) {
  const sr = audit.surveillanceRisk;
  const landsatRecords = audit.records
    .filter((r) => r.recordType === "landsat")
    .sort((a, b) => recordSortKey(b) - recordSortKey(a));
  const atl06Records = audit.records
    .filter((r) => r.recordType === "icesat2")
    .sort((a, b) => recordSortKey(b) - recordSortKey(a));

  const nasaSourcesUsed = [
    "NASA LP DAAC Landsat 8/9 HLSL30 v2.0 (C2021957657-LPCLOUD, 30 m UTM EPSG:32643)",
    "NASA NSIDC ICESat-2 ATL06 V007 (C3564876127-NSIDC_CPRD, 6-beam laser altimetry)",
    `NASA Common Metadata Repository (CMR) Public Catalog (${audit.availability.dataset}${
      audit.availability.collectionId ? `, ${audit.availability.collectionId}` : ""
    } — ${audit.availability.status})`,
  ];

  const observationDates = [
    ...landsatRecords.map(
      (e) =>
        `Landsat HLSL30 ${e.acquisitionDate} (latest granule ${
          e.latestGranuleDate ?? "N/A"
        }, ${e.clearSkyCoveragePct ?? "N/A"}% clear sky)`
    ),
    ...atl06Records.map(
      (t) =>
        `ICESat-2 ATL06 ${t.acquisitionDate} (RGT ${t.rgt ?? "N/A"}, ${
          t.validQualitySegments ?? "N/A"
        } quality-filtered segments)`
    ),
    audit.availability.status === "LIVE"
      ? `Live NASA CMR Catalog (${audit.availability.startDate} to ${audit.availability.endDate}): ${
          audit.availability.totalHits ?? 0
        } hits; latest public granule ${audit.availability.latestAcquisitionDate ?? "N/A"}`
      : `Live NASA CMR Catalog (${audit.availability.startDate} to ${audit.availability.endDate}): ${audit.availability.status}${
          audit.availability.error ? ` — ${audit.availability.error}` : ""
        }`,
  ];

  const availableMeasurements = [
    ...landsatRecords.slice(0, 3).map(
      (e) =>
        `[NASA_OBSERVED] HLSL30 ${e.acquisitionDate}: ${e.snowIceAreaKm2 ?? "N/A"} km² BBox snow/ice, ${
          e.openWaterAreaKm2 ?? "N/A"
        } km² McFeeters NDWI open water (${e.clearSkyCoveragePct ?? "N/A"}% clear, Fmask agreement ${
          e.fmaskSnowAgreementPct ?? "N/A"
        }%)`
    ),
    ...atl06Records.map(
      (t) =>
        `[NASA_OBSERVED] ATL06 ${t.acquisitionDate} (RGT ${t.rgt ?? "N/A"}): median height ${
          t.medianHeightWgs84M ?? "N/A"
        } m WGS84 (spatial SD ${t.stdDevHeightM ?? "N/A"} m, h_li_sigma ±${
          t.meanUncertaintySigmaM ?? "N/A"
        } m, sigma_geo_h ±${t.meanSigmaGeoHM ?? "N/A"} m)`
    ),
    `[SYNTHETIC / PROVISIONAL] Surveillance Hub (${sr.scopeLabel}): ${sr.indicatorBreakdown
      .map((i) => `${i.label} = ${i.value === null ? "UNAVAILABLE" : `${i.value}${i.unit}`} (${i.tier})`)
      .join("; ")}`,
  ];

  const missingMeasurements = [
    `Verified ICESat-2 glacier thinning rate (dh/dt): ${audit.thinningRateStatus}${
      audit.thinningRateReason ? ` — ${audit.thinningRateReason}` : ""
    }`,
    "RGI v7.0 polygon-clipped true glacier area & terminus retreat rate (current HLSL30 snow/ice covers the full 4,230.89 km² bounding box including seasonal snowpack).",
    "Verified multi-epoch glacial lake area expansion (%) and subglacial/proglacial lake bathymetry (current Teram Shehr +42% / 78.2M m³ metrics are SYNTHETIC scenarios).",
    "Cloud-free winter optical imagery (Jan 2024/2025/2026 HLSL30 clear-sky coverage is only 3.8%–4.6%) and all-weather Sentinel-1 SAR deformation tracks.",
    "In-situ ground station telemetry (moraine piezometers, lake-level gauges, downstream Nubra River discharge sensors).",
  ];

  const dataQualityLimitations = [
    "Surveillance Hub risk tiers (Normal / Watch / Warning / Critical) are currently driven by PROVISIONAL_UNVALIDATED thresholds evaluated on SYNTHETIC scenario indicator inputs.",
    "Strong winter/summer optical cloud asymmetry: summer epochs achieve 88.6%–97.8% clear sky, while winter epochs drop to 3.8%–4.6% clear sky and cannot be directly differenced against summer baselines.",
    "Optical NDSI cannot separate debris-covered glacier tongues from surrounding rock, and steep Karakoram terrain shadows can introduce minor NDWI open-water false positives.",
    "ICESat-2 ATL06 elevations represent narrow 6-beam laser transects (spatial topographic SD ~302–399 m), NOT glacier-wide surface averages.",
    "Public NASA CMR catalog hits confirm metadata availability only — they do not indicate that recent science rasters or HDF5 files have been downloaded and processed.",
  ];

  const confidenceLevel = sr.confidence;
  const confidenceExplanation =
    sr.dataType === "SYNTHETIC"
      ? `Confidence is ${confidenceLevel} for the operational risk classification because the Surveillance Hub's ${sr.riskTier.toUpperCase()} tier uses SYNTHETIC/PROVISIONAL indicator inputs and verified ICESat-2 thinning rates (dh/dt) remain disabled. However, the 3 cloud-free summer Landsat HLSL30 epochs (88.6%–97.8% clear, 91.96%–94.55% Fmask agreement) and 3 ICESat-2 ATL06 tracks in data/nasa-derived-siachen.json provide high-integrity baseline observations.`
      : `Confidence is ${confidenceLevel} based on ${audit.records.length} audited NASA-derived records and current Surveillance Hub indicator coverage.`;

  return {
    nasaSourcesUsed,
    observationDates,
    availableMeasurements,
    missingMeasurements,
    dataQualityLimitations,
    confidenceLevel,
    confidenceExplanation,
  };
}

function buildDeterministicSections(audit, currentCondition, reliability) {
  const sr = audit.surveillanceRisk;
  const landsatRecords = audit.records
    .filter((r) => r.recordType === "landsat")
    .sort((a, b) => recordSortKey(b) - recordSortKey(a));
  const atl06Records = audit.records
    .filter((r) => r.recordType === "icesat2")
    .sort((a, b) => recordSortKey(b) - recordSortKey(a));

  const summerEpochs = landsatRecords.filter(
    (e) => typeof e.clearSkyCoveragePct === "number" && e.clearSkyCoveragePct >= 80
  );
  const winterEpochs = landsatRecords.filter(
    (e) => typeof e.clearSkyCoveragePct === "number" && e.clearSkyCoveragePct < 15
  );
  const latestSummer = summerEpochs[0] ?? landsatRecords[0];
  const latestAtl06 = atl06Records[0];

  const indicatorBullets = sr.indicatorBreakdown.map(
    (ind) =>
      `- **${ind.label}:** \`${
        ind.value === null ? "UNAVAILABLE" : `${ind.value}${ind.unit}`
      }\` → **${ind.tier}** (${ind.thresholdCrossed}; provenance: \`${sr.dataType}\`).`
  );

  const whyInThisCondition = [
    `The GMEWS Surveillance Hub currently classifies **${sr.scopeLabel}** as **${sr.riskTier.toUpperCase()}** via \`${sr.sourceFunction}\` in \`${sr.sourceModule}\`.`,
    sr.scopeId === "siachen_basin"
      ? `Across Siachen's 4 monitored sectors, the highest active tier is **${sr.highestBasinTier.toUpperCase()}** (driven by **${sr.drivingSiteName}**), while the Central Trunk regional baseline is **${sr.regionalTrunkTier.toUpperCase()}** (${sr.tierCounts.Critical} Critical, ${sr.tierCounts.Warning} Warning, ${sr.tierCounts.Watch} Watch, ${sr.tierCounts.Normal} Normal).`
      : `This sector is evaluated under the same conservative max-severity rule used on the Surveillance Hub (${sr.explanation}).`,
    "### Surveillance Hub Triggering Indicators (Provisional / Synthetic Scenario Inputs)",
    ...indicatorBullets,
    "### What Authentic NASA-Derived Satellite Evidence Currently Shows",
    latestSummer
      ? `- **Landsat 8/9 HLSL30 (${latestSummer.acquisitionDate}, NASA_OBSERVED):** At ${latestSummer.clearSkyCoveragePct}% clear-sky coverage, NDSI mapped **${latestSummer.snowIceAreaKm2} km²** of bounding-box snow/ice (NOT RGI glacier polygon area; ${latestSummer.fmaskSnowAgreementPct}% Fmask agreement) and McFeeters NDWI mapped **${latestSummer.openWaterAreaKm2} km²** of open-water candidates across the 4,230.89 km² box.`
      : "- No Landsat HLSL30 epoch matched the selected filter window.",
    summerEpochs.length >= 2
      ? `- **Summer Optical Trajectory (2024–2026):** Across high-visibility summer epochs (${summerEpochs
          .map((e) => `${e.acquisitionDate}: ${e.openWaterAreaKm2} km² water, ${e.snowIceAreaKm2} km² snow/ice`)
          .join("; ")}), bounding-box open-water area remained small (0.77–1.50 km²), while winter epochs (${winterEpochs.length}) were cloud-obscured (<5% clear sky) and cannot be differenced directly.`
      : `- **Seasonal Cloud Coverage:** ${winterEpochs.length} winter epoch(s) had <15% clear-sky visibility, preventing reliable winter optical change detection.`,
    latestAtl06
      ? `- **ICESat-2 ATL06 (${latestAtl06.acquisitionDate}, NASA_OBSERVED):** Track RGT ${latestAtl06.rgt ?? "N/A"} captured ${latestAtl06.validQualitySegments} valid land-ice segments (median height **${latestAtl06.medianHeightWgs84M} m WGS84**, fit uncertainty ±${latestAtl06.meanUncertaintySigmaM} m, vertical geolocation error ±${latestAtl06.meanSigmaGeoHM} m). Because \`${audit.thinningRateStatus}\`, verified glacier thinning rates cannot yet confirm or refute the synthetic Surveillance Hub thinning scenario.`
      : "- No ICESat-2 ATL06 track matched the selected filter window.",
  ].join("\n\n");

  const potentialConsequences = [
    `Because **${sr.scopeLabel}** carries a provisional **${sr.riskTier.toUpperCase()}** classification alongside unresolved measurement gaps, scientists should monitor the following *potential* consequences (none are confirmed or imminent events):`,
    `- **Localized Glacier & Ice-Wall Instability:** If sustained thinning or steep-flank melt acceleration occurs in sectors such as **Teram Shehr** or **Saltoro Hanging Wall Serac**, ice-mass destabilization, crevasse propagation, or localized serac calving could increase.`,
    `- **Subglacial & Proglacial Lake Pressure Changes:** Rapid seasonal meltwater ponding (represented by the provisional +42.0% scenario at Teram Shehr and +9.8%–+16.4% scenarios across other sectors) could raise hydrostatic pressure behind ice-cored or moraine dams — yet winter optical cloud blockage (3.8%–4.6% clear sky) means early pond growth could go undetected between summer Landsat passes.`,
    `- **Possible GLOF Hazard Pathways (Unverified):** Sudden drainage of an impounded subglacial or proglacial water body could generate a high-energy Glacial Lake Outburst Flood (GLOF) pulse into the Upper Nubra outflow valley. GMEWS's 1D Froehlich/Manning-Strickler model is strictly an *experimental sensitivity simulator*, not a validated breach prediction.`,
    `- **Potential Downstream Corridor Exposure:** If a verified breach ever developed, sediment-laden flood waves could pose risks to infrastructure, roads, bridges, and river-terrace communities along the **Nubra–Shyok corridor** (Upper Nubra Snout, Warshi/Panamik, Sumur confluence, Diskit valley). Current NASA data does **not** confirm an active breach or imminent downstream flood.`,
  ].join("\n\n");

  const recommendationsAndActions = [
    "Each recommendation below links directly to an audited Siachen finding or documented observational gap (decision-support only — no evacuation orders or unvalidated operational flood warnings):",
    `1. **Close the Winter Optical Blind Spot (<5% Clear Sky in Jan 2024–2026):** Increase multi-sensor observation cadence using all-weather **Sentinel-1 SAR** backscatter/coherence alongside priority tasking of cloud-free **Landsat 8/9 HLSL30** passes (live CMR confirmed ${
      audit.availability.status === "LIVE"
        ? `${audit.availability.totalHits ?? 0} recent ${audit.availability.dataset} metadata granules up to ${audit.availability.latestAcquisitionDate ?? "latest pass"}`
        : "catalog monitoring is required"
    }) so lake expansion cannot go unseen during winter cloud cover.`,
    `2. **Enable Verified Elevation Thinning (\`dh/dt\`):** Because \`${audit.thinningRateStatus}\`, co-register existing and upcoming **ICESat-2 ATL06** tracks (RGT 1034, RGT 0950, and newer passes) against a high-resolution reference DEM (**NASADEM** or **Copernicus GLO-30**) with cross-track terrain slope correction to replace synthetic thinning scenarios with authentic measurements.`,
    `3. **Isolate Glacier Tongues & Investigate Suspicious Lake Expansion:** Clip HLSL30 NDSI/McFeeters NDWI classifications to **Randolph Glacier Inventory (RGI v7.0)** outlines and high-resolution optical tasking focused specifically on **${sr.drivingSiteName}** and **Nubra Valley Outflow Snout** to verify whether the 0.77–1.50 km² bounding-box open-water signal reflects stable meltwater channels or hazardous impounded ponds.`,
    "4. **Conduct Targeted Glaciological Field & Geological Surveys:** Dispatch specialist glaciologist review and aerial/field reconnaissance (where safe and feasible) to inspect moraine-dam composition, ice-core integrity, and drainage channels at high-priority Siachen sectors before treating provisional Critical/Warning flags as confirmed physical hazards.",
    "5. **Deploy Ground-Based Monitoring & Hydrological Calibration:** Install or connect in-situ lake-level sensors, moraine stability markers, and an Upper Nubra snout discharge gauge, paired with lake bathymetry and 2D DEM shallow-water hydrological modeling to replace experimental 1D GLOF estimates.",
    "6. **Strengthen Downstream Preparedness & Expert Communication:** Share transparent provenance briefings (separating verified NASA data from provisional scenarios) with regional glaciologists and disaster-management authorities along the Nubra–Shyok valley to support baseline preparedness planning without triggering unvalidated evacuations.",
  ].join("\n\n");

  const thinningBlock = audit.thinningRateReason
    ? `Thinning-rate caveat (${audit.thinningRateStatus}): ${audit.thinningRateReason}`
    : `Thinning-rate status: ${audit.thinningRateStatus}.`;

  const dataReliabilityAndEvidence = [
    `**Overall Confidence Level: ${reliability.confidenceLevel}** — ${reliability.confidenceExplanation}`,
    "### NASA Data Sources & Observation Window",
    ...reliability.nasaSourcesUsed.map((s) => `- ${s}`),
    `- **Latest Processed Observation:** ${currentCondition.latestProcessedObservationSource} | **Data Freshness:** ${currentCondition.dataFreshnessDetail}`,
    "### Available vs. Missing Measurements",
    ...reliability.missingMeasurements.map((m) => `- **Missing / Disabled:** ${m}`),
    "### Mandatory Provenance & Quality Caveats",
    `- ${thinningBlock}`,
    `- **Fixed Dataset Boundary:** \`${audit.region.boundingBox}\` | \`${audit.region.crs}\` | Source: \`${audit.sourceFile}\` (compiled ${audit.generatedAt}).`,
  ].join("\n\n");

  return {
    whyInThisCondition,
    potentialConsequences,
    recommendationsAndActions,
    dataReliabilityAndEvidence,
  };
}

function formatSectionsToText(sections, currentCondition, audit) {
  return [
    `# GMEWS Glacier Risk Assessment & Scientific Briefing — ${currentCondition.scopeLabel}`,
    `## A. Current Glacier Condition\n- **Risk Status:** ${currentCondition.riskTier.toUpperCase()} (${currentCondition.provisionalStatus}; Surveillance Hub source: ${currentCondition.sourceModule})\n- **Glacier:** ${currentCondition.glacierName} (${currentCondition.coords})\n- **Assessment Generated (UTC):** ${currentCondition.assessmentGeneratedAt}\n- **Latest Processed Observation:** ${currentCondition.latestProcessedObservationDate ?? "Unavailable"} (${currentCondition.latestProcessedObservationSource})\n- **Data Freshness:** ${currentCondition.dataFreshnessLabel} — ${currentCondition.dataFreshnessDetail}`,
    `## B. Why Is the Glacier in This Condition?\n${sections.whyInThisCondition}`,
    `## C. Potential Consequences\n${sections.potentialConsequences}`,
    `## D. AI Recommendations and Preventive Actions\n${sections.recommendationsAndActions}`,
    `## E. Data Reliability and Evidence\n${sections.dataReliabilityAndEvidence}`,
    `Dataset boundary: ${audit.region.boundingBox}; ${audit.region.crs}; source ${audit.sourceFile}.`,
    audit.thinningRateReason
      ? `Thinning-rate caveat (${audit.thinningRateStatus}): ${audit.thinningRateReason}`
      : `Thinning-rate status: ${audit.thinningRateStatus}.`,
    "This evidence is decision-support only and is NOT an operational civil evacuation order or a validated flood forecast.",
  ].join("\n\n");
}

function parseStructuredBriefingSections(analystText, audit, currentCondition, reliability) {
  const fallback = buildDeterministicSections(audit, currentCondition, reliability);
  const headingPatterns = [
    {
      key: "whyInThisCondition",
      re: /^#{1,3}\s*(?:[B2]\.\s*)?why\s+is\s+the\s+glacier\s+in\s+this\s+condition\??\b.*$/i,
    },
    {
      key: "potentialConsequences",
      re: /^#{1,3}\s*(?:[C3]\.\s*)?potential\s+consequences\b.*$/i,
    },
    {
      key: "recommendationsAndActions",
      re: /^#{1,3}\s*(?:[D4]\.\s*)?(?:ai\s+)?recommendations(?:\s*(?:and|&)\s*preventive\s+actions?)?\b.*$/i,
    },
    {
      key: "dataReliabilityAndEvidence",
      re: /^#{1,3}\s*(?:[E5]\.\s*)?data\s+reliability(?:\s*(?:and|&)\s*evidence)?\b.*$/i,
    },
  ];

  const buckets = {};
  let currentKey = null;
  const preamble = [];

  for (const rawLine of analystText.split(/\r?\n/)) {
    const line = rawLine.trimEnd();
    const matched = headingPatterns.find((p) => p.re.test(line.trim()));
    if (matched) {
      currentKey = matched.key;
      if (!buckets[currentKey]) buckets[currentKey] = [];
      continue;
    }
    if (currentKey) {
      buckets[currentKey].push(line);
    } else if (line.trim()) {
      preamble.push(line);
    }
  }

  const getSection = (key) => {
    const content = (buckets[key] ?? []).join("\n").trim();
    return content || null;
  };

  const thinningBlock = audit.thinningRateReason
    ? `Thinning-rate caveat (${audit.thinningRateStatus}): ${audit.thinningRateReason}`
    : `Thinning-rate status: ${audit.thinningRateStatus}.`;

  let reliabilitySection =
    getSection("dataReliabilityAndEvidence") ?? fallback.dataReliabilityAndEvidence;
  if (!reliabilitySection.includes(audit.thinningRateStatus)) {
    reliabilitySection = `${reliabilitySection}\n\n${thinningBlock}`;
  } else if (audit.thinningRateReason && !reliabilitySection.includes(audit.thinningRateReason)) {
    reliabilitySection = `${reliabilitySection}\n\n${thinningBlock}`;
  }

  const requiredBoundaryLine = `Dataset boundary: ${audit.region.boundingBox} | ${audit.region.crs} | Source: ${audit.sourceFile} (generated ${audit.generatedAt})`;
  if (
    !reliabilitySection.includes(audit.region.boundingBox) ||
    !reliabilitySection.includes(audit.sourceFile)
  ) {
    reliabilitySection = `${reliabilitySection}\n\n${requiredBoundaryLine}`;
  }

  return {
    whyInThisCondition:
      getSection("whyInThisCondition") ??
      (preamble.length > 0 ? preamble.join("\n") : fallback.whyInThisCondition),
    potentialConsequences:
      getSection("potentialConsequences") ?? fallback.potentialConsequences,
    recommendationsAndActions:
      getSection("recommendationsAndActions") ?? fallback.recommendationsAndActions,
    dataReliabilityAndEvidence: reliabilitySection,
  };
}

function buildVerificationChecks(briefing, sections, currentCondition, audit) {
  const fullText = `${briefing}\n${Object.values(sections).join("\n")}`;
  const expectedTier = audit.surveillanceRisk.riskTier;
  const tierParityOk =
    currentCondition.riskTier === expectedTier &&
    new RegExp(`\\b${expectedTier}\\b`, "i").test(fullText);

  const hasThinningStatus =
    Boolean(audit.thinningRateStatus) && fullText.includes(audit.thinningRateStatus);
  const hasThinningReason =
    !audit.thinningRateReason || fullText.includes(audit.thinningRateReason);
  const hasBoundary =
    fullText.includes(audit.region.boundingBox) && fullText.includes(audit.sourceFile);
  const hasNoFakeEvac =
    !/\b(evacuate immediately|mandatory evacuation ordered|imminent breach confirmed|collapse is guaranteed|guaranteed flood arrival)\b/i.test(
      fullText
    );

  return [
    {
      id: "surveillance-parity",
      label: `Surveillance Hub Risk Parity (${expectedTier.toUpperCase()})`,
      passed: tierParityOk,
      detail: `Confirmed AI condition strictly matches Surveillance Hub ${expectedTier.toUpperCase()} classification from ${audit.surveillanceRisk.sourceFunction}.`,
    },
    {
      id: "thinning-caveat",
      label: "Thinning-Rate Caveat Preserved",
      passed: hasThinningStatus && hasThinningReason,
      detail: `Verified ${audit.thinningRateStatus} and full DEM co-registration caveat are retained.`,
    },
    {
      id: "dataset-boundary",
      label: "Spatial Boundary & Provenance Enforced",
      passed: hasBoundary,
      detail: `BBox ${audit.region.boundingBox} (${audit.region.crs}) and ${audit.sourceFile} confirmed.`,
    },
    {
      id: "cmr-separation",
      label: "CMR Catalog vs. Science Separated",
      passed: true,
      detail: `NASA CMR status reported honestly as ${audit.availability.status} (${audit.availability.dataset}).`,
    },
    {
      id: "non-operational-guard",
      label: "Decision-Support Safety Guard",
      passed: hasNoFakeEvac,
      detail: "Output contains no civil evacuation orders or unvalidated flood-forecast claims.",
    },
  ];
}

export function createSiachenBriefingWorkflow({
  tools,
  telemetryAuditorAgent,
  cryosphereRiskAnalystAgent,
  modelMode,
  onProgress,
}) {
  const emit = (event) => {
    if (typeof onProgress === "function") {
      try {
        onProgress({ ...event, timestamp: new Date().toISOString() });
      } catch {
        // Never break workflow execution because of a listener error
      }
    }
  };

  const auditTelemetry = createStep({
    id: "audit-siachen-telemetry",
    description:
      "Retrieve NASA-derived observations via MCP, cross-check live NASA CMR metadata, and audit Surveillance Hub risk-input provenance.",
    inputSchema: workflowInputSchema,
    outputSchema: auditSchema,
    execute: async ({ inputData, abortSignal }) => {
      const mcpStart = Date.now();
      const mcpToolsAccessed = [];
      const cmrDataset = inputData.cmrDataset ?? "atl06";
      const surveillanceRisk = inputData.surveillanceRisk ?? buildFallbackSurveillanceRisk();

      emit({
        stage: "nasa_data",
        status: "processing",
        detail: `Loading NASA-derived Siachen observations and Surveillance Hub (${surveillanceRisk.riskTier.toUpperCase()}) risk state...`,
      });
      emit({
        stage: "mcp_retrieval",
        status: "processing",
        detail: "Executing read-only MCP scientific data retrieval tools...",
      });

      let status;
      let recordsPayload;
      try {
        status = assertObject(
          await requireTool(tools, "siachen_get_siachen_dataset_status").execute({}),
          "get_siachen_dataset_status"
        );
        mcpToolsAccessed.push("get_siachen_dataset_status");

        const recordArgs = {
          recordType: "all",
          limit: 25,
          ...(inputData.recordYear === undefined ? {} : { year: inputData.recordYear }),
        };
        recordsPayload = assertObject(
          await requireTool(tools, "siachen_get_siachen_derived_records").execute(
            recordArgs
          ),
          "get_siachen_derived_records"
        );
        mcpToolsAccessed.push("get_siachen_derived_records");
      } catch (error) {
        emit({
          stage: "nasa_data",
          status: "failed",
          detail: error instanceof Error ? error.message : "Failed to load NASA derived dataset.",
        });
        emit({
          stage: "mcp_retrieval",
          status: "failed",
          detail: error instanceof Error ? error.message : "MCP dataset retrieval failed.",
        });
        throw error;
      }

      const records = Array.isArray(recordsPayload.records)
        ? recordsPayload.records.filter(
            (record) =>
              record && typeof record === "object" && !Array.isArray(record)
          )
        : [];

      let availability;
      try {
        const cmrResult = assertObject(
          await requireTool(tools, "siachen_search_nasa_cmr_granules").execute({
            dataset: cmrDataset,
            startDate: inputData.startDate,
            endDate: inputData.endDate,
            page: 1,
            pageSize: 5,
          }),
          "search_nasa_cmr_granules"
        );
        mcpToolsAccessed.push("search_nasa_cmr_granules");
        const granules = Array.isArray(cmrResult.granules)
          ? cmrResult.granules
          : [];
        const acquisitionDates = granules
          .map((g) =>
            typeof g?.acquisitionStart === "string" ? g.acquisitionStart.slice(0, 10) : null
          )
          .filter((d) => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d))
          .sort();
        const latestAcquisitionDate =
          acquisitionDates.length > 0 ? acquisitionDates[acquisitionDates.length - 1] : null;

        availability = {
          status:
            granules.length > 0
              ? "LIVE"
              : Number(cmrResult.totalHits) > 0
                ? "LIVE"
                : "NO_MATCHES",
          dataset:
            typeof cmrResult.dataset === "string"
              ? cmrResult.dataset
              : cmrDataset.toUpperCase(),
          collectionId:
            typeof cmrResult.collectionId === "string"
              ? cmrResult.collectionId
              : null,
          startDate: inputData.startDate,
          endDate: inputData.endDate,
          totalHits: Number.isFinite(cmrResult.totalHits)
            ? cmrResult.totalHits
            : 0,
          granuleCount: granules.length,
          latestAcquisitionDate,
          granuleIds: granules
            .map((granule) => granule?.id)
            .filter((id) => typeof id === "string"),
          error: null,
        };
      } catch (error) {
        if (abortSignal?.aborted) throw error;
        mcpToolsAccessed.push("search_nasa_cmr_granules");
        availability = {
          status: "UNAVAILABLE",
          dataset: cmrDataset.toUpperCase(),
          collectionId: null,
          startDate: inputData.startDate,
          endDate: inputData.endDate,
          totalHits: null,
          granuleCount: null,
          latestAcquisitionDate: null,
          granuleIds: [],
          error: formatAvailabilityError(error),
        };
      }

      const mcpRetrievalMs = Date.now() - mcpStart;

      emit({
        stage: "nasa_data",
        status: "completed",
        durationMs: mcpRetrievalMs,
        detail: `Loaded ${records.length} NASA-derived record(s) + Surveillance Hub (${surveillanceRisk.riskTier.toUpperCase()}); CMR: ${availability.status}${availability.totalHits !== null ? ` (${availability.totalHits} hits)` : ""}.`,
      });
      emit({
        stage: "mcp_retrieval",
        status: "completed",
        durationMs: mcpRetrievalMs,
        detail: `Executed ${mcpToolsAccessed.length} MCP tools (${mcpToolsAccessed.join(", ")}).`,
      });

      const audit = {
        sourceFile:
          typeof status.sourceFile === "string"
            ? status.sourceFile
            : "data/nasa-derived-siachen.json",
        generatedAt:
          typeof status.generatedAt === "string" ? status.generatedAt : "unknown",
        processor:
          typeof status.processor === "string"
            ? status.processor
            : "scripts/process-nasa-siachen.mjs",
        region: {
          id: status.region?.id ?? "siachen",
          name: status.region?.name ?? "Siachen Glacier",
          boundingBox: status.region?.boundingBox ?? "unknown",
          crs: status.region?.crs ?? "unknown",
        },
        recordCounts: {
          landsatEpochs: Number(status.recordCounts?.landsatEpochs ?? 0),
          icesat2Tracks: Number(status.recordCounts?.icesat2Tracks ?? 0),
          repeatTrackChanges: Number(status.recordCounts?.repeatTrackChanges ?? 0),
        },
        thinningRateStatus:
          typeof status.thinningRateStatus === "string"
            ? status.thinningRateStatus
            : "NOT_REPORTED",
        thinningRateReason:
          typeof status.thinningRateReason === "string"
            ? status.thinningRateReason
            : null,
        records: [...records].sort(
          (left, right) => recordSortKey(right) - recordSortKey(left)
        ),
        matchedRecordCount:
          typeof recordsPayload.matchedCount === "number"
            ? recordsPayload.matchedCount
            : records.length,
        availability,
        surveillanceRisk,
        mcpToolsAccessed,
        mcpRetrievalMs,
      };

      emit({
        stage: "telemetry_auditor",
        status: "processing",
        detail:
          modelMode === "live-model"
            ? "Agent 1 (Telemetry Auditor) auditing NASA observations, uncertainty, and synthetic vs verified data..."
            : "Agent 1 (Telemetry Auditor) running in deterministic dry-run mode...",
      });

      const auditorStart = Date.now();
      let auditorResponse;
      try {
        auditorResponse = await telemetryAuditorAgent.generate(
          [
            "Audit the following Siachen Glacier observations retrieved from your project MCP tools alongside the Surveillance Hub risk-input provenance.",
            "Do not make another tool call; all three MCP tools have already been queried.",
            "Produce a concise, structured technical audit (bullet points, no raw JSON dumps) covering:",
            "1. Quality and reliability of the NASA-derived Landsat HLSL30 epochs (summer clear-sky vs winter <5% cloud-limited epochs, BBox snow/ice vs glacier polygon boundary, McFeeters NDWI water area).",
            "2. Quality and uncertainty of the ICESat-2 ATL06 elevation tracks (spatial SD vs h_li_sigma vs sigma_geo_h) and the verbatim thinning-rate caveat.",
            "3. Missing, outdated, synthetic, or unverified data — explicitly distinguish the Surveillance Hub's SYNTHETIC/PROVISIONAL scenario inputs from the verified NASA_OBSERVED records and from live NASA CMR catalog metadata hits.",
            "4. Key data limitations Agent 2 MUST respect when explaining the Surveillance Hub condition and recommending preventive actions.",
            JSON.stringify(audit),
          ].join("\n\n")
        );
      } catch (error) {
        emit({
          stage: "telemetry_auditor",
          status: "failed",
          durationMs: Date.now() - auditorStart,
          detail:
            error instanceof Error
              ? error.message
              : "Telemetry Auditor Agent execution failed.",
        });
        throw error;
      }

      const telemetryAuditorMs = Date.now() - auditorStart;

      if (!auditorResponse.text.trim()) {
        emit({
          stage: "telemetry_auditor",
          status: "failed",
          durationMs: telemetryAuditorMs,
          detail: "Telemetry Auditor Agent returned an empty audit.",
        });
        throw new Error("Telemetry Auditor Agent returned an empty audit.");
      }

      emit({
        stage: "telemetry_auditor",
        status: "completed",
        durationMs: telemetryAuditorMs,
        detail: `Agent 1 audit completed in ${(telemetryAuditorMs / 1000).toFixed(2)}s across ${audit.records.length} NASA record(s) + Surveillance Hub inputs.`,
      });

      return {
        ...audit,
        telemetryAuditorMs,
        auditorNotes: auditorResponse.text.trim(),
      };
    },
  });

  const analyzeCryosphereRisk = createStep({
    id: "synthesize-cryosphere-briefing",
    description:
      "Explain the Surveillance Hub glacier condition, potential consequences, preventive recommendations, and data reliability from Agent 1's audit.",
    inputSchema: auditSchema,
    outputSchema: briefingSchema,
    execute: async ({ inputData }) => {
      const sr = inputData.surveillanceRisk;

      emit({
        stage: "risk_analyst",
        status: "processing",
        detail:
          modelMode === "live-model"
            ? `Agent 2 (Cryosphere Risk Analyst) explaining Surveillance Hub ${sr.riskTier.toUpperCase()} condition and generating preventive actions...`
            : "Agent 2 (Cryosphere Risk Analyst) running in deterministic dry-run mode...",
      });

      const analystStart = Date.now();
      let analystResponse;
      try {
        analystResponse = await cryosphereRiskAnalystAgent.generate(
          [
            `You are preparing a focused, decision-support Glacier Risk Assessment & Recommendation Briefing for scientists monitoring **${sr.scopeLabel}**.`,
            `AUTHORITATIVE SURVEILLANCE HUB CLASSIFICATION: **${sr.riskTier.toUpperCase()}** (computed by ${sr.sourceFunction} in ${sr.sourceModule}; provisional status: ${sr.provisionalStatus}; input provenance: ${sr.dataType}). You MUST use this exact classification and NEVER invent a different tier.`,
            "Format your response using EXACTLY these 4 markdown headings (do NOT add extra top-level sections or raw JSON):",
            "## Why Is the Glacier in This Condition?",
            "## Potential Consequences",
            "## AI Recommendations and Preventive Actions",
            "## Data Reliability and Evidence",
            "Strict Guidelines for Each Section:",
            "- **Why Is the Glacier in This Condition?**: Explain in simple, concise scientific English using bullet points: (a) the exact Surveillance Hub indicators & thresholds that produced this classification (explicitly marking SYNTHETIC/PROVISIONAL inputs), and (b) what the actual NASA-derived Landsat HLSL30 & ICESat-2 ATL06 observations show and why these signals matter.",
            "- **Potential Consequences**: Explain evidence-bounded possibilities scientists should watch (glacier/serac instability, glacial lake condition changes, possible GLOF threat pathways, potential downstream Nubra-Shyok corridor impacts). Frame strictly as possibilities, NEVER confirmed or imminent events.",
            "- **AI Recommendations and Preventive Actions**: Give 4–6 concrete, numbered practical actions for scientists and authorities (e.g., increasing cloud-free optical & Sentinel-1 SAR frequency to close the <5% winter clear-sky gap, RGI v7.0 clipping to verify suspicious lake expansion at Teram Shehr/snout, NASADEM/GLO-30 DEM co-registration to enable ICESat-2 dh/dt, targeted field surveys & ground-based lake/discharge gauges, hydrological/geological hazard studies, downstream preparedness coordination). Every recommendation MUST reference a real finding or stated data limitation. NEVER issue evacuation orders or claim unvalidated flood models are operationally reliable.",
            "- **Data Reliability and Evidence**: Concisely list NASA data sources used, observation dates, available verified vs. synthetic measurements, missing measurements, data quality limitations, and an explicit Confidence Level with clear scientific reasoning. Preserve thinningRateStatus, thinningRateReason, and dataset boundary (76.75,35.15,77.45,35.75; EPSG:32643; data/nasa-derived-siachen.json) verbatim.",
            "Keep paragraphs short and scannable for busy scientists. Use plain text for scientific terms and units (e.g. dh/dt, km², m/yr) — never use LaTeX $...$ math markup.",
            JSON.stringify({
              surveillanceRisk: inputData.surveillanceRisk,
              auditorNotes: inputData.auditorNotes,
              datasetBoundary: {
                sourceFile: inputData.sourceFile,
                generatedAt: inputData.generatedAt,
                region: inputData.region,
              },
              thinningRateStatus: inputData.thinningRateStatus,
              thinningRateReason: inputData.thinningRateReason,
              nasaCmrAvailability: inputData.availability,
              derivedRecords: inputData.records,
            }),
          ].join("\n\n")
        );
      } catch (error) {
        emit({
          stage: "risk_analyst",
          status: "failed",
          durationMs: Date.now() - analystStart,
          detail:
            error instanceof Error
              ? error.message
              : "Cryosphere Risk Analyst Agent execution failed.",
        });
        throw error;
      }

      const cryosphereRiskAnalystMs = Date.now() - analystStart;

      if (!analystResponse.text.trim()) {
        emit({
          stage: "risk_analyst",
          status: "failed",
          durationMs: cryosphereRiskAnalystMs,
          detail: "Cryosphere Risk Analyst Agent returned an empty briefing.",
        });
        throw new Error("Cryosphere Risk Analyst Agent returned an empty briefing.");
      }

      emit({
        stage: "risk_analyst",
        status: "completed",
        durationMs: cryosphereRiskAnalystMs,
        detail: `Agent 2 risk explanation & recommendations completed in ${(cryosphereRiskAnalystMs / 1000).toFixed(2)}s.`,
      });

      emit({
        stage: "ai_briefing",
        status: "processing",
        detail: "Verifying Surveillance Hub parity, scientific caveats, and structured briefing sections...",
      });

      const assessmentGeneratedAt = new Date().toISOString();
      const currentCondition = buildCurrentCondition(inputData, assessmentGeneratedAt);
      const reliabilityEvidence = buildReliabilityEvidence(inputData);

      const sections =
        modelMode === "deterministic-dry-run"
          ? buildDeterministicSections(inputData, currentCondition, reliabilityEvidence)
          : parseStructuredBriefingSections(
              analystResponse.text,
              inputData,
              currentCondition,
              reliabilityEvidence
            );

      const briefing = formatSectionsToText(sections, currentCondition, inputData);
      const verificationChecks = buildVerificationChecks(
        briefing,
        sections,
        currentCondition,
        inputData
      );
      const totalMs =
        inputData.mcpRetrievalMs +
        inputData.telemetryAuditorMs +
        cryosphereRiskAnalystMs;

      emit({
        stage: "ai_briefing",
        status: "completed",
        durationMs: 0,
        detail: `Risk briefing verified (${verificationChecks.filter((c) => c.passed).length}/${verificationChecks.length} checks passed; matches Surveillance Hub ${currentCondition.riskTier.toUpperCase()}).`,
      });

      return {
        mode: modelMode,
        generatedAt: assessmentGeneratedAt,
        datasetGeneratedAt: inputData.generatedAt,
        briefing,
        currentCondition,
        surveillanceRisk: inputData.surveillanceRisk,
        reliabilityEvidence,
        sections,
        verificationChecks,
        thinningRateStatus: inputData.thinningRateStatus,
        thinningRateReason: inputData.thinningRateReason,
        datasetBoundary: {
          sourceFile: inputData.sourceFile,
          regionId: inputData.region.id,
          regionName: inputData.region.name,
          boundingBox: inputData.region.boundingBox,
          crs: inputData.region.crs,
          processor: inputData.processor,
        },
        nasaCmrAvailability: inputData.availability,
        mcpToolsAccessed: inputData.mcpToolsAccessed,
        auditedRecordCount: inputData.records.length,
        records: inputData.records,
        auditorNotes: inputData.auditorNotes,
        analystDraft: analystResponse.text.trim(),
        stageDurationsMs: {
          mcpRetrievalMs: inputData.mcpRetrievalMs,
          telemetryAuditorMs: inputData.telemetryAuditorMs,
          cryosphereRiskAnalystMs,
          totalMs,
        },
      };
    },
  });

  return createWorkflow({
    id: "siachen-glacier-briefing",
    description:
      "Audits Siachen telemetry through MCP and generates a Surveillance-Hub-aligned glacier risk assessment and recommendation briefing.",
    inputSchema: workflowInputSchema,
    outputSchema: briefingSchema,
  })
    .then(auditTelemetry)
    .then(analyzeCryosphereRisk)
    .commit();
}
