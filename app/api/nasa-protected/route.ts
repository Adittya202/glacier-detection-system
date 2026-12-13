import { NextRequest, NextResponse } from "next/server";
import { VERIFIED_NASA_COLLECTIONS } from "@/lib/gmews-data";
import {
  getEarthdataAuthHeaders,
  isEarthdataAuthConfigured,
  probeProtectedNasaFile,
  sanitizeSensitiveString,
  type ProtectedProbeResult,
} from "@/lib/nasa-earthdata-auth";

const CMR_GRANULES_URL = "https://cmr.earthdata.nasa.gov/search/granules.json";
const SIACHEN_BBOX = "76.75,35.15,77.45,35.75";

interface CmrGranuleLink {
  rel?: string;
  href?: string;
  title?: string;
}

interface CmrGranuleEntry {
  id?: string;
  title?: string;
  time_start?: string;
  collection_concept_id?: string;
  links?: CmrGranuleLink[];
}

interface DatasetVerificationReport {
  dataset: "Landsat (HLSL30 v2.0)" | "ICESat-2 (ATL06 V007)";
  collectionId: string;
  granuleId: string | null;
  granuleTitle: string | null;
  acquisitionDate: string | null;
  expectedFormat: "geotiff" | "hdf5";
  probe: ProtectedProbeResult | null;
  discoveryError?: string;
}

