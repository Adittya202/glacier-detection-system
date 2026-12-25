import fs from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createTool } from "@mastra/core/tools";
import * as z from "zod/v4";

export const DATASET_SOURCE_FILE = "data/nasa-derived-siachen.json";
export const CMR_ENDPOINT = "https://cmr.earthdata.nasa.gov/search/granules.json";
export const SIACHEN_BBOX = "76.75,35.15,77.45,35.75";
const MAX_DATE_RANGE_MS = 5 * 366 * 24 * 60 * 60 * 1000;

export const NASA_COLLECTIONS = {
  hlsl30: {
    label: "Landsat 8/9 HLSL30 v2.0",
    conceptId: "C2021957657-LPCLOUD",
  },
  atl06: {
    label: "ICESat-2 ATL06 V007",
    conceptId: "C3564876127-NSIDC_CPRD",
  },
  atl08: {
    label: "ICESat-2 ATL08 V007",
    conceptId: "C3565574177-NSIDC_CPRD",
  },
  mod10a1: {
    label: "MODIS Terra MOD10A1 V007",
    conceptId: "C3835767770-NSIDC_CPRD",
  },
};

export const RECORD_TYPES = ["all", "landsat", "icesat2", "repeatTrackChanges"];
export const DATASET_NAMES = Object.keys(NASA_COLLECTIONS);

function resolveDatasetPath() {
  const cwdCandidate = path.resolve(process.cwd(), "data", "nasa-derived-siachen.json");
  if (fs.existsSync(cwdCandidate)) {
    return cwdCandidate;
  }
  return fileURLToPath(new URL("../data/nasa-derived-siachen.json", import.meta.url));
}

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export async function readDerivedDataset() {
  const datasetPath = resolveDatasetPath();
  let parsed;
  try {
    parsed = JSON.parse(await readFile(datasetPath, "utf8"));
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      throw new Error("Derived Siachen dataset is missing: data/nasa-derived-siachen.json");
    }
    if (error instanceof SyntaxError) {
      throw new Error("Derived Siachen dataset contains invalid JSON.");
    }
    throw error;
  }

  if (
    !isRecord(parsed) ||
    !isRecord(parsed.region) ||
    !Array.isArray(parsed.landsatHlsl30Epochs) ||
    !Array.isArray(parsed.icesat2Atl06Tracks) ||
    !Array.isArray(parsed.icesat2RepeatTrackChanges)
  ) {
    throw new Error("Derived Siachen dataset is missing expected measurement collections.");
  }

  return parsed;
}

function result(payload) {
  return {
    content: [{ type: "text", text: JSON.stringify(payload, null, 2) }],
    structuredContent: payload,
  };
}

function toolError(error) {
  return {
    isError: true,
    content: [
      {
        type: "text",
        text: error instanceof Error ? error.message : "Unexpected tool error.",
      },
    ],
  };
}

