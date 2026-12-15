#!/usr/bin/env node

import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import * as z from "zod/v4";

const DATASET_PATH = fileURLToPath(
  new URL("../data/nasa-derived-siachen.json", import.meta.url)
);
const CMR_ENDPOINT = "https://cmr.earthdata.nasa.gov/search/granules.json";
const SIACHEN_BBOX = "76.75,35.15,77.45,35.75";
const MAX_DATE_RANGE_MS = 5 * 366 * 24 * 60 * 60 * 1000;

const NASA_COLLECTIONS = {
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

const recordTypes = ["all", "landsat", "icesat2", "repeatTrackChanges"];
const datasetNames = Object.keys(NASA_COLLECTIONS);

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

async function readDerivedDataset() {
  let parsed;
  try {
    parsed = JSON.parse(await readFile(DATASET_PATH, "utf8"));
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
  return {
    recordType: "landsat",
    id: epoch.id,
    year: epoch.year,
    season: epoch.season,
    acquisitionDate: epoch.label,
    collectionId: epoch.collectionId,
    snowIceAreaKm2: nullableNumber(epoch.snowIceAreaKm2),
    openWaterAreaKm2: nullableNumber(epoch.openWaterAreaKm2),
    clearSkyCoveragePct: nullableNumber(epoch.clearSkyCoveragePct),
    meanClearNdsi: nullableNumber(epoch.meanClearNdsi),
    meanClearNdwi: nullableNumber(epoch.meanClearNdwi),
    dataType: epoch.dataType,
    processingMethod: epoch.processingMethod,
    scientificCaveats: Array.isArray(epoch.scientificCaveats)
      ? epoch.scientificCaveats
      : [],
  };
}

function toAtl06Record(track) {
  return {
    recordType: "icesat2",
    granuleId: track.granuleId,
    year: Number(String(track.acquisitionDate).slice(0, 4)) || null,
    acquisitionDate: track.acquisitionDate,
    collectionId: track.collectionId,
    meanHeightWgs84M: nullableNumber(track.meanHeightWgs84M),
    medianHeightWgs84M: nullableNumber(track.medianHeightWgs84M),
    validQualitySegments: nullableNumber(track.validQualitySegments),
    qualityPassRatePct: nullableNumber(track.qualityPassRatePct),
    meanUncertaintySigmaM: nullableNumber(track.meanUncertaintySigmaM),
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

async function searchNasaGranules({ dataset, startDate, endDate, page, pageSize }) {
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

const server = new McpServer({
  name: "gmews-project-mcp",
  version: "1.0.0",
});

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
        sourceFile: "data/nasa-derived-siachen.json",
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
        .enum(recordTypes)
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
        recordType: z.enum(recordTypes),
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
        sourceFile: "data/nasa-derived-siachen.json",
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
        .enum(datasetNames)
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

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : "Unknown startup error.";
  process.stderr.write(`GMEWS MCP server failed to start: ${message}\n`);
  process.exitCode = 1;
});
