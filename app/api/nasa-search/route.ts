import { NextRequest, NextResponse } from "next/server";
import {
  CACHED_SIACHEN_NASA_GRANULES,
  type NasaGranuleRecord,
} from "@/lib/gmews-data";

const DEFAULT_SIACHEN_BBOX = "76.75,35.15,77.45,35.75";

interface CmrLink {
  rel?: string;
  href?: string;
  type?: string;
}

interface CmrEntry {
  id?: string;
  title?: string;
  dataset_id?: string;
  time_start?: string;
  time_end?: string;
  boxes?: string[];
  cloud_cover?: string | number;
  links?: CmrLink[];
}

interface CmrResponse {
  feed?: {
    entry?: CmrEntry[];
  };
}

function resolveShortNames(dataset: string): { shortNames: string[]; label: string } {
  const normalized = dataset.trim().toLowerCase();
  if (normalized === "icesat-2" || normalized === "icesat2" || normalized === "atl06") {
    return { shortNames: ["ATL06"], label: "ICESat-2" };
  }
  if (normalized === "modis" || normalized === "mod10a1") {
    return { shortNames: ["MOD10A1"], label: "MODIS" };
  }
  if (normalized === "all") {
    return { shortNames: ["HLSL30", "ATL06", "MOD10A1"], label: "All NASA Datasets" };
  }
  // Default: Landsat 8/9 (NASA Harmonized Landsat L30 collection in CMR)
  return { shortNames: ["HLSL30"], label: "Landsat 8/9" };
}

function toIsoDate(value: string, endOfDay: boolean): string {
  if (value.includes("T")) return value;
  return endOfDay ? `${value}T23:59:59Z` : `${value}T00:00:00Z`;
}

function getFallbackGranules(dataset: string, bbox: string): NasaGranuleRecord[] {
  const normalized = dataset.trim().toLowerCase();
  const filtered = CACHED_SIACHEN_NASA_GRANULES.filter((granule) => {
    if (normalized === "all") return true;
    if (normalized.includes("icesat")) return granule.dataset === "ICESat-2";
    if (normalized.includes("modis")) return granule.dataset === "MODIS";
    return granule.dataset === "Landsat 8/9";
  });

  return filtered.map((item) => ({
    ...item,
    bbox: bbox || item.bbox,
    source: "cached-fallback",
  }));
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;

  const bbox = searchParams.get("bbox") || DEFAULT_SIACHEN_BBOX;
  const startDate = searchParams.get("startDate") || "2024-01-01";
  const endDate = searchParams.get("endDate") || "2026-12-31";
  const dataset = searchParams.get("dataset") || "Landsat 8/9";
  const pageSizeRaw = Number(searchParams.get("pageSize") || "10");
  const pageSize = Number.isFinite(pageSizeRaw)
    ? Math.min(Math.max(Math.trunc(pageSizeRaw), 1), 25)
    : 10;

  const { shortNames, label } = resolveShortNames(dataset);
  const temporal = `${toIsoDate(startDate, false)},${toIsoDate(endDate, true)}`;

  const cmrParams = new URLSearchParams({
    bounding_box: bbox,
    temporal,
    page_size: String(pageSize),
    sort_key: "-start_date",
  });
  for (const shortName of shortNames) {
    cmrParams.append("short_name[]", shortName);
  }

  const cmrUrl = `https://cmr.earthdata.nasa.gov/search/granules.json?${cmrParams.toString()}`;

  try {
    const response = await fetch(cmrUrl, {
      headers: {
        Accept: "application/json",
        "Client-Id": "GMEWS-Team-Poco",
      },
      signal: AbortSignal.timeout(7000),
      cache: "no-store",
    });

    if (!response.ok) {
      throw new Error(`NASA CMR returned HTTP ${response.status}`);
    }

    const payload = (await response.json()) as CmrResponse;
    const entries = payload.feed?.entry ?? [];

    const granules: NasaGranuleRecord[] = entries.map((entry, idx) => {
      const browseLink = entry.links?.find((l) => l.rel?.includes("browse"))?.href ?? null;
      const dataLink = entry.links?.find((l) => l.rel?.includes("data#"))?.href ?? null;
      const cloudVal =
        entry.cloud_cover !== undefined && entry.cloud_cover !== null
          ? Number(entry.cloud_cover)
          : null;

      return {
        id: entry.id || `cmr-${idx}`,
        title: entry.title || "Untitled Granule",
        dataset: label,
        shortName: shortNames.join(", "),
        timeStart: entry.time_start || startDate,
        timeEnd: entry.time_end || endDate,
        bbox: entry.boxes?.[0] || bbox,
        cloudCover: cloudVal !== null && !Number.isNaN(cloudVal) ? cloudVal : null,
        browseUrl: browseLink,
        downloadUrl: dataLink,
        source: "live-cmr",
      };
    });

    return NextResponse.json({
      source: "live-cmr",
      fallback: false,
      query: { bbox, startDate, endDate, dataset: label, shortNames, pageSize },
      cmrEndpoint: "https://cmr.earthdata.nasa.gov/search/granules.json",
      count: granules.length,
      granules,
    });
  } catch (error) {
    const fallbackGranules = getFallbackGranules(dataset, bbox);
    return NextResponse.json({
      source: "cached-fallback",
      fallback: true,
      notice:
        error instanceof Error
          ? `Live NASA CMR unreachable (${error.message}); serving cached Siachen metadata.`
          : "Live NASA CMR unreachable; serving cached Siachen metadata.",
      query: { bbox, startDate, endDate, dataset: label, shortNames, pageSize },
      cmrEndpoint: "https://cmr.earthdata.nasa.gov/search/granules.json",
      count: fallbackGranules.length,
      granules: fallbackGranules,
    });
  }
}