async function discoverLatestProtectedFileUrl(
  collectionId: string,
  preferredExtensions: string[]
): Promise<{
  granuleId: string | null;
  granuleTitle: string | null;
  acquisitionDate: string | null;
  fileUrl: string | null;
  error?: string;
}> {
  const params = new URLSearchParams({
    collection_concept_id: collectionId,
    bounding_box: SIACHEN_BBOX,
    temporal: "2024-01-01T00:00:00Z,2026-12-31T23:59:59Z",
    page_size: "3",
    sort_key: "-start_date",
  });

  try {
    const res = await fetch(`${CMR_GRANULES_URL}?${params.toString()}`, {
      headers: {
        Accept: "application/json",
        ...getEarthdataAuthHeaders("GMEWS-Protected-Verify"),
      },
      signal: AbortSignal.timeout(10000),
      cache: "no-store",
    });

    if (!res.ok) {
      return {
        granuleId: null,
        granuleTitle: null,
        acquisitionDate: null,
        fileUrl: null,
        error: `NASA CMR discovery returned HTTP ${res.status}`,
      };
    }

    const payload = (await res.json()) as { feed?: { entry?: CmrGranuleEntry[] } };
    const entries = payload.feed?.entry ?? [];

    for (const entry of entries) {
      const links = (entry.links ?? []).filter(
        (l) => l.rel?.includes("/data#") && l.href?.startsWith("https://")
      );

      for (const ext of preferredExtensions) {
        const match = links.find((l) => l.href?.toLowerCase().endsWith(ext));
        if (match?.href) {
          return {
            granuleId: entry.id ?? null,
            granuleTitle: entry.title ?? null,
            acquisitionDate: entry.time_start ? entry.time_start.slice(0, 10) : null,
            fileUrl: match.href,
          };
        }
      }

      if (links[0]?.href) {
        return {
          granuleId: entry.id ?? null,
          granuleTitle: entry.title ?? null,
          acquisitionDate: entry.time_start ? entry.time_start.slice(0, 10) : null,
          fileUrl: links[0].href,
        };
      }
    }

    return {
      granuleId: null,
      granuleTitle: null,
      acquisitionDate: null,
      fileUrl: null,
      error: "No HTTPS protected data download link found in latest Siachen CMR granules.",
    };
  } catch (err) {
    return {
      granuleId: null,
      granuleTitle: null,
      acquisitionDate: null,
      fileUrl: null,
      error: sanitizeSensitiveString(
        err instanceof Error ? err.message : "Failed to query NASA CMR."
      ),
    };
  }
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const mode = (searchParams.get("mode") || "status").toLowerCase();
  const authConfigured = isEarthdataAuthConfigured();

  // Mode 1: Safe server-side authentication status check (never exposes token)
  if (mode === "status") {
    return NextResponse.json({
      authConfigured,
      requiredEnvVar: "NASA_EARTHDATA_TOKEN",
      status: authConfigured ? "TOKEN_CONFIGURED_UNVERIFIED" : "AUTH_NOT_CONFIGURED",
      endpoints: {
        verifyBoth: "/api/nasa-protected?mode=verify&dataset=both",
        verifyLandsat: "/api/nasa-protected?mode=verify&dataset=landsat",
        verifyIcesat2: "/api/nasa-protected?mode=verify&dataset=icesat2",
        probeUrl: "/api/nasa-protected?mode=probe&url=<https-nasa-url>",
      },
      checkedAt: new Date().toISOString(),
    });
  }

  // Mode 2: Probe a specific allowlisted NASA protected scientific file URL
  if (mode === "probe") {
    const rawUrl = searchParams.get("url");
    if (!rawUrl) {
      return NextResponse.json(
        {
          ok: false,
          authConfigured,
          error: "Missing required query parameter: url",
        },
        { status: 400 }
      );
    }

    const fmtParam = (searchParams.get("format") || "auto").toLowerCase();
    const expectedFormat =
      fmtParam === "geotiff" || fmtParam === "hdf5" || fmtParam === "hdf4" ? fmtParam : "auto";

    const probe = await probeProtectedNasaFile(rawUrl, expectedFormat);
    const httpStatus = probe.ok
      ? 200
      : probe.code === "AUTH_NOT_CONFIGURED" || probe.code === "AUTH_REJECTED"
      ? 401
      : probe.code === "INVALID_URL"
      ? 400
      : probe.code === "TIMEOUT"
      ? 504
      : 502;

    return NextResponse.json(
      {
        ok: probe.ok,
        authConfigured,
        probe,
      },
      { status: httpStatus }
    );
  }

  // Mode 3: End-to-end verification of actual protected Landsat HLSL30 GeoTIFF & ICESat-2 ATL06 HDF5 access
  if (mode === "verify") {
    if (!authConfigured) {
      return NextResponse.json(
        {
          ok: false,
          authConfigured: false,
          status: "AUTH_NOT_CONFIGURED",
          error:
            "NASA_EARTHDATA_TOKEN is not configured in server environment variables. Configure it in .env.local (local) or Vercel Project Settings, then re-run this verification.",
          results: [],
          checkedAt: new Date().toISOString(),
        },
        { status: 401 }
      );
    }

    const datasetParam = (searchParams.get("dataset") || "both").toLowerCase();
    if (!["landsat", "icesat2", "both"].includes(datasetParam)) {
      return NextResponse.json(
        {
          ok: false,
          authConfigured,
          error: 'Invalid dataset parameter. Expected "landsat", "icesat2", or "both".',
        },
        { status: 400 }
      );
    }

    const results: DatasetVerificationReport[] = [];

    if (datasetParam === "landsat" || datasetParam === "both") {
      const collectionId = VERIFIED_NASA_COLLECTIONS.HLSL30.conceptId;
      const discovered = await discoverLatestProtectedFileUrl(collectionId, [
        ".b03.tif",
        ".b05.tif",
        ".b06.tif",
        ".tif",
      ]);

      const probe = discovered.fileUrl
        ? await probeProtectedNasaFile(discovered.fileUrl, "geotiff")
        : null;

      results.push({
        dataset: "Landsat (HLSL30 v2.0)",
        collectionId,
        granuleId: discovered.granuleId,
        granuleTitle: discovered.granuleTitle,
        acquisitionDate: discovered.acquisitionDate,
        expectedFormat: "geotiff",
        probe,
        discoveryError: discovered.error,
      });
    }

    if (datasetParam === "icesat2" || datasetParam === "both") {
      const collectionId = VERIFIED_NASA_COLLECTIONS.ATL06.conceptId;
      const discovered = await discoverLatestProtectedFileUrl(collectionId, [".h5"]);

      const probe = discovered.fileUrl
        ? await probeProtectedNasaFile(discovered.fileUrl, "hdf5")
        : null;

      results.push({
        dataset: "ICESat-2 (ATL06 V007)",
        collectionId,
        granuleId: discovered.granuleId,
        granuleTitle: discovered.granuleTitle,
        acquisitionDate: discovered.acquisitionDate,
        expectedFormat: "hdf5",
        probe,
        discoveryError: discovered.error,
      });
    }

    const allVerified = results.length > 0 && results.every((r) => r.probe?.ok === true);
    const anyAuthRejected = results.some((r) => r.probe?.code === "AUTH_REJECTED");

    return NextResponse.json(
      {
        ok: allVerified,
        authConfigured: true,
        status: allVerified
          ? "VERIFIED_PROTECTED_ACCESS"
          : anyAuthRejected
          ? "AUTH_REJECTED"
          : "VERIFICATION_FAILED",
        checkedAt: new Date().toISOString(),
        results,
      },
      { status: allVerified ? 200 : anyAuthRejected ? 401 : 502 }
    );
  }

  return NextResponse.json(
    {
      ok: false,
      authConfigured,
      error: 'Unsupported mode. Expected "status", "verify", or "probe".',
    },
    { status: 400 }
  );
}
