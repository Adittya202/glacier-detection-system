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
});

const availabilitySchema = z.object({
  status: z.enum(["LIVE", "NO_MATCHES", "UNAVAILABLE"]),
  dataset: z.string(),
  startDate: z.string(),
  endDate: z.string(),
  totalHits: z.number().nullable(),
  granuleCount: z.number().nullable(),
  granuleIds: z.array(z.string()),
  error: z.string().nullable(),
});

const auditSchema = z.object({
  sourceFile: z.string(),
  generatedAt: z.string(),
  region: z.object({
    id: z.string(),
    name: z.string(),
    boundingBox: z.string(),
    crs: z.string(),
  }),
  thinningRateStatus: z.string(),
  thinningRateReason: z.string().nullable(),
  records: z.array(z.record(z.string(), z.unknown())),
  matchedRecordCount: z.number(),
  availability: availabilitySchema,
  auditorNotes: z.string(),
});

const briefingSchema = z.object({
  mode: z.enum(["live-model", "deterministic-dry-run"]),
  briefing: z.string(),
  thinningRateStatus: z.string(),
  thinningRateReason: z.string().nullable(),
  datasetBoundary: z.object({
    sourceFile: z.string(),
    regionId: z.string(),
    boundingBox: z.string(),
    crs: z.string(),
  }),
  nasaCmrAvailability: availabilitySchema,
  auditedRecordCount: z.number(),
  auditorNotes: z.string(),
  analystDraft: z.string(),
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

function buildDeterministicBriefing(audit) {
  const landsatRecords = audit.records.filter(
    (record) => record.recordType === "landsat"
  );
  const latestLandsat = [...landsatRecords].sort(
    (left, right) => recordSortKey(right) - recordSortKey(left)
  )[0];
  const latestAtl06 = audit.records
    .filter((record) => record.recordType === "icesat2")
    .sort((left, right) => recordSortKey(right) - recordSortKey(left))[0];

  const measurementSummary = [];
  if (latestLandsat) {
    measurementSummary.push(
      `Latest returned Landsat epoch: ${latestLandsat.acquisitionDate}; snow/ice area ${latestLandsat.snowIceAreaKm2 ?? "not reported"} km2, open-water area ${latestLandsat.openWaterAreaKm2 ?? "not reported"} km2, clear-sky coverage ${latestLandsat.clearSkyCoveragePct ?? "not reported"}%.`
    );
  }
  if (latestAtl06) {
    measurementSummary.push(
      `Latest returned ICESat-2 ATL06 track: ${latestAtl06.acquisitionDate}; median height ${latestAtl06.medianHeightWgs84M ?? "not reported"} m with ${latestAtl06.validQualitySegments ?? "not reported"} valid quality segments.`
    );
  }
  if (measurementSummary.length === 0) {
    measurementSummary.push(
      "No derived measurement records matched the requested filter."
    );
  }

  const cmrSummary =
    audit.availability.status === "LIVE"
      ? `NASA CMR returned ${audit.availability.granuleCount} public granule metadata record(s) (${audit.availability.totalHits} total matching hits); this does not establish that science files were downloaded or processed.`
      : audit.availability.status === "NO_MATCHES"
        ? "NASA CMR completed the query but found no matching public granule metadata for the selected collection and dates."
        : `NASA CMR availability could not be verified: ${audit.availability.error}`;

  const thinningCaveat = audit.thinningRateReason
    ? `Thinning-rate caveat (${audit.thinningRateStatus}): ${audit.thinningRateReason}`
    : `Thinning-rate status: ${audit.thinningRateStatus}. No additional thinning-rate caveat was supplied by the source dataset.`;

  return [
    `Siachen evidence briefing — ${audit.region.name}.`,
    `Boundary: ${audit.region.boundingBox}; ${audit.region.crs}. Source: ${audit.sourceFile}, generated ${audit.generatedAt}.`,
    ...measurementSummary,
    cmrSummary,
    thinningCaveat,
    `Evidence scope: ${audit.matchedRecordCount} derived record(s) were returned. These observations and catalog metadata are not, by themselves, a validated hazard classification or an operational warning.`,
  ].join("\n\n");
}

function enforceSafetyBoundaries(analystText, audit) {
  const requiredCaveat = audit.thinningRateReason
    ? `Thinning-rate caveat (${audit.thinningRateStatus}): ${audit.thinningRateReason}`
    : `Thinning-rate status: ${audit.thinningRateStatus}. No additional thinning-rate caveat was supplied by the source dataset.`;
  const requiredBoundary = `Dataset boundary: ${audit.region.boundingBox}; ${audit.region.crs}; source ${audit.sourceFile}.`;
  const disclaimer =
    "This evidence is not, by itself, a validated hazard classification or an operational warning.";

  return [
    analystText.trim(),
    requiredCaveat,
    requiredBoundary,
    disclaimer,
  ]
    .filter(Boolean)
    .join("\n\n");
}

export function createSiachenBriefingWorkflow({
  tools,
  telemetryAuditorAgent,
  cryosphereRiskAnalystAgent,
  modelMode,
}) {
  const auditTelemetry = createStep({
    id: "audit-siachen-telemetry",
    description:
      "Read the generated dataset, query derived records, and cross-check NASA CMR availability through the Siachen MCP server.",
    inputSchema: workflowInputSchema,
    outputSchema: auditSchema,
    execute: async ({ inputData, abortSignal }) => {
      const status = assertObject(
        await requireTool(tools, "siachen_get_siachen_dataset_status").execute({}),
        "get_siachen_dataset_status"
      );
      const recordArgs = {
        recordType: "all",
        limit: 25,
        ...(inputData.recordYear === undefined ? {} : { year: inputData.recordYear }),
      };
      const recordsPayload = assertObject(
        await requireTool(tools, "siachen_get_siachen_derived_records").execute(
          recordArgs
        ),
        "get_siachen_derived_records"
      );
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
            dataset: "atl06",
            startDate: inputData.startDate,
            endDate: inputData.endDate,
            page: 1,
            pageSize: 5,
          }),
          "search_nasa_cmr_granules"
        );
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
              : "ICESat-2 ATL06 V007",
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
        if (abortSignal.aborted) throw error;
        availability = {
          status: "UNAVAILABLE",
          dataset: "ICESat-2 ATL06 V007",
          startDate: inputData.startDate,
          endDate: inputData.endDate,
          totalHits: null,
          granuleCount: null,
          granuleIds: [],
          error: formatAvailabilityError(error),
        };
      }

      const audit = {
        sourceFile:
          typeof status.sourceFile === "string"
            ? status.sourceFile
            : "data/nasa-derived-siachen.json",
        generatedAt:
          typeof status.generatedAt === "string" ? status.generatedAt : "unknown",
        region: {
          id: status.region?.id ?? "siachen",
          name: status.region?.name ?? "Siachen Glacier",
          boundingBox: status.region?.boundingBox ?? "unknown",
          crs: status.region?.crs ?? "unknown",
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
      };

      const auditorResponse = await telemetryAuditorAgent.generate(
        [
          "Audit the following observations retrieved from your project MCP tools.",
          "Do not make another tool call; all three MCP tools have already been queried.",
          "State the distinction between derived measurements and live CMR metadata.",
          "Preserve the thinning-rate status and caveat verbatim.",
          JSON.stringify(audit),
        ].join("\n\n")
      );

      if (!auditorResponse.text.trim()) {
        throw new Error("Telemetry Auditor Agent returned an empty audit.");
      }

      return {
        ...audit,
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
      const analystResponse = await cryosphereRiskAnalystAgent.generate(
        [
          "Prepare a concise scientific briefing from this audited evidence.",
          "Preserve thinningRateStatus, thinningRateReason, and the exact dataset boundary.",
          "Do not invent a risk tier or make operational claims unsupported by these records.",
          JSON.stringify(inputData),
        ].join("\n\n")
      );

      if (!analystResponse.text.trim()) {
        throw new Error("Cryosphere Risk Analyst Agent returned an empty briefing.");
      }

      const briefing =
        modelMode === "deterministic-dry-run"
          ? buildDeterministicBriefing(inputData)
          : enforceSafetyBoundaries(analystResponse.text, inputData);

      return {
        mode: modelMode,
        briefing,
        thinningRateStatus: inputData.thinningRateStatus,
        thinningRateReason: inputData.thinningRateReason,
        datasetBoundary: {
          sourceFile: inputData.sourceFile,
          regionId: inputData.region.id,
          boundingBox: inputData.region.boundingBox,
          crs: inputData.region.crs,
        },
        nasaCmrAvailability: inputData.availability,
        auditedRecordCount: inputData.records.length,
        auditorNotes: inputData.auditorNotes,
        analystDraft: analystResponse.text.trim(),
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
