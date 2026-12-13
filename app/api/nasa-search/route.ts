import { NextRequest, NextResponse } from "next/server";
import {
  VERIFIED_NASA_COLLECTIONS,
  type NasaGranuleRecord,
  type RetrievalStatus,
} from "@/lib/gmews-data";
import {
  getEarthdataAuthHeaders,
  isEarthdataAuthConfigured,
} from "@/lib/nasa-earthdata-auth";

const CMR_GRANULES_URL = "https://cmr.earthdata.nasa.gov/search/granules.json";
const DEFAULT_SIACHEN_BBOX = "76.75,35.15,77.45,35.75";
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes for authentic NASA responses

interface CmrLink {
  rel?: string;
  href?: string;
  type?: string;
}

interface CmrEntry {
  id?: string;
  title?: string;
  collection_concept_id?: string;
  dataset_id?: string;
  time_start?: string;
  time_end?: string;
  updated?: string;
  boxes?: string[];
  polygons?: string[][];
  cloud_cover?: string | number;
  granule_size?: string | number;
  links?: CmrLink[];
}

interface CmrResponse {
  feed?: {
    entry?: CmrEntry[];
  };
  errors?: string[];
}

interface ResolvedDataset {
  label: string;
  collectionIds: string[];
  shortNames: string[];
  platformFilter?: string;
}

interface CachedPayload {
  expiresAt: number;
  retrievedAt: string;
  totalHits: number;
  granules: NasaGranuleRecord[];
  cmrRequestUrl: string;
  resolved: ResolvedDataset;
}

const cmrCache = new Map<string, CachedPayload>();

function validateBbox(raw: string): { valid: boolean; normalized?: string; error?: string } {
  const parts = raw.split(",").map((s) => Number(s.trim()));
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) {
    return {
      valid: false,
      error: "Invalid bbox: must be 4 comma-separated numbers 'west,south,east,north'.",
    };
  }
  const [west, south, east, north] = parts;
  if (west < -180 || west > 180 || east < -180 || east > 180) {
    return { valid: false, error: "Invalid bbox: longitude (west/east) must be within [-180, 180]." };
  }
  if (south < -90 || south > 90 || north < -90 || north > 90) {
    return { valid: false, error: "Invalid bbox: latitude (south/north) must be within [-90, 90]." };
  }
  if (west >= east || south >= north) {
    return { valid: false, error: "Invalid bbox: require west < east and south < north." };
  }
  return { valid: true, normalized: `${west},${south},${east},${north}` };
}

function validateDateParam(raw: string, fieldName: string): { valid: boolean; iso?: string; ts?: number; error?: string } {
  if (!/^\d{4}-\d{2}-\d{2}(T.*)?$/.test(raw)) {
    return { valid: false, error: `Invalid ${fieldName}: expected YYYY-MM-DD or ISO-8601 format.` };
  }
  const normalized = raw.includes("T") ? raw : fieldName === "endDate" ? `${raw}T23:59:59Z` : `${raw}T00:00:00Z`;
  const ts = Date.parse(normalized);
  if (Number.isNaN(ts)) {
    return { valid: false, error: `Invalid ${fieldName}: unparseable calendar date.` };
  }
  return { valid: true, iso: normalized, ts };
}