function nullableNumber(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function toLandsatRecord(epoch) {
  const granuleDates = Array.isArray(epoch.granulesUsed)
    ? epoch.granulesUsed
        .map((g) => (typeof g?.acquisitionDate === "string" ? g.acquisitionDate : null))
        .filter(Boolean)
        .sort()
    : [];

  return {
    recordType: "landsat",
    id: epoch.id,
    year: epoch.year,
    season: epoch.season,
    acquisitionDate: epoch.label,
    latestGranuleDate: granuleDates.length > 0 ? granuleDates[granuleDates.length - 1] : null,
    earliestGranuleDate: granuleDates.length > 0 ? granuleDates[0] : null,
    collectionId: epoch.collectionId,
    snowIceAreaKm2: nullableNumber(epoch.snowIceAreaKm2),
    openWaterAreaKm2: nullableNumber(epoch.openWaterAreaKm2),
    clearSkyCoveragePct: nullableNumber(epoch.clearSkyCoveragePct),
    cloudMaskedPct: nullableNumber(epoch.cloudMaskedPct),
    meanClearNdsi: nullableNumber(epoch.meanClearNdsi),
    meanClearNdwi: nullableNumber(epoch.meanClearNdwi),
    fmaskSnowAgreementPct: nullableNumber(epoch.fmaskComparison?.snowAgreementPct),
    fmaskSnowIouPct: nullableNumber(epoch.fmaskComparison?.snowIouPct),
    granuleCountProcessed: Array.isArray(epoch.granulesUsed) ? epoch.granulesUsed.length : null,
    dataType: epoch.dataType,
    processingMethod: epoch.processingMethod,
    scientificCaveats: Array.isArray(epoch.scientificCaveats) ? epoch.scientificCaveats : [],
  };
}

function toAtl06Record(track) {
  return {
    recordType: "icesat2",
    granuleId: track.granuleId,
    rgt: track.rgt ?? null,
    cycle: nullableNumber(track.cycle),
    year: Number(String(track.acquisitionDate).slice(0, 4)) || null,
    acquisitionDate: track.acquisitionDate,
    collectionId: track.collectionId,
    meanHeightWgs84M: nullableNumber(track.meanHeightWgs84M),
    medianHeightWgs84M: nullableNumber(track.medianHeightWgs84M),
    stdDevHeightM: nullableNumber(track.stdDevHeightM),
    validQualitySegments: nullableNumber(track.validQualitySegments),
    qualityPassRatePct: nullableNumber(track.qualityPassRatePct),
    meanUncertaintySigmaM: nullableNumber(track.meanUncertaintySigmaM),
    meanSigmaGeoHM: nullableNumber(track.meanSigmaGeoHM),
    dataType: track.dataType,
    processingMethod: track.processingMethod,
    uncertaintyExplanation: track.uncertaintyExplanation ?? null,
  };
}

function toRepeatChangeRecord(change) {
  return {
    recordType: "repeatTrackChanges",
    rgt: change.rgt,
    earlierDate: change.earlierDate,
    laterDate: change.laterDate,
    year: Number(String(change.laterDate).slice(0, 4)) || null,
    matchedSegmentPairs: nullableNumber(change.matchedSegmentPairs),
    medianDeltaHeightM: nullableNumber(change.medianDeltaHeightM),
    meanDeltaHeightM: nullableNumber(change.meanDeltaHeightM),
    annualizedMedianRateMPerYr: nullableNumber(change.annualizedMedianRateMPerYr),
    caveat: change.caveat,
  };
}

function parseIsoDate(date, fieldName) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new Error(`${fieldName} must use YYYY-MM-DD format.`);
  }
  const parsed = new Date(`${date}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
    throw new Error(`${fieldName} is not a valid calendar date.`);
  }
  return parsed;
}

export async function searchNasaGranules({ dataset, startDate, endDate, page, pageSize }) {
  const collection = NASA_COLLECTIONS[dataset];
  if (!collection) {
    throw new Error(`Unsupported dataset '${dataset}'.`);
  }

  const start = parseIsoDate(startDate, "startDate");
  const end = parseIsoDate(endDate, "endDate");
  if (start > end) {
    throw new Error("startDate must be on or before endDate.");
  }
  if (end.getTime() - start.getTime() > MAX_DATE_RANGE_MS) {
    throw new Error("Date range must not exceed five years.");
  }

  const params = new URLSearchParams({
    bounding_box: SIACHEN_BBOX,
    temporal: `${startDate}T00:00:00Z,${endDate}T23:59:59Z`,
    page_size: String(pageSize),
    page_num: String(page),
    sort_key: "-start_date",
  });
  params.append("collection_concept_id[]", collection.conceptId);

  const response = await fetch(`${CMR_ENDPOINT}?${params.toString()}`, {
    headers: {
      Accept: "application/json",
      "Client-Id": "GMEWS-Project-MCP",
    },
    signal: AbortSignal.timeout(10_000),
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`NASA CMR metadata search failed with HTTP ${response.status}.`);
  }

  const payload = await response.json();
  const entries = Array.isArray(payload?.feed?.entry) ? payload.feed.entry : [];
  const totalHitsHeader = Number(response.headers.get("cmr-hits") ?? "0");

  return {
    source: "NASA CMR public granule metadata",
    dataset: collection.label,
    collectionId: collection.conceptId,
    boundingBox: SIACHEN_BBOX,
    startDate,
    endDate,
    page,
    pageSize,
    totalHits: Number.isFinite(totalHitsHeader) ? totalHitsHeader : 0,
    granuleCount: entries.length,
    granules: entries.map((entry) => ({
      id: typeof entry.id === "string" ? entry.id : null,
      title: typeof entry.title === "string" ? entry.title : "Untitled granule",
      acquisitionStart: typeof entry.time_start === "string" ? entry.time_start : null,
      acquisitionEnd: typeof entry.time_end === "string" ? entry.time_end : null,
      collectionId:
        typeof entry.collection_concept_id === "string"
          ? entry.collection_concept_id
          : collection.conceptId,
      boundingBox:
        Array.isArray(entry.boxes) && typeof entry.boxes[0] === "string"
          ? entry.boxes[0]
          : null,
    })),
    notice:
      "Only public granule metadata is returned; this tool does not download NASA science files.",
  };
}

/**
 * Registers the three read-only GMEWS scientific MCP tools on any McpServer instance
 * (used by both stdio mcp/server.mjs and Vercel-safe in-memory MCP transport).
 */
export function registerSiachenMcpTools(server) {
  server.registerTool(
    "get_siachen_dataset_status",
    {
      title: "Get Siachen derived dataset status",
      description:
        "Read the generated timestamp, region, measurement counts, and thinning-rate status from the repository's NASA-derived dataset.",
      inputSchema: {},
      outputSchema: {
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
        thinningRateStatus: z.string().nullable(),
        thinningRateReason: z.string().nullable(),
      },
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async () => {
      try {
        const dataset = await readDerivedDataset();
        const region = dataset.region;
        return result({
          sourceFile: DATASET_SOURCE_FILE,
          generatedAt: dataset.generatedAt,
          processor: dataset.processor,
          region: {
            id: region.id,
            name: region.name,
            boundingBox: region.bbox,
            crs: region.crs,
          },
          recordCounts: {
            landsatEpochs: dataset.landsatHlsl30Epochs.length,
            icesat2Tracks: dataset.icesat2Atl06Tracks.length,
            repeatTrackChanges: dataset.icesat2RepeatTrackChanges.length,
          },
          thinningRateStatus: dataset.thinningRateStatus ?? null,
          thinningRateReason: dataset.thinningRateReason ?? null,
        });
      } catch (error) {
        return toolError(error);
      }
    }
  );

  server.registerTool(
    "get_siachen_derived_records",
    {
      title: "Query Siachen derived measurements",
      description:
        "Filter and return Landsat HLSL30 epochs, ICESat-2 ATL06 tracks, and/or repeat-track change records already stored in the repository's derived dataset.",
      inputSchema: {
        recordType: z
          .enum(RECORD_TYPES)
          .default("all")
          .describe("Measurement group to return."),
        year: z
          .number()
          .int()
          .min(2000)
          .max(2100)
          .optional()
          .describe("Optional acquisition year filter."),
        season: z
          .enum(["January", "July"])
          .optional()
          .describe("Optional seasonal filter for Landsat epochs."),
        limit: z
          .number()
          .int()
          .min(1)
          .max(25)
          .default(10)
          .describe("Maximum number of records to return (1-25)."),
      },
      outputSchema: {
        sourceFile: z.string(),
        generatedAt: z.string(),
        regionId: z.string(),
        filters: z.object({
          recordType: z.enum(RECORD_TYPES),
          year: z.number().nullable(),
          season: z.string().nullable(),
          limit: z.number(),
        }),
        matchedCount: z.number(),
        returnedCount: z.number(),
        records: z.array(z.record(z.string(), z.unknown())),
      },
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ recordType, year, season, limit }) => {
      try {
        const dataset = await readDerivedDataset();
        const sources = [];
        if (recordType === "all" || recordType === "landsat") {
          sources.push(...dataset.landsatHlsl30Epochs.map(toLandsatRecord));
        }
        if (recordType === "all" || recordType === "icesat2") {
          sources.push(...dataset.icesat2Atl06Tracks.map(toAtl06Record));
        }
        if (recordType === "all" || recordType === "repeatTrackChanges") {
          sources.push(...dataset.icesat2RepeatTrackChanges.map(toRepeatChangeRecord));
        }

        const filtered = sources.filter((record) => {
          if (year !== undefined && record.year !== year) return false;
          if (
            season !== undefined &&
            record.recordType === "landsat" &&
            record.season !== season
          ) {
            return false;
          }
          return true;
        });

        return result({
          sourceFile: DATASET_SOURCE_FILE,
          generatedAt: dataset.generatedAt,
          regionId: dataset.region.id,
          filters: {
            recordType,
            year: year ?? null,
            season: season ?? null,
            limit,
          },
          matchedCount: filtered.length,
          returnedCount: Math.min(filtered.length, limit),
          records: filtered.slice(0, limit),
        });
      } catch (error) {
        return toolError(error);
      }
    }
  );

  server.registerTool(
    "search_nasa_cmr_granules",
    {
      title: "Search NASA CMR metadata",
      description:
        "Search NASA's public CMR catalog for granule metadata intersecting the fixed Siachen bounding box. Does not download science files or use Earthdata credentials.",
      inputSchema: {
        dataset: z
          .enum(DATASET_NAMES)
          .describe("NASA collection alias: hlsl30, atl06, atl08, or mod10a1."),
        startDate: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .describe("Inclusive start date in YYYY-MM-DD format."),
        endDate: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .describe("Inclusive end date in YYYY-MM-DD format; range is capped at five years."),
        page: z.number().int().min(1).max(50).default(1),
        pageSize: z.number().int().min(1).max(25).default(10),
      },
      outputSchema: {
        source: z.string(),
        dataset: z.string(),
        collectionId: z.string(),
        boundingBox: z.string(),
        startDate: z.string(),
        endDate: z.string(),
        page: z.number(),
        pageSize: z.number(),
        totalHits: z.number(),
        granuleCount: z.number(),
        granules: z.array(
          z.object({
            id: z.string().nullable(),
            title: z.string(),
            acquisitionStart: z.string().nullable(),
            acquisitionEnd: z.string().nullable(),
            collectionId: z.string(),
            boundingBox: z.string().nullable(),
          })
        ),
        notice: z.string(),
      },
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true,
      },
    },
    async (args) => {
      try {
        return result(await searchNasaGranules(args));
      } catch (error) {
        return toolError(error);
      }
    }
  );
}

/**
 * Connects a genuine McpServer and MCP Client over InMemoryTransport — 100% compatible
 * with Vercel Serverless Functions (zero child_process/stdio spawning) while preserving
 * full JSON-RPC MCP tool discovery and schema validation.
 */
export async function createInProcessSiachenMcpSession() {
  const mcpServer = new McpServer({
    name: "gmews-project-mcp",
    version: "1.0.0",
  });
  registerSiachenMcpTools(mcpServer);

  const client = new Client({
    name: "gmews-web-mastra-client",
    version: "1.0.0",
  });

  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await mcpServer.connect(serverTransport);
  await client.connect(clientTransport);

  const { tools: listedTools } = await client.listTools();
  const discoveredToolNames = listedTools.map((t) => t.name);

  async function callMcpTool(toolName, args) {
    const response = await client.callTool({
      name: toolName,
      arguments: args ?? {},
    });
    if (response.isError) {
      const errText = response.content?.find((item) => item.type === "text")?.text;
      throw new Error(
        typeof errText === "string" ? errText : `MCP tool '${toolName}' returned an error.`
      );
    }
    if (response.structuredContent && typeof response.structuredContent === "object") {
      return response.structuredContent;
    }
    const text = response.content?.find((item) => item.type === "text")?.text;
    if (typeof text === "string") {
      return JSON.parse(text);
    }
    throw new Error(`MCP tool '${toolName}' returned an empty payload.`);
  }

  const tools = {
    siachen_get_siachen_dataset_status: createTool({
      id: "siachen_get_siachen_dataset_status",
      description:
        "Read the generated timestamp, region, measurement counts, and thinning-rate status from the repository's NASA-derived dataset.",
      inputSchema: z.object({}),
      execute: async () => callMcpTool("get_siachen_dataset_status", {}),
    }),
    siachen_get_siachen_derived_records: createTool({
      id: "siachen_get_siachen_derived_records",
      description:
        "Filter and return Landsat HLSL30 epochs, ICESat-2 ATL06 tracks, and/or repeat-track change records from the repository's derived dataset.",
      inputSchema: z.object({
        recordType: z.enum(RECORD_TYPES).default("all"),
        year: z.number().int().min(2000).max(2100).optional(),
        season: z.enum(["January", "July"]).optional(),
        limit: z.number().int().min(1).max(25).default(25),
      }),
      execute: async (input) => callMcpTool("get_siachen_derived_records", input),
    }),
    siachen_search_nasa_cmr_granules: createTool({
      id: "siachen_search_nasa_cmr_granules",
      description:
        "Search NASA's public CMR catalog for granule metadata intersecting the fixed Siachen bounding box.",
      inputSchema: z.object({
        dataset: z.enum(DATASET_NAMES),
        startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        page: z.number().int().min(1).max(50).default(1),
        pageSize: z.number().int().min(1).max(25).default(10),
      }),
      execute: async (input) => callMcpTool("search_nasa_cmr_granules", input),
    }),
  };

  return {
    tools,
    discoveredToolNames,
    transportType: "in-memory-mcp",
    async close() {
      await Promise.allSettled([client.close(), mcpServer.close()]);
    },
  };
}
