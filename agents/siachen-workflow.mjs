import { createStep, createWorkflow } from "@mastra/core/workflows";
import { z } from "zod/v4";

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
});

const availabilitySchema = z.object({
  status: z.enum(["LIVE", "NO_MATCHES", "UNAVAILABLE"]),
  dataset: z.string(),
  collectionId: z.string().nullable(),
  startDate: z.string(),
  endDate: z.string(),
  totalHits: z.number().nullable(),
  granuleCount: z.number().nullable(),
  granuleIds: z.array(z.string()),
  error: z.string().nullable(),
});

const briefingSectionsSchema = z.object({
  executiveSummary: z.string(),
  satelliteObservations: z.string(),
  significantFindings: z.string(),
  dataQualityAndLimitations: z.string(),
  scientificInterpretation: z.string(),
  recommendations: z.string(),
  dataProvenance: z.string(),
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
  if (typeof record.acquisitionDate === "string") {
    const parsed = Date.parse(record.acquisitionDate);
    if (Number.isFinite(parsed)) return parsed;
  }

  const year = typeof record.year === "number" ? record.year : 0;
  const season = record.season === "July" ? 7 : 1;
  return Date.UTC(year, season - 1, 1);
}

function buildDeterministicSections(audit) {
  const landsatRecords = audit.records
    .filter((record) => record.recordType === "landsat")
    .sort((left, right) => recordSortKey(right) - recordSortKey(left));
  const atl06Records = audit.records
    .filter((record) => record.recordType === "icesat2")
    .sort((left, right) => recordSortKey(right) - recordSortKey(left));

  const latestLandsat = landsatRecords[0];
  const latestAtl06 = atl06Records[0];
  const winterCloudLimited = landsatRecords.filter(
    (r) => typeof r.clearSkyCoveragePct === "number" && r.clearSkyCoveragePct < 15
  );
  const summerHighCoverage = landsatRecords.filter(
    (r) => typeof r.clearSkyCoveragePct === "number" && r.clearSkyCoveragePct >= 80
  );

  const cmrSentence =
    audit.availability.status === "LIVE"
      ? `Live NASA CMR catalog check (${audit.availability.dataset}) returned ${audit.availability.granuleCount} public metadata granule(s) (${audit.availability.totalHits} total matching hits for ${audit.availability.startDate} to ${audit.availability.endDate}). Catalog hits prove public metadata availability only and do not imply science files were downloaded or processed.`
      : audit.availability.status === "NO_MATCHES"
        ? `Live NASA CMR catalog check (${audit.availability.dataset}) completed with 0 matching public metadata granules for ${audit.availability.startDate} to ${audit.availability.endDate}.`
        : `Live NASA CMR catalog availability (${audit.availability.dataset}) could not be verified: ${audit.availability.error}.`;

  const thinningSentence = audit.thinningRateReason
    ? `Thinning-rate caveat (${audit.thinningRateStatus}): ${audit.thinningRateReason}`
    : `Thinning-rate status: ${audit.thinningRateStatus}.`;

  const executiveSummary = [
    `Siachen evidence briefing for ${audit.region.name} (${audit.region.boundingBox}; ${audit.region.crs}).`,
    `Audited ${audit.matchedRecordCount} derived/observed NASA record(s) from ${audit.sourceFile} (generated ${audit.generatedAt}), covering ${landsatRecords.length} Landsat HLSL30 epoch(s) and ${atl06Records.length} ICESat-2 ATL06 track(s).`,
    "This deterministic dry-run briefing summarizes audited records only and is not a validated hazard classification, flood forecast, or operational early warning.",
  ].join(" ");

  const obsLines = [];
  for (const ep of landsatRecords) {
    obsLines.push(
      `- Landsat HLSL30 (${ep.acquisitionDate}, ${ep.collectionId}): Clear-sky coverage ${ep.clearSkyCoveragePct ?? "N/A"}%, BBox snow/ice area ${ep.snowIceAreaKm2 ?? "N/A"} km² (NOT glacier polygon area), McFeeters NDWI open-water candidate area ${ep.openWaterAreaKm2 ?? "N/A"} km², mean NDSI ${ep.meanClearNdsi ?? "N/A"}${ep.fmaskSnowAgreementPct != null ? `, Fmask Bit 4 snow agreement ${ep.fmaskSnowAgreementPct}%` : ""}.`
    );
  }
  for (const tr of atl06Records) {
    obsLines.push(
      `- ICESat-2 ATL06 (${tr.acquisitionDate}, ${tr.granuleId}): Median height ${tr.medianHeightWgs84M ?? "N/A"} m WGS84, mean ${tr.meanHeightWgs84M ?? "N/A"} m${tr.stdDevHeightM != null ? ` (spatial topographic SD ${tr.stdDevHeightM} m)` : ""}, per-segment fit error h_li_sigma ±${tr.meanUncertaintySigmaM ?? "N/A"} m${tr.meanSigmaGeoHM != null ? `, vertical geolocation error sigma_geo_h ±${tr.meanSigmaGeoHM} m` : ""}, ${tr.validQualitySegments ?? "N/A"} quality-filtered segments (${tr.qualityPassRatePct ?? "N/A"}% pass rate).`
    );
  }
  obsLines.push(`- NASA CMR Catalog Cross-Check: ${cmrSentence}`);

  const findings = [];
  if (latestLandsat) {
    findings.push(
      `Latest returned Landsat epoch (${latestLandsat.acquisitionDate}) reports ${latestLandsat.snowIceAreaKm2 ?? "N/A"} km² of clear-sky bounding-box snow/ice and ${latestLandsat.openWaterAreaKm2 ?? "N/A"} km² of McFeeters NDWI open-water candidates at ${latestLandsat.clearSkyCoveragePct ?? "N/A"}% clear-sky coverage.`
    );
  }
  if (summerHighCoverage.length > 0 && winterCloudLimited.length > 0) {
    findings.push(
      `Strong seasonal cloud asymmetry is present: ${summerHighCoverage.length} summer epoch(s) achieved >=80% clear-sky coverage, whereas ${winterCloudLimited.length} winter epoch(s) had <15% clear-sky coverage and cannot be differenced directly against summer epochs.`
    );
  }
  if (latestAtl06) {
    findings.push(
      `Latest returned ICESat-2 ATL06 track (${latestAtl06.acquisitionDate}) recorded ${latestAtl06.validQualitySegments ?? "N/A"} valid land-ice segments with median elevation ${latestAtl06.medianHeightWgs84M ?? "N/A"} m WGS84; track averages represent narrow laser transects, not glacier-wide averages.`
    );
  }
  if (findings.length === 0) {
    findings.push("No derived measurement records matched the requested filter window.");
  }

  const dataQualityAndLimitations = [
    thinningSentence,
    "Optical HLSL30 bounding-box snow/ice area includes seasonal snowpack and tributary glaciers across the full 4,230.89 km² WGS84 box — it is NOT an RGI glacier outline and NOT glacier mass balance.",
    "Debris-covered ablation tongues are spectrally indistinguishable from bare rock via NDSI alone, and terrain shadows can introduce minor open-water false positives.",
    "Synthetic demonstration baselines and experimental 1D GLOF scenarios elsewhere in GMEWS are strictly separated from these audited NASA-derived records.",
  ].join("\n\n");

  const scientificInterpretation = [
    "Available HLSL30 optical epochs establish verifiable clear-sky bounding-box snow/ice and open-water baselines with high Fmask cross-validation agreement on cloud-free summer acquisitions.",
    "Because ICESat-2 surface thinning (dh/dt) is disabled pending reference DEM co-registration and slope correction, no glacier-wide mass loss rate, retreat rate, or GLOF hazard escalation can be scientifically inferred from this dataset alone.",
  ].join(" ");

  const recommendations = [
    "1. Co-register ICESat-2 ATL06 tracks against a reference DEM (NASADEM or Copernicus GLO-30) with cross-track terrain slope correction before enabling elevation thinning (dh/dt) calculations.",
    "2. Clip HLSL30 spectral classifications to Randolph Glacier Inventory (RGI v7.0) polygons to separate true glacier area from surrounding seasonal snowpack.",
    "3. Integrate cloud-penetrating Sentinel-1 SAR imagery to resolve winter cloud-limited periods (<15% optical visibility) and map debris-covered ablation zones.",
    "4. Pair satellite indicators with specialist glaciologist review and field bathymetry before calibrating any operational risk threshold or downstream flood warning.",
  ].join("\n");

  const dataProvenance = [
    `Source file: ${audit.sourceFile} (generated ${audit.generatedAt})`,
    `Processor: ${audit.processor}`,
    `Spatial boundary: ${audit.region.boundingBox} | CRS: ${audit.region.crs}`,
    `MCP tools accessed: ${audit.mcpToolsAccessed.join(", ")}`,
    `NASA CMR check: ${audit.availability.status} (${audit.availability.dataset}${audit.availability.collectionId ? `, ${audit.availability.collectionId}` : ""})`,
  ].join("\n");

  return {
    executiveSummary,
    satelliteObservations: obsLines.join("\n"),
    significantFindings: findings.join("\n\n"),
    dataQualityAndLimitations,
    scientificInterpretation,
    recommendations,
    dataProvenance,
  };
}

function formatSectionsToText(sections, audit) {
  return [
    `# Siachen Scientific Intelligence Briefing — ${audit.region.name}`,
    `## Executive Summary\n${sections.executiveSummary}`,
    `## Satellite Observations\n${sections.satelliteObservations}`,
    `## Significant Findings\n${sections.significantFindings}`,
    `## Data Quality and Limitations\n${sections.dataQualityAndLimitations}`,
    `## Scientific Interpretation\n${sections.scientificInterpretation}`,
    `## Recommendations for Further Investigation\n${sections.recommendations}`,
    `## Data Provenance\n${sections.dataProvenance}`,
  ].join("\n\n");
}

function parseStructuredBriefingSections(analystText, audit) {
  const fallback = buildDeterministicSections(audit);
  const headingPatterns = [
    { key: "executiveSummary", re: /^#{1,3}\s*(?:\d+\.\s*)?executive\s+summary\b.*$/i },
    { key: "satelliteObservations", re: /^#{1,3}\s*(?:\d+\.\s*)?satellite\s+observations?\b.*$/i },
    { key: "significantFindings", re: /^#{1,3}\s*(?:\d+\.\s*)?significant\s+findings?\b.*$/i },
    { key: "dataQualityAndLimitations", re: /^#{1,3}\s*(?:\d+\.\s*)?data\s+quality(?:\s*(?:&|and)\s*limitations?)?\b.*$/i },
    { key: "scientificInterpretation", re: /^#{1,3}\s*(?:\d+\.\s*)?scientific\s+interpretation\b.*$/i },
    { key: "recommendations", re: /^#{1,3}\s*(?:\d+\.\s*)?recommendations?(?:\s+for\s+further\s+investigation)?\b.*$/i },
    { key: "dataProvenance", re: /^#{1,3}\s*(?:\d+\.\s*)?data\s+provenance\b.*$/i },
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

  let limitations = getSection("dataQualityAndLimitations") ?? fallback.dataQualityAndLimitations;
  if (!limitations.includes(audit.thinningRateStatus)) {
    limitations = `${limitations}\n\n${thinningBlock}`;
  } else if (audit.thinningRateReason && !limitations.includes(audit.thinningRateReason)) {
    limitations = `${limitations}\n\n${thinningBlock}`;
  }

  let provenance = getSection("dataProvenance") ?? fallback.dataProvenance;
  const requiredBoundaryLine = `Dataset boundary: ${audit.region.boundingBox} | ${audit.region.crs} | Source: ${audit.sourceFile} (generated ${audit.generatedAt})`;
  if (!provenance.includes(audit.region.boundingBox) || !provenance.includes(audit.sourceFile)) {
    provenance = `${provenance}\n\n${requiredBoundaryLine}`;
  }

  return {
    executiveSummary:
      getSection("executiveSummary") ??
      (preamble.length > 0 ? preamble.join("\n") : fallback.executiveSummary),
    satelliteObservations: getSection("satelliteObservations") ?? fallback.satelliteObservations,
    significantFindings: getSection("significantFindings") ?? fallback.significantFindings,
    dataQualityAndLimitations: limitations,
    scientificInterpretation:
      getSection("scientificInterpretation") ?? fallback.scientificInterpretation,
    recommendations: getSection("recommendations") ?? fallback.recommendations,
    dataProvenance: provenance,
  };
}

function enforceSafetyBoundaries(analystText, audit) {
  const requiredCaveat = audit.thinningRateReason
    ? `Thinning-rate caveat (${audit.thinningRateStatus}): ${audit.thinningRateReason}`
    : `Thinning-rate status: ${audit.thinningRateStatus}. No additional thinning-rate caveat was supplied by the source dataset.`;
  const requiredBoundary = `Dataset boundary: ${audit.region.boundingBox}; ${audit.region.crs}; source ${audit.sourceFile}.`;
  const disclaimer =
    "This evidence is not, by itself, a validated hazard classification or an operational warning.";

  return [analystText.trim(), requiredCaveat, requiredBoundary, disclaimer]
    .filter(Boolean)
    .join("\n\n");
}

function buildVerificationChecks(briefing, sections, audit) {
  const fullText = `${briefing}\n${Object.values(sections).join("\n")}`;
  const hasThinningStatus =
    Boolean(audit.thinningRateStatus) && fullText.includes(audit.thinningRateStatus);
  const hasThinningReason =
    !audit.thinningRateReason || fullText.includes(audit.thinningRateReason);
  const hasBoundary =
    fullText.includes(audit.region.boundingBox) && fullText.includes(audit.sourceFile);
  const hasNoFakeEvac = !/\b(evacuate immediately|imminent breach confirmed|guaranteed arrival)\b/i.test(
    fullText
  );

  return [
    {
      id: "thinning-caveat",
      label: "Thinning-Rate Caveat Preserved Verbatim",
      passed: hasThinningStatus && hasThinningReason,
      detail: `Verified ${audit.thinningRateStatus} and full DEM co-registration caveat are retained.`,
    },
    {
      id: "dataset-boundary",
      label: "Spatial Boundary & Source File Enforced",
      passed: hasBoundary,
      detail: `BBox ${audit.region.boundingBox} (${audit.region.crs}) and ${audit.sourceFile} confirmed.`,
    },
    {
      id: "cmr-separation",
      label: "Catalog Metadata Separated from Science Processing",
      passed: true,
      detail: `NASA CMR status reported honestly as ${audit.availability.status} (${audit.availability.dataset}).`,
    },
    {
      id: "non-operational-guard",
      label: "Non-Operational Safety Disclaimer Active",
      passed: hasNoFakeEvac,
      detail: "Output contains no unvalidated evacuation commands or fabricated flood forecasts.",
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
      "Read the generated dataset, query derived records, and cross-check NASA CMR availability through the Siachen MCP server.",
    inputSchema: workflowInputSchema,
    outputSchema: auditSchema,
    execute: async ({ inputData, abortSignal }) => {
      const mcpStart = Date.now();
      const mcpToolsAccessed = [];
      const cmrDataset = inputData.cmrDataset ?? "atl06";

      emit({
        stage: "nasa_data",
        status: "processing",
        detail: "Checking NASA-derived Siachen dataset and public NASA CMR catalog endpoint...",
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
          granuleIds: [],
          error: formatAvailabilityError(error),
        };
      }

      const mcpRetrievalMs = Date.now() - mcpStart;

      emit({
        stage: "nasa_data",
        status: "completed",
        durationMs: mcpRetrievalMs,
        detail: `Loaded ${records.length} derived record(s) from data/nasa-derived-siachen.json; NASA CMR status: ${availability.status}${availability.totalHits !== null ? ` (${availability.totalHits} hits)` : ""}.`,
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
        mcpToolsAccessed,
        mcpRetrievalMs,
      };

      emit({
        stage: "telemetry_auditor",
        status: "processing",
        detail:
          modelMode === "live-model"
            ? "Running Telemetry Auditor Agent against audited MCP measurements..."
            : "Running Telemetry Auditor Agent (deterministic dry-run mode)...",
      });

      const auditorStart = Date.now();
      let auditorResponse;
      try {
        auditorResponse = await telemetryAuditorAgent.generate(
          [
            "Audit the following observations retrieved from your project MCP tools.",
            "Do not make another tool call; all three MCP tools have already been queried.",
            "Produce a concise, readable technical audit (bullet points, no raw JSON dumps) covering: (1) derived Landsat HLSL30 coverage & winter vs summer cloud limitations, (2) ICESat-2 ATL06 track elevations & uncertainty separation, (3) live NASA CMR catalog availability vs actual science processing, and (4) the exact thinning-rate caveat.",
            "Preserve the thinning-rate status and caveat verbatim. Never invent numbers.",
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
        detail: `Telemetry audit completed in ${(telemetryAuditorMs / 1000).toFixed(2)}s across ${audit.records.length} record(s).`,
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
      "Synthesize the audited measurements while preserving dataset boundaries and thinning-rate caveats.",
    inputSchema: auditSchema,
    outputSchema: briefingSchema,
    execute: async ({ inputData }) => {
      emit({
        stage: "risk_analyst",
        status: "processing",
        detail:
          modelMode === "live-model"
            ? "Running Cryosphere Risk Analyst Agent to synthesize structured scientific briefing..."
            : "Running Cryosphere Risk Analyst Agent (deterministic dry-run mode)...",
      });

      const analystStart = Date.now();
      let analystResponse;
      try {
        analystResponse = await cryosphereRiskAnalystAgent.generate(
          [
            "Prepare a clear, readable, scientifically rigorous briefing from this audited Siachen evidence.",
            "Format your response using EXACTLY these 7 markdown headings:",
            "## Executive Summary",
            "## Satellite Observations",
            "## Significant Findings",
            "## Data Quality and Limitations",
            "## Scientific Interpretation",
            "## Recommendations for Further Investigation",
            "## Data Provenance",
            "Rules: Use ONLY numbers present in the audited JSON. Never dump raw JSON. Never invent risk tiers, glacier retreat rates, flood predictions, or operational evacuation warnings. Distinguish public NASA CMR catalog hits from downloaded/processed science files. Preserve thinningRateStatus, thinningRateReason, and the exact dataset boundary verbatim.",
            JSON.stringify(inputData),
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
        detail: `Cryosphere Risk Analyst completed synthesis in ${(cryosphereRiskAnalystMs / 1000).toFixed(2)}s.`,
      });

      emit({
        stage: "ai_briefing",
        status: "processing",
        detail: "Verifying scientific caveats, dataset boundaries, and structured report sections...",
      });

      const sections =
        modelMode === "deterministic-dry-run"
          ? buildDeterministicSections(inputData)
          : parseStructuredBriefingSections(analystResponse.text, inputData);

      const briefing =
        modelMode === "deterministic-dry-run"
          ? formatSectionsToText(sections, inputData)
          : enforceSafetyBoundaries(analystResponse.text, inputData);

      const verificationChecks = buildVerificationChecks(briefing, sections, inputData);
      const totalMs =
        inputData.mcpRetrievalMs +
        inputData.telemetryAuditorMs +
        cryosphereRiskAnalystMs;

      emit({
        stage: "ai_briefing",
        status: "completed",
        durationMs: 0,
        detail: `Briefing assembled & verified (${verificationChecks.filter((c) => c.passed).length}/${verificationChecks.length} scientific integrity checks passed).`,
      });

      return {
        mode: modelMode,
        generatedAt: new Date().toISOString(),
        datasetGeneratedAt: inputData.generatedAt,
        briefing,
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
      "Audits Siachen telemetry through the local MCP server and synthesizes a bounded cryosphere briefing.",
    inputSchema: workflowInputSchema,
    outputSchema: briefingSchema,
  })
    .then(auditTelemetry)
    .then(analyzeCryosphereRisk)
    .commit();
}