function resolveDataset(raw: string): ResolvedDataset | null {
  const norm = raw.trim().toLowerCase();
  if (norm === "landsat 8" || norm === "landsat-8" || norm === "l8") {
    return {
      label: "Landsat 8 (HLSL30 v2.0)",
      collectionIds: [VERIFIED_NASA_COLLECTIONS.HLSL30.conceptId],
      shortNames: ["HLSL30"],
      platformFilter: "LANDSAT-8",
    };
  }
  if (norm === "landsat 9" || norm === "landsat-9" || norm === "l9") {
    return {
      label: "Landsat 9 (HLSL30 v2.0)",
      collectionIds: [VERIFIED_NASA_COLLECTIONS.HLSL30.conceptId],
      shortNames: ["HLSL30"],
      platformFilter: "LANDSAT-9",
    };
  }
  if (norm === "landsat 8/9" || norm === "hlsl30" || norm === "landsat") {
    return {
      label: "Landsat 8/9 (HLSL30 v2.0)",
      collectionIds: [VERIFIED_NASA_COLLECTIONS.HLSL30.conceptId],
      shortNames: ["HLSL30"],
    };
  }
  if (norm === "icesat-2" || norm === "icesat2" || norm === "atl06" || norm === "icesat-2 atl06") {
    return {
      label: "ICESat-2 (ATL06 V007)",
      collectionIds: [VERIFIED_NASA_COLLECTIONS.ATL06.conceptId],
      shortNames: ["ATL06"],
    };
  }
  if (norm === "icesat-2 atl08" || norm === "atl08") {
    return {
      label: "ICESat-2 (ATL08 V007)",
      collectionIds: [VERIFIED_NASA_COLLECTIONS.ATL08.conceptId],
      shortNames: ["ATL08"],
    };
  }
  if (norm === "modis" || norm === "mod10a1" || norm === "modis terra") {
    return {
      label: "MODIS Terra Snow Cover (MOD10A1 V007)",
      collectionIds: [VERIFIED_NASA_COLLECTIONS.MOD10A1.conceptId],
      shortNames: ["MOD10A1"],
    };
  }
  if (norm === "modis aqua" || norm === "myd10a1") {
    return {
      label: "MODIS Aqua Snow Cover (MYD10A1 V007)",
      collectionIds: [VERIFIED_NASA_COLLECTIONS.MYD10A1.conceptId],
      shortNames: ["MYD10A1"],
    };
  }
  if (norm === "modis reflectance" || norm === "mod09ga") {
    return {
      label: "MODIS Surface Reflectance (MOD09GA V061)",
      collectionIds: [VERIFIED_NASA_COLLECTIONS.MOD09GA.conceptId],
      shortNames: ["MOD09GA"],
    };
  }
  if (norm === "all") {
    return {
      label: "All Verified NASA Datasets",
      collectionIds: [
        VERIFIED_NASA_COLLECTIONS.HLSL30.conceptId,
        VERIFIED_NASA_COLLECTIONS.ATL06.conceptId,
        VERIFIED_NASA_COLLECTIONS.MOD10A1.conceptId,
      ],
      shortNames: ["HLSL30", "ATL06", "MOD10A1"],
    };
  }
  return null;
}

