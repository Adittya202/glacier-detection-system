import { NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import {
  GLACIER_CATALOG,
  MONITORED_SITES,
  VERIFIED_NASA_COLLECTIONS,
  evaluateRiskAssessment,
  type RetrievalStatus,
} from "@/lib/gmews-data";
import { isEarthdataAuthConfigured } from "@/lib/nasa-earthdata-auth";

function hasDerivedNasaDataset(): boolean {
  try {
    return fs.existsSync(path.resolve(process.cwd(), "data", "nasa-derived-siachen.json"));
  } catch {
    return false;
  }
}

const CMR_GRANULES_URL = "https://cmr.earthdata.nasa.gov/search/granules.json";
const SIACHEN_BBOX = "76.75,35.15,77.45,35.75";
const STATUS_CACHE_TTL_MS = 5 * 60 * 1000;

interface CollectionStatusSummary {
  key: string;
  shortName: string;
  label: string;
  conceptId: string;
  collectionId: string;
  status: RetrievalStatus;
  granuleCount: number;
  totalHits2024To2026: number;
  latestAcquisition: string | null;
  latestGranuleId: string | null;
  latestGranuleTitle: string | null;
  latestBrowseUrl: string | null;
  error?: string;
}

interface SystemStatusPayload {
  status: "OPERATIONAL" | "DEGRADED" | "OFFLINE";
  apiHealth: "OPERATIONAL" | "DEGRADED" | "OFFLINE";
  retrievalStatus: RetrievalStatus;
  checkedAt: string;
  retrievedAt: string;
  latestAcquisitionDate: string | null;
  totalVerifiedGranules: number;
  authConfigured: boolean;
  siachenBbox: string;
  catalogedGlaciersCount: number;
  monitoredSitesCount: number;
  provisionalRiskSummary: {
    Normal: number;
    Watch: number;
    Warning: number;
    Critical: number;
  };
  collections: CollectionStatusSummary[];
  capabilities: {
    cmrMetadataDiscovery: "LIVE_PUBLIC";
    publicBrowseImagery: "LIVE_PUBLIC";
    rawScienceFileDownloads: "AUTH_REQUIRED" | "AUTH_CONFIGURED";
    automatedRasterExtraction: "DERIVED_DATASET_AVAILABLE" | "NOT_DEPLOYED";
  };
}

let cachedStatus: { expiresAt: number; payload: SystemStatusPayload } | null = null;

async function probeCollection(
  key: string,
  shortName: string,
  label: string,
  conceptId: string
): Promise<CollectionStatusSummary> {
  const params = new URLSearchParams({
    collection_concept_id: conceptId,
    bounding_box: SIACHEN_BBOX,
    temporal: "2024-01-01T00:00:00Z,2026-12-31T23:59:59Z",
    page_size: "1",
    sort_key: "-start_date",
  });
  try {
    const res = await fetch(`${CMR_GRANULES_URL}?${params.toString()}`, {
      headers: { Accept: "application/json", "Client-Id": "GMEWS-System-Status" },
      signal: AbortSignal.timeout(7000),
      cache: "no-store",
    });
    if (!res.ok) {
      return {
        key,
        shortName,
        label,
        conceptId,
        collectionId: conceptId,
        status: "UNAVAILABLE",
        granuleCount: 0,
        totalHits2024To2026: 0,
        latestAcquisition: null,
        latestGranuleId: null,
        latestGranuleTitle: null,
        latestBrowseUrl: null,
        error: `HTTP ${res.status}`,
      };
    }
    const hits = Number(res.headers.get("cmr-hits") || "0");
    const json = (await res.json()) as {
      feed?: {
        entry?: Array<{
          id?: string;
          title?: string;
          time_start?: string;
          links?: Array<{ rel?: string; href?: string }>;
        }>;
      };
    };
    const first = json.feed?.entry?.[0];
    const browse = first?.links?.find((l) => l.rel?.includes("/browse#"))?.href ?? null;
    return {
      key,
      shortName,
      label,
      conceptId,
      collectionId: conceptId,
      status: hits > 0 ? "LIVE" : "UNAVAILABLE",
      granuleCount: hits,
      totalHits2024To2026: hits,
      latestAcquisition: first?.time_start ? first.time_start.slice(0, 10) : null,
      latestGranuleId: first?.id ?? null,
      latestGranuleTitle: first?.title ?? null,
      latestBrowseUrl: browse,
    };
  } catch (err) {
    return {
      key,
      shortName,
      label,
      conceptId,
      collectionId: conceptId,
      status: "UNAVAILABLE",
      granuleCount: 0,
      totalHits2024To2026: 0,
      latestAcquisition: null,
      latestGranuleId: null,
      latestGranuleTitle: null,
      latestBrowseUrl: null,
      error: err instanceof Error ? err.message : "Network unreachable",
    };
  }
}

export async function GET() {
  const authConfigured = isEarthdataAuthConfigured();

  if (cachedStatus && cachedStatus.expiresAt > Date.now()) {
    return NextResponse.json({
      ...cachedStatus.payload,
      retrievalStatus: "CACHED" as RetrievalStatus,
      collections: cachedStatus.payload.collections.map((c) => ({
        ...c,
        status: c.status === "LIVE" ? ("CACHED" as RetrievalStatus) : c.status,
      })),
    });
  }

  const collections = await Promise.all([
    probeCollection("hlsl30", "HLSL30 v2.0", "Landsat 8/9 (HLSL30 v2.0)", VERIFIED_NASA_COLLECTIONS.HLSL30.conceptId),
    probeCollection("atl06", "ATL06 V007", "ICESat-2 (ATL06 V007)", VERIFIED_NASA_COLLECTIONS.ATL06.conceptId),
    probeCollection("mod10a1", "MOD10A1 V007", "MODIS Terra (MOD10A1 V007)", VERIFIED_NASA_COLLECTIONS.MOD10A1.conceptId),
  ]);

  const liveCount = collections.filter((c) => c.status === "LIVE").length;
  const apiHealth: "OPERATIONAL" | "DEGRADED" | "OFFLINE" =
    liveCount === collections.length
      ? "OPERATIONAL"
      : liveCount > 0
      ? "DEGRADED"
      : "OFFLINE";

  const totalVerifiedGranules = collections.reduce((acc, c) => acc + c.granuleCount, 0);
  const acquisitionDates = collections
    .map((c) => c.latestAcquisition)
    .filter((d): d is string => Boolean(d))
    .sort()
    .reverse();
  const latestAcquisitionDate = acquisitionDates[0] ?? null;

  const riskCounts = { Normal: 0, Watch: 0, Warning: 0, Critical: 0 };
  for (const site of Object.values(MONITORED_SITES)) {
    const res = evaluateRiskAssessment({ ...site.metrics, dataType: site.dataType });
    riskCounts[res.tier] += 1;
  }

  const nowIso = new Date().toISOString();
  const payload: SystemStatusPayload = {
    status: apiHealth,
    apiHealth,
    retrievalStatus: liveCount > 0 ? "LIVE" : "UNAVAILABLE",
    checkedAt: nowIso,
    retrievedAt: nowIso,
    latestAcquisitionDate,
    totalVerifiedGranules,
    authConfigured,
    siachenBbox: SIACHEN_BBOX,
    catalogedGlaciersCount: GLACIER_CATALOG.length,
    monitoredSitesCount: Object.keys(MONITORED_SITES).length,
    provisionalRiskSummary: riskCounts,
    collections,
    capabilities: {
      cmrMetadataDiscovery: "LIVE_PUBLIC",
      publicBrowseImagery: "LIVE_PUBLIC",
      rawScienceFileDownloads: authConfigured ? "AUTH_CONFIGURED" : "AUTH_REQUIRED",
      automatedRasterExtraction: hasDerivedNasaDataset()
        ? "DERIVED_DATASET_AVAILABLE"
        : "NOT_DEPLOYED",
    },
  };

  if (liveCount > 0) {
    cachedStatus = { expiresAt: Date.now() + STATUS_CACHE_TTL_MS, payload };
  }

  return NextResponse.json(payload);
}