function inferPlatformLabel(entry: CmrEntry, fallbackLabel: string, platformFilter?: string): string {
  if (platformFilter) return platformFilter;
  const cid = entry.collection_concept_id || "";
  if (cid === VERIFIED_NASA_COLLECTIONS.ATL06.conceptId) return "ICESat-2 (ATL06)";
  if (cid === VERIFIED_NASA_COLLECTIONS.ATL08.conceptId) return "ICESat-2 (ATL08)";
  if (cid === VERIFIED_NASA_COLLECTIONS.MOD10A1.conceptId) return "MODIS Terra (MOD10A1)";
  if (cid === VERIFIED_NASA_COLLECTIONS.MYD10A1.conceptId) return "MODIS Aqua (MYD10A1)";
  if (cid === VERIFIED_NASA_COLLECTIONS.MOD09GA.conceptId) return "MODIS Terra (MOD09GA)";
  if (cid === VERIFIED_NASA_COLLECTIONS.HLSL30.conceptId) return "Landsat 8/9 (HLSL30)";
  return fallbackLabel;
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;

  const rawBbox = searchParams.get("bbox") || DEFAULT_SIACHEN_BBOX;
  const rawStart = searchParams.get("startDate") || "2024-01-01";
  const rawEnd = searchParams.get("endDate") || "2026-12-31";
  const rawDataset = searchParams.get("dataset") || "Landsat 8/9";
  const pageRaw = Number(searchParams.get("page") || "1");
  const pageSizeRaw = Number(searchParams.get("pageSize") || "10");

  // 1. Validate inputs strictly
  const bboxCheck = validateBbox(rawBbox);
  if (!bboxCheck.valid || !bboxCheck.normalized) {
    return NextResponse.json(
      { error: bboxCheck.error, retrievalStatus: "UNAVAILABLE" as RetrievalStatus },
      { status: 400 }
    );
  }

  const startCheck = validateDateParam(rawStart, "startDate");
  if (!startCheck.valid || !startCheck.iso || startCheck.ts === undefined) {
    return NextResponse.json(
      { error: startCheck.error, retrievalStatus: "UNAVAILABLE" as RetrievalStatus },
      { status: 400 }
    );
  }

  const endCheck = validateDateParam(rawEnd, "endDate");
  if (!endCheck.valid || !endCheck.iso || endCheck.ts === undefined) {
    return NextResponse.json(
      { error: endCheck.error, retrievalStatus: "UNAVAILABLE" as RetrievalStatus },
      { status: 400 }
    );
  }

  if (startCheck.ts > endCheck.ts) {
    return NextResponse.json(
      {
        error: "Invalid temporal range: startDate must be less than or equal to endDate.",
        retrievalStatus: "UNAVAILABLE" as RetrievalStatus,
      },
      { status: 400 }
    );
  }

  const resolved = resolveDataset(rawDataset);
  if (!resolved) {
    return NextResponse.json(
      {
        error: `Unsupported dataset '${rawDataset}'. Allowed: Landsat 8, Landsat 9, Landsat 8/9, ICESat-2, ICESat-2 ATL08, MODIS, MODIS Aqua, MODIS Reflectance, all.`,
        retrievalStatus: "UNAVAILABLE" as RetrievalStatus,
      },
      { status: 400 }
    );
  }

  const page = Number.isFinite(pageRaw) ? Math.max(1, Math.min(50, Math.trunc(pageRaw))) : 1;
  const pageSize = Number.isFinite(pageSizeRaw)
    ? Math.max(1, Math.min(25, Math.trunc(pageSizeRaw)))
    : 10;

  const authConfigured = isEarthdataAuthConfigured();
  const cacheKey = `${bboxCheck.normalized}|${startCheck.iso}|${endCheck.iso}|${resolved.label}|${page}|${pageSize}`;

  // 2. Serve authentic cached NASA response if within TTL
  const cached = cmrCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    const cachedGranules = cached.granules.map((g) => ({
      ...g,
      retrievalStatus: "CACHED" as const,
    }));
    const cachedStatus: RetrievalStatus = cachedGranules.length > 0 ? "CACHED" : "UNAVAILABLE";
    const totalPages = Math.max(1, Math.ceil(cached.totalHits / pageSize));
    return NextResponse.json({
      source: "nasa-cmr",
      status: cachedStatus,
      retrievalStatus: cachedStatus,
      cached: true,
      retrievedAt: cached.retrievedAt,
      authConfigured,
      page,
      pageSize,
      totalPages,
      query: {
        bbox: bboxCheck.normalized,
        startDate: rawStart,
        endDate: rawEnd,
        dataset: resolved.label,
        collectionIds: resolved.collectionIds,
        shortNames: resolved.shortNames,
        platform: resolved.platformFilter ?? null,
        page,
        pageSize,
      },
      cmrEndpoint: CMR_GRANULES_URL,
      totalHits: cached.totalHits,
      count: cachedGranules.length,
      hasNextPage: page * pageSize < cached.totalHits,
      notice:
        cachedGranules.length === 0
          ? "NASA CMR returned 0 matching granules for these parameters."
          : undefined,
      granules: cachedGranules,
    });
  }

  // 3. Build live NASA CMR request using verified collection_concept_id[]
  const cmrParams = new URLSearchParams({
    bounding_box: bboxCheck.normalized,
    temporal: `${startCheck.iso},${endCheck.iso}`,
    page_size: String(pageSize),
    page_num: String(page),
    sort_key: "-start_date",
  });

  for (const cid of resolved.collectionIds) {
    cmrParams.append("collection_concept_id[]", cid);
  }
  if (resolved.platformFilter) {
    cmrParams.append("platform", resolved.platformFilter);
  }

  const cmrRequestUrl = `${CMR_GRANULES_URL}?${cmrParams.toString()}`;
  const reqHeaders: Record<string, string> = {
    Accept: "application/json",
    ...getEarthdataAuthHeaders("GMEWS-Team-Poco"),
  };

  try {
    const response = await fetch(cmrRequestUrl, {
      headers: reqHeaders,
      signal: AbortSignal.timeout(10000),
      cache: "no-store",
    });

    if (!response.ok) {
      let cmrErr = `NASA CMR returned HTTP ${response.status}`;
      try {
        const errBody = (await response.json()) as CmrResponse;
        if (errBody.errors?.length) cmrErr = errBody.errors.join("; ");
      } catch {
        // ignore JSON parse error on error body
      }
      return NextResponse.json(
        {
          source: "nasa-cmr",
          status: "UNAVAILABLE" as RetrievalStatus,
          retrievalStatus: "UNAVAILABLE" as RetrievalStatus,
          cached: false,
          authConfigured,
          page,
          pageSize,
          totalPages: 1,
          error: cmrErr,
          totalHits: 0,
          count: 0,
          granules: [],
        },
        { status: response.status >= 400 && response.status < 500 ? response.status : 502 }
      );
    }

    const totalHitsHeader = response.headers.get("cmr-hits");
    const totalHits = totalHitsHeader ? Number(totalHitsHeader) : 0;
    const retrievedAt = new Date().toISOString();
    const payload = (await response.json()) as CmrResponse;
    const entries = payload.feed?.entry ?? [];

    // Deduplicate granules by id and title
    const seen = new Set<string>();
    const granules: NasaGranuleRecord[] = [];

    for (const entry of entries) {
      const id = entry.id || "";
      const title = entry.title || "Untitled Granule";
      const dedupKey = `${id}|${title}`;
      if (seen.has(dedupKey)) continue;
      seen.add(dedupKey);

      const links = entry.links ?? [];
      const browseLink = links.find((l) => l.rel?.includes("/browse#"))?.href ?? null;
      const dataLink =
        links.find((l) => l.rel?.includes("/data#") && !l.href?.startsWith("s3://"))?.href ?? null;
      const cloudVal =
        entry.cloud_cover !== undefined && entry.cloud_cover !== null
          ? Number(entry.cloud_cover)
          : null;
      const sizeVal =
        entry.granule_size !== undefined && entry.granule_size !== null
          ? Number(entry.granule_size)
          : null;

      granules.push({
        id: id || `cmr-${granules.length}`,
        title,
        dataset: resolved.label,
        platform: inferPlatformLabel(entry, resolved.label, resolved.platformFilter),
        collectionId: entry.collection_concept_id || resolved.collectionIds[0],
        shortName: resolved.shortNames.join(", "),
        timeStart: entry.time_start || rawStart,
        timeEnd: entry.time_end || rawEnd,
        updated: entry.updated || null,
        bbox: entry.boxes?.[0] || bboxCheck.normalized,
        cloudCover: cloudVal !== null && Number.isFinite(cloudVal) ? cloudVal : null,
        granuleSizeMb: sizeVal !== null && Number.isFinite(sizeVal) ? Number(sizeVal.toFixed(2)) : null,
        browseUrl: browseLink,
        downloadUrl: dataLink,
        requiresAuthForDownload: Boolean(dataLink && dataLink.includes("-protected")),
        dataType: "NASA_OBSERVED",
        retrievalStatus: "LIVE",
        retrievedAt,
      });
    }

    // Store only authentic NASA CMR results in cache
    cmrCache.set(cacheKey, {
      expiresAt: Date.now() + CACHE_TTL_MS,
      retrievedAt,
      totalHits,
      granules,
      cmrRequestUrl,
      resolved,
    });

    const retrievalStatus: RetrievalStatus = granules.length > 0 ? "LIVE" : "UNAVAILABLE";
    const totalPages = Math.max(1, Math.ceil(totalHits / pageSize));

    return NextResponse.json({
      source: "nasa-cmr",
      status: retrievalStatus,
      retrievalStatus,
      cached: false,
      retrievedAt,
      authConfigured,
      page,
      pageSize,
      totalPages,
      query: {
        bbox: bboxCheck.normalized,
        startDate: rawStart,
        endDate: rawEnd,
        dataset: resolved.label,
        collectionIds: resolved.collectionIds,
        shortNames: resolved.shortNames,
        platform: resolved.platformFilter ?? null,
        page,
        pageSize,
      },
      cmrEndpoint: CMR_GRANULES_URL,
      totalHits,
      count: granules.length,
      hasNextPage: page * pageSize < totalHits,
      notice:
        granules.length === 0
          ? "NASA CMR returned 0 matching granules for this bounding box and date range."
          : undefined,
      granules,
    });
  } catch (error) {
    const isTimeout =
      error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
    return NextResponse.json(
      {
        source: "nasa-cmr",
        status: "UNAVAILABLE" as RetrievalStatus,
        retrievalStatus: "UNAVAILABLE" as RetrievalStatus,
        cached: false,
        authConfigured,
        page,
        pageSize,
        totalPages: 1,
        error: isTimeout
          ? "NASA CMR request timed out after 10 seconds. No synthetic fallback data was returned."
          : error instanceof Error
          ? `NASA CMR unreachable (${error.message}). No synthetic fallback data was returned.`
          : "NASA CMR unreachable. No synthetic fallback data was returned.",
        totalHits: 0,
        count: 0,
        granules: [],
      },
      { status: isTimeout ? 504 : 502 }
    );
  }
}
