// Authentic NASA Earthdata Scientific Processor for Siachen Glacier
// Downloads & processes real protected NASA GeoTIFFs (HLSL30 v2.0: B03, B05, B06, Fmask)
// and real protected NASA ICESat-2 ATL06 V007 HDF5 (.h5) altimetry files.
//
// Reads NASA_EARTHDATA_TOKEN from process.env or .env.local (NEVER prints or logs the token).
// Output: data/nasa-derived-siachen.json

import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fromArrayBuffer } from "geotiff";
import proj4 from "proj4";
import h5wasm from "h5wasm/node";

const CMR_URL = "https://cmr.earthdata.nasa.gov/search/granules.json";
const HLSL30_COLLECTION = "C2021957657-LPCLOUD";
const ATL06_COLLECTION = "C3564876127-NSIDC_CPRD";

// Siachen monitoring bounding box (WGS84 lon/lat)
const SIACHEN_BBOX = { west: 76.75, south: 35.15, east: 77.45, north: 35.75 };
const SIACHEN_BBOX_STR = "76.75,35.15,77.45,35.75";

// EPSG:32643 (WGS84 / UTM Zone 43N) — native CRS of Siachen HLSL30 MGRS tiles
const UTM43N = "+proj=utm +zone=43 +datum=WGS84 +units=m +no_defs";
const WGS84 = "EPSG:4326";

const EPOCH_WINDOWS = [
  { id: "siachen-2024-01", label: "Jan 2024", year: 2024, season: "January", start: "2023-12-10T00:00:00Z", end: "2024-02-20T23:59:59Z" },
  { id: "siachen-2024-07", label: "Jul 2024", year: 2024, season: "July", start: "2024-06-15T00:00:00Z", end: "2024-08-20T23:59:59Z" },
  { id: "siachen-2025-01", label: "Jan 2025", year: 2025, season: "January", start: "2024-12-10T00:00:00Z", end: "2025-02-20T23:59:59Z" },
  { id: "siachen-2025-07", label: "Jul 2025", year: 2025, season: "July", start: "2025-06-15T00:00:00Z", end: "2025-08-20T23:59:59Z" },
  { id: "siachen-2026-01", label: "Jan 2026", year: 2026, season: "January", start: "2025-12-10T00:00:00Z", end: "2026-02-20T23:59:59Z" },
  { id: "siachen-2026-07", label: "Jul 2026", year: 2026, season: "July", start: "2026-06-15T00:00:00Z", end: "2026-08-20T23:59:59Z" },
];

function loadEarthdataToken() {
  if (process.env.NASA_EARTHDATA_TOKEN && process.env.NASA_EARTHDATA_TOKEN.trim()) {
    return process.env.NASA_EARTHDATA_TOKEN.trim();
  }
  const envLocalPath = path.resolve(process.cwd(), ".env.local");
  if (fs.existsSync(envLocalPath)) {
    const content = fs.readFileSync(envLocalPath, "utf8");
    for (const line of content.split(/\r?\n/)) {
      const m = line.match(/^\s*NASA_EARTHDATA_TOKEN\s*=\s*(.+)\s*$/);
      if (m) {
        return m[1].trim().replace(/^["']|["']$/g, "");
      }
    }
  }
  return null;
}

function isTokenHost(hostname) {
  const h = hostname.toLowerCase();
  return (
    h.endsWith(".earthdata.nasa.gov") ||
    h.endsWith(".earthdatacloud.nasa.gov") ||
    h.endsWith(".nsidc.org")
  );
}

/** Authenticated redirect-safe download (strips Authorization before S3/CloudFront). */
async function fetchProtectedBuffer(rawUrl, token, timeoutMs = 90000) {
  let current = new URL(rawUrl);
  const cookies = new Map();

  for (let hop = 0; hop <= 8; hop += 1) {
    const headers = { "Client-Id": "GMEWS-Scientific-Processor" };
    if (isTokenHost(current.hostname)) {
      headers.Authorization = `Bearer ${token}`;
      if (cookies.size > 0) {
        headers.Cookie = Array.from(cookies.entries())
          .map(([k, v]) => `${k}=${v}`)
          .join("; ");
      }
    }

    const res = await fetch(current.toString(), {
      method: "GET",
      headers,
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (isTokenHost(current.hostname)) {
      const scList =
        typeof res.headers.getSetCookie === "function"
          ? res.headers.getSetCookie()
          : res.headers.get("set-cookie")
          ? [res.headers.get("set-cookie")]
          : [];
      for (const sc of scList) {
        const pair = sc.split(";")[0];
        const eq = pair.indexOf("=");
        if (eq > 0) cookies.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim());
      }
    }

    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get("location");
      if (!loc) throw new Error(`Redirect HTTP ${res.status} without Location`);
      current = new URL(loc, current);
      continue;
    }

    if (!res.ok) {
      throw new Error(`HTTP ${res.status} downloading ${current.hostname}${current.pathname}`);
    }

    const ab = await res.arrayBuffer();
    return ab;
  }

  throw new Error("Exceeded max redirect hops downloading NASA file");
}

async function queryCmrGranules(collectionId, startIso, endIso, pageSize = 200) {
  const params = new URLSearchParams({
    collection_concept_id: collectionId,
    bounding_box: SIACHEN_BBOX_STR,
    temporal: `${startIso},${endIso}`,
    page_size: String(pageSize),
    sort_key: "-start_date",
  });
  const res = await fetch(`${CMR_URL}?${params.toString()}`, {
    headers: { Accept: "application/json", "Client-Id": "GMEWS-Scientific-Processor" },
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`CMR HTTP ${res.status} for ${collectionId}`);
  const data = await res.json();
  return data.feed?.entry ?? [];
}

function getBandLink(entry, suffix) {
  const links = entry.links ?? [];
  const found = links.find(
    (l) => l.rel?.includes("/data#") && l.href?.startsWith("https://") && l.href.endsWith(suffix)
  );
  return found?.href ?? null;
}

function extractMgrsTile(title) {
  const m = title.match(/\.(T\d{2}[A-Z]{3})\./);
  return m ? m[1] : "UNKNOWN";
}

/** Computes exact UTM Zone 43N pixel grid bounds for Siachen bbox at 30m resolution */
function buildSiachenUtmGrid() {
  const corners = [
    proj4(WGS84, UTM43N, [SIACHEN_BBOX.west, SIACHEN_BBOX.south]),
    proj4(WGS84, UTM43N, [SIACHEN_BBOX.east, SIACHEN_BBOX.south]),
    proj4(WGS84, UTM43N, [SIACHEN_BBOX.west, SIACHEN_BBOX.north]),
    proj4(WGS84, UTM43N, [SIACHEN_BBOX.east, SIACHEN_BBOX.north]),
  ];
  const minE = Math.floor(Math.min(...corners.map((c) => c[0])) / 30) * 30;
  const maxE = Math.ceil(Math.max(...corners.map((c) => c[0])) / 30) * 30;
  const minN = Math.floor(Math.min(...corners.map((c) => c[1])) / 30) * 30;
  const maxN = Math.ceil(Math.max(...corners.map((c) => c[1])) / 30) * 30;

  const width = Math.round((maxE - minE) / 30);
  const height = Math.round((maxN - minN) / 30);

  return { minE, maxE, minN, maxN, width, height, pixelSizeM: 30 };
}

/**
 * Processes one semi-annual Siachen epoch from real HLSL30 GeoTIFF bands (B03, B05, B06, Fmask)
 * compositing lowest-cloud granules per MGRS tile onto a single 30m UTM43N grid (zero double-counting).
 */
async function processHlsl30Epoch(epoch, utmGrid, token) {
  console.log(`\n[HLSL30] Querying CMR for ${epoch.label} (${epoch.start.slice(0, 10)} .. ${epoch.end.slice(0, 10)})...`);
  const entries = await queryCmrGranules(HLSL30_COLLECTION, epoch.start, epoch.end, 200);

  // Group granules by MGRS tile and pick the lowest cloud_cover scene per tile
  const byTile = new Map();
  for (const e of entries) {
    const tile = extractMgrsTile(e.title || "");
    if (tile === "UNKNOWN") continue;
    const cloud = e.cloud_cover !== undefined && e.cloud_cover !== null ? Number(e.cloud_cover) : 100;
    const b03 = getBandLink(e, ".B03.tif");
    const b05 = getBandLink(e, ".B05.tif");
    const b06 = getBandLink(e, ".B06.tif");
    const fmask = getBandLink(e, ".Fmask.tif");
    if (!b03 || !b05 || !b06 || !fmask) continue;

    if (!byTile.has(tile)) byTile.set(tile, []);
    byTile.get(tile).push({ entry: e, tile, cloud, b03, b05, b06, fmask });
  }

  for (const list of byTile.values()) {
    list.sort((a, b) => a.cloud - b.cloud);
  }

  // Unified classification grid over Siachen UTM43N bbox:
  // 0 = NoData/Outside, 1 = Cloud/Shadow Masked, 2 = Clear Non-Snow/Rock/Debris, 3 = Clear Snow/Ice (NDSI>0.40 & NIR>0.11), 4 = Clear Water Candidate (NDWI>0.30 & NDSI<=0.40 & SWIR1<0.10)
  const totalCells = utmGrid.width * utmGrid.height;
  const classGrid = new Uint8Array(totalCells);
  let ndsiSum = 0;
  let ndwiSum = 0;
  let clearIndexCount = 0;

  const granulesUsed = [];

  // Process lowest-cloud granule per MGRS tile (and 1 backup only if primary cloud > 25%)
  for (const [tile, candidates] of byTile.entries()) {
    const picked = candidates.slice(0, 2);
    for (const item of picked) {
      if (item !== picked[0] && picked[0].cloud <= 25) continue;

      console.log(`  Downloading ${tile} ${item.entry.title} (cloud=${item.cloud}%)...`);
      const [buf03, buf05, buf06, bufFm] = await Promise.all([
        fetchProtectedBuffer(item.b03, token),
        fetchProtectedBuffer(item.b05, token),
        fetchProtectedBuffer(item.b06, token),
        fetchProtectedBuffer(item.fmask, token),
      ]);

      const [t03, t05, t06, tFm] = await Promise.all([
        fromArrayBuffer(buf03),
        fromArrayBuffer(buf05),
        fromArrayBuffer(buf06),
        fromArrayBuffer(bufFm),
      ]);

      const [img03, img05, img06, imgFm] = await Promise.all([
        t03.getImage(),
        t05.getImage(),
        t06.getImage(),
        tFm.getImage(),
      ]);

      const [originX, originY] = img03.getOrigin();
      const [resX, resY] = img03.getResolution(); // resX = +30, resY = -30
      const imgW = img03.getWidth();
      const imgH = img03.getHeight();

      // Compute pixel window intersecting our Siachen UTM43N bbox
      const colStart = Math.max(0, Math.floor((utmGrid.minE - originX) / resX));
      const colEnd = Math.min(imgW, Math.ceil((utmGrid.maxE - originX) / resX));
      const rowStart = Math.max(0, Math.floor((utmGrid.maxN - originY) / resY));
      const rowEnd = Math.min(imgH, Math.ceil((utmGrid.minN - originY) / resY));

      if (colEnd <= colStart || rowEnd <= rowStart) continue;

      const window = [colStart, rowStart, colEnd, rowEnd];
      const [r03, r05, r06, rFm] = await Promise.all([
        img03.readRasters({ window, samples: [0] }),
        img05.readRasters({ window, samples: [0] }),
        img06.readRasters({ window, samples: [0] }),
        imgFm.readRasters({ window, samples: [0] }),
      ]);

      const arr03 = r03[0];
      const arr05 = r05[0];
      const arr06 = r06[0];
      const arrFm = rFm[0];
      const winW = colEnd - colStart;
      const winH = rowEnd - rowStart;

      let contributedClear = 0;

      for (let r = 0; r < winH; r += 1) {
        const north = originY + (rowStart + r + 0.5) * resY;
        const gridY = Math.floor((utmGrid.maxN - north) / 30);
        if (gridY < 0 || gridY >= utmGrid.height) continue;

        for (let c = 0; c < winW; c += 1) {
          const east = originX + (colStart + c + 0.5) * resX;
          const gridX = Math.floor((east - utmGrid.minE) / 30);
          if (gridX < 0 || gridX >= utmGrid.width) continue;

          const gIdx = gridY * utmGrid.width + gridX;
          // Never overwrite an already-clear pixel (2, 3, or 4)
          if (classGrid[gIdx] >= 2) continue;

          const idx = r * winW + c;
          const fm = arrFm[idx];
          const dn03 = arr03[idx];
          const dn05 = arr05[idx];
          const dn06 = arr06[idx];

          // Fill check (HLSL30 nodata = -9999, Fmask fill = 255)
          if (fm === 255 || dn03 <= -9000 || dn05 <= -9000 || dn06 <= -9000) {
            continue;
          }

          // HLSL30 Fmask bits: bit1=cloud, bit2=adjacent cloud/shadow, bit3=cloud shadow
          const isCloudOrShadow = (fm & 0b00001110) !== 0;
          if (isCloudOrShadow) {
            if (classGrid[gIdx] === 0) classGrid[gIdx] = 1;
            continue;
          }

          // Convert int16 DN to surface reflectance (scale = 0.0001)
          const green = dn03 * 0.0001;
          const nir = dn05 * 0.0001;
          const swir1 = dn06 * 0.0001;

          if (green <= 0 || nir <= 0 || swir1 <= 0 || green + swir1 <= 1e-6 || green + nir <= 1e-6) {
            continue;
          }

          const ndsi = (green - swir1) / (green + swir1);
          const ndwi = (green - nir) / (green + nir);

          ndsiSum += ndsi;
          ndwiSum += ndwi;
          clearIndexCount += 1;
          contributedClear += 1;

          // Hall & Riggs (2007) snow/ice mask: NDSI > 0.40 and NIR > 0.11
          if (ndsi > 0.4 && nir > 0.11) {
            classGrid[gIdx] = 3;
          } else if (ndwi > 0.3 && swir1 < 0.1) {
            // McFeeters (1996) glacial water mask excluding snow/bright rock
            classGrid[gIdx] = 4;
          } else {
            classGrid[gIdx] = 2;
          }
        }
      }

      if (contributedClear > 0 || item === picked[0]) {
        granulesUsed.push({
          granuleId: item.entry.id,
          title: item.entry.title,
          mgrsTile: tile,
          acquisitionDate: (item.entry.time_start || "").slice(0, 10),
          cloudCoverPct: item.cloud,
          clearPixelsContributed: contributedClear,
          bandFilesProcessed: ["B03.tif", "B05.tif", "B06.tif", "Fmask.tif"],
        });
      }
    }
  }

  let cloudPixels = 0;
  let barePixels = 0;
  let snowIcePixels = 0;
  let waterPixels = 0;
  let nodataPixels = 0;

  for (let i = 0; i < totalCells; i += 1) {
    const v = classGrid[i];
    if (v === 1) cloudPixels += 1;
    else if (v === 2) barePixels += 1;
    else if (v === 3) snowIcePixels += 1;
    else if (v === 4) waterPixels += 1;
    else nodataPixels += 1;
  }

  const pxToKm2 = (px) => Number(((px * 900) / 1_000_000).toFixed(2));
  const clearPixels = barePixels + snowIcePixels + waterPixels;
  const totalBboxAreaKm2 = pxToKm2(totalCells);
  const clearAreaKm2 = pxToKm2(clearPixels);
  const snowIceAreaKm2 = pxToKm2(snowIcePixels);
  const openWaterAreaKm2 = pxToKm2(waterPixels);
  const cloudMaskedAreaKm2 = pxToKm2(cloudPixels);
  const clearSkyCoveragePct = Number(((clearPixels / totalCells) * 100).toFixed(1));
  const cloudMaskedPct = Number(((cloudPixels / totalCells) * 100).toFixed(1));
  const snowIceFractionOfClearPct =
    clearPixels > 0 ? Number(((snowIcePixels / clearPixels) * 100).toFixed(2)) : null;

  console.log(
    `  => ${epoch.label}: clear=${clearSkyCoveragePct}% (${clearAreaKm2} km²), snow/ice=${snowIceAreaKm2} km² (${snowIceFractionOfClearPct}% of clear), water=${openWaterAreaKm2} km², granules=${granulesUsed.length}`
  );

  return {
    id: epoch.id,
    label: epoch.label,
    year: epoch.year,
    season: epoch.season,
    collectionId: HLSL30_COLLECTION,
    crs: "EPSG:32643 (UTM Zone 43N, 30m x 30m = 900 m²/pixel)",
    bbox: SIACHEN_BBOX_STR,
    totalBboxAreaKm2,
    clearAreaKm2,
    clearSkyCoveragePct,
    cloudMaskedAreaKm2,
    cloudMaskedPct,
    nodataPixels,
    snowIceAreaKm2,
    snowIceFractionOfClearPct,
    openWaterAreaKm2,
    meanClearNdsi: clearIndexCount > 0 ? Number((ndsiSum / clearIndexCount).toFixed(4)) : null,
    meanClearNdwi: clearIndexCount > 0 ? Number((ndwiSum / clearIndexCount).toFixed(4)) : null,
    granulesUsed,
    dataType: "DERIVED",
    processingMethod:
      "HLSL30 v2.0 30m UTM43N mosaic clipped to Siachen bbox (76.75..77.45E, 35.15..35.75N); Fmask cloud/shadow bits 1-3 masked; NDSI=(B03-B06)/(B03+B06)>0.40 & NIR>0.11 for snow/ice; McFeeters NDWI=(B03-B05)/(B03+B05)>0.30 & SWIR1<0.10 for open water.",
    scientificCaveats: [
      "snowIceAreaKm2 measures clear-sky snow & clean ice across the full rectangular 76.75..77.45E, 35.15..35.75N bounding box (not clipped to a single RGI glacier outline).",
      "Winter (January) snow/ice area includes seasonal snowpack on surrounding slopes; July better reflects perennial glacier ice, though debris-covered tongues are under-detected by optical NDSI.",
      "openWaterAreaKm2 represents optical water candidates at 30m resolution and may include braided river channels or shadowed wet surfaces alongside proglacial lakes.",
    ],
  };
}

function parseAtl06Filename(title) {
  // Example: ATL06_20260922154753_01503302_007_01.h5
  const m = title.match(/ATL06_(\d{4})(\d{2})(\d{2})\d{6}_(\d{4})(\d{2})(\d{2})_(\d{3})_/);
  if (!m) return null;
  return {
    date: `${m[1]}-${m[2]}-${m[3]}`,
    rgt: m[4],
    cycle: Number(m[5]),
    region: m[6],
  };
}

function median(sorted) {
  if (!sorted.length) return null;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

/** Downloads and parses a real NASA ICESat-2 ATL06 V007 HDF5 (.h5) file via h5wasm */
async function processAtl06Granule(entry, token, tmpDir) {
  const h5Url = getBandLink(entry, ".h5");
  if (!h5Url) return null;

  const meta = parseAtl06Filename(entry.title || "");
  console.log(`\n[ATL06] Downloading ${entry.title} (${entry.granule_size || "?"} MB)...`);
  const ab = await fetchProtectedBuffer(h5Url, token, 120000);
  const tmpFile = path.join(tmpDir, `${entry.id}.h5`);
  fs.writeFileSync(tmpFile, Buffer.from(ab));

  const beams = ["gt1l", "gt1r", "gt2l", "gt2r", "gt3l", "gt3r"];
  const allHeights = [];
  const allSigmas = [];
  const sampledSegments = []; // kept in memory only for repeat-track collocation
  const beamCounts = {};
  let minLat = 90, maxLat = -90, minLon = 180, maxLon = -180;
  let totalInBbox = 0;

  try {
    const f = new h5wasm.File(tmpFile, "r");
    for (const beam of beams) {
      let group;
      try {
        group = f.get(`${beam}/land_ice_segments`);
      } catch {
        continue;
      }
      if (!group) continue;

      const lats = group.get("latitude")?.value;
      const lons = group.get("longitude")?.value;
      const heights = group.get("h_li")?.value;
      const sigmas = group.get("h_li_sigma")?.value;
      const qa = group.get("atl06_quality_summary")?.value;
      if (!lats || !lons || !heights || !sigmas || !qa) continue;

      let validBeamCount = 0;
      for (let i = 0; i < lats.length; i += 1) {
        const lat = lats[i];
        const lon = lons[i];
        if (
          lat < SIACHEN_BBOX.south ||
          lat > SIACHEN_BBOX.north ||
          lon < SIACHEN_BBOX.west ||
          lon > SIACHEN_BBOX.east
        ) {
          continue;
        }
        totalInBbox += 1;

        const q = qa[i];
        const h = heights[i];
        const s = sigmas[i];

        // Strict ATL06 quality filtering: quality_summary === 0, valid Karakoram elevation range, finite sigma < 5m
        if (q !== 0 || !Number.isFinite(h) || h < 2500 || h > 8200 || !Number.isFinite(s) || s <= 0 || s > 5) {
          continue;
        }

        validBeamCount += 1;
        allHeights.push(h);
        allSigmas.push(s);
        if (lat < minLat) minLat = lat;
        if (lat > maxLat) maxLat = lat;
        if (lon < minLon) minLon = lon;
        if (lon > maxLon) maxLon = lon;

        sampledSegments.push({ beam, lat, lon, h, sigma: s });
      }

      if (validBeamCount > 0) beamCounts[beam] = validBeamCount;
    }
    f.close();
  } finally {
    try {
      fs.unlinkSync(tmpFile);
    } catch {
      // ignore cleanup errors
    }
  }

  if (allHeights.length === 0) {
    console.log(`  => 0 quality-filtered segments inside Siachen bbox (total in bbox=${totalInBbox}).`);
    return null;
  }

  const sortedH = [...allHeights].sort((a, b) => a - b);
  const meanH = allHeights.reduce((a, b) => a + b, 0) / allHeights.length;
  const medH = median(sortedH);
  const meanSigma = allSigmas.reduce((a, b) => a + b, 0) / allSigmas.length;
  const p10 = sortedH[Math.floor(sortedH.length * 0.1)];
  const p90 = sortedH[Math.floor(sortedH.length * 0.9)];

  console.log(
    `  => ${meta?.date} RGT ${meta?.rgt} Cycle ${meta?.cycle}: valid=${allHeights.length}/${totalInBbox} segments, median=${medH.toFixed(1)}m, mean=${meanH.toFixed(1)}m, sigma=${meanSigma.toFixed(3)}m`
  );

  return {
    record: {
      granuleId: entry.id,
      title: entry.title,
      collectionId: ATL06_COLLECTION,
      acquisitionDate: meta?.date || (entry.time_start || "").slice(0, 10),
      rgt: meta?.rgt || "unknown",
      cycle: meta?.cycle ?? null,
      granuleSizeMb: Number((ab.byteLength / (1024 * 1024)).toFixed(2)),
      totalSegmentsInBbox: totalInBbox,
      validQualitySegments: allHeights.length,
      qualityPassRatePct: Number(((allHeights.length / Math.max(1, totalInBbox)) * 100).toFixed(1)),
      beamsWithData: Object.keys(beamCounts),
      beamCounts,
      meanHeightWgs84M: Number(meanH.toFixed(2)),
      medianHeightWgs84M: Number(medH.toFixed(2)),
      p10HeightM: Number(p10.toFixed(2)),
      p90HeightM: Number(p90.toFixed(2)),
      minHeightM: Number(sortedH[0].toFixed(2)),
      maxHeightM: Number(sortedH[sortedH.length - 1].toFixed(2)),
      meanUncertaintySigmaM: Number(meanSigma.toFixed(3)),
      latRange: [Number(minLat.toFixed(4)), Number(maxLat.toFixed(4))],
      lonRange: [Number(minLon.toFixed(4)), Number(maxLon.toFixed(4))],
      dataType: "NASA_OBSERVED",
      processingMethod:
        "Direct HDF5 parsing via h5wasm (libhdf5) of ATL06 V007 /gt{1..3}{l,r}/land_ice_segments; filtered strictly to Siachen bbox (35.15..35.75N, 76.75..77.45E), atl06_quality_summary==0, h_li in [2500,8200]m, h_li_sigma<=5m.",
    },
    segments: sampledSegments,
  };
}

/** Computes spatially collocated repeat-track elevation difference between two ATL06 passes on the SAME RGT */
function computeRepeatTrackChange(earlier, later) {
  const diffs = [];
  const sigmas = [];

  // Index earlier segments by beam + coarse lat bin (0.002 deg ~ 220m)
  const bins = new Map();
  for (const s of earlier.segments) {
    const key = `${s.beam}:${Math.round(s.lat / 0.002)}`;
    if (!bins.has(key)) bins.set(key, []);
    bins.get(key).push(s);
  }

  for (const s2 of later.segments) {
    const baseBin = Math.round(s2.lat / 0.002);
    let best = null;
    let bestDist2 = Infinity;

    for (let b = baseBin - 1; b <= baseBin + 1; b += 1) {
      const list = bins.get(`${s2.beam}:${b}`);
      if (!list) continue;
      for (const s1 of list) {
        const dLat = s2.lat - s1.lat;
        const dLon = (s2.lon - s1.lon) * Math.cos((s2.lat * Math.PI) / 180);
        const distDeg = Math.sqrt(dLat * dLat + dLon * dLon);
        // Match segments within ~150m (0.00135 deg)
        if (distDeg <= 0.00135 && distDeg * distDeg < bestDist2) {
          bestDist2 = distDeg * distDeg;
          best = s1;
        }
      }
    }

    if (best) {
      const dh = s2.h - best.h;
      // Reject extreme slope/cloud outliers (> 30m jump over 1-2 yrs)
      if (Math.abs(dh) <= 30) {
        diffs.push(dh);
        sigmas.push(Math.sqrt(s2.sigma * s2.sigma + best.sigma * best.sigma));
      }
    }
  }

  if (diffs.length < 10) return null;

  const sortedDiffs = [...diffs].sort((a, b) => a - b);
  const medDh = median(sortedDiffs);
  const meanDh = diffs.reduce((a, b) => a + b, 0) / diffs.length;
  const meanPropSigma = sigmas.reduce((a, b) => a + b, 0) / sigmas.length;

  const t1 = Date.parse(earlier.record.acquisitionDate);
  const t2 = Date.parse(later.record.acquisitionDate);
  const years = (t2 - t1) / (365.25 * 24 * 3600 * 1000);
  const annualRate = years > 0.15 ? medDh / years : null;

  return {
    rgt: earlier.record.rgt,
    earlierGranuleId: earlier.record.granuleId,
    earlierDate: earlier.record.acquisitionDate,
    laterGranuleId: later.record.granuleId,
    laterDate: later.record.acquisitionDate,
    elapsedYears: Number(years.toFixed(2)),
    matchedSegmentPairs: diffs.length,
    collocationRadiusM: 150,
    medianDeltaHeightM: Number(medDh.toFixed(2)),
    meanDeltaHeightM: Number(meanDh.toFixed(2)),
    annualizedMedianRateMPerYr: annualRate !== null ? Number(annualRate.toFixed(2)) : null,
    meanPropagatedSigmaM: Number(meanPropSigma.toFixed(3)),
    caveat:
      "Spatially collocated same-RGT along-track difference (WGS84 height). Reflects the specific ground-track transect and seasonal snowpack differences — NOT a glacier-wide geodetic mass balance.",
  };
}

async function main() {
  const token = loadEarthdataToken();
  if (!token) {
    console.error("ERROR: NASA_EARTHDATA_TOKEN not found in process.env or .env.local.");
    process.exit(1);
  }

  await h5wasm.ready;

  const utmGrid = buildSiachenUtmGrid();
  console.log(
    `Siachen UTM43N 30m grid: ${utmGrid.width} x ${utmGrid.height} px (${(
      (utmGrid.width * utmGrid.height * 900) /
      1_000_000
    ).toFixed(2)} km²)`
  );

  // 1. Process all 6 authentic Landsat HLSL30 semi-annual epochs (2024–2026)
  const landsatEpochs = [];
  for (const epoch of EPOCH_WINDOWS) {
    const res = await processHlsl30Epoch(epoch, utmGrid, token);
    landsatEpochs.push(res);
  }

  // 2. Discover & process authentic ICESat-2 ATL06 V007 HDF5 repeat-track pairs (2024–2026)
  console.log("\n[ATL06] Discovering Siachen ICESat-2 ATL06 granules (2024–2026)...");
  const atl06Entries = await queryCmrGranules(
    ATL06_COLLECTION,
    "2024-01-01T00:00:00Z",
    "2026-12-31T23:59:59Z",
    80
  );

  // Group by RGT to find tracks with multi-year repeat passes (2024 vs 2025/2026)
  const byRgt = new Map();
  for (const e of atl06Entries) {
    const meta = parseAtl06Filename(e.title || "");
    if (!meta) continue;
    if (!byRgt.has(meta.rgt)) byRgt.set(meta.rgt, []);
    byRgt.get(meta.rgt).push({ entry: e, meta });
  }

  // Pick up to 2 RGTs that have passes separated by >= 9 months (for genuine repeat-track Δh)
  const selectedAtl06 = [];
  for (const [, list] of byRgt.entries()) {
    list.sort((a, b) => a.meta.date.localeCompare(b.meta.date));
    if (list.length >= 2) {
      const first = list[0];
      const last = list[list.length - 1];
      const days =
        (Date.parse(last.meta.date) - Date.parse(first.meta.date)) / (24 * 3600 * 1000);
      if (days >= 240) {
        selectedAtl06.push(first.entry, last.entry);
        if (selectedAtl06.length >= 4) break;
      }
    }
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "gmews-atl06-"));
  const processedTracks = [];
  try {
    for (const entry of selectedAtl06) {
      const parsed = await processAtl06Granule(entry, token, tmpDir);
      if (parsed) processedTracks.push(parsed);
    }
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // ignore
    }
  }

  // Compute repeat-track collocated Δh pairs
  const repeatTrackChanges = [];
  const tracksByRgt = new Map();
  for (const pt of processedTracks) {
    const rgt = pt.record.rgt;
    if (!tracksByRgt.has(rgt)) tracksByRgt.set(rgt, []);
    tracksByRgt.get(rgt).push(pt);
  }
  for (const list of tracksByRgt.values()) {
    list.sort((a, b) => a.record.acquisitionDate.localeCompare(b.record.acquisitionDate));
    if (list.length >= 2) {
      const chg = computeRepeatTrackChange(list[0], list[list.length - 1]);
      if (chg) repeatTrackChanges.push(chg);
    }
  }

  const output = {
    generatedAt: new Date().toISOString(),
    processor: "scripts/process-nasa-siachen.mjs (geotiff + h5wasm + proj4)",
    region: {
      id: "siachen",
      name: "Siachen Glacier Monitoring Bounding Box",
      bbox: SIACHEN_BBOX_STR,
      crs: "EPSG:32643 (UTM Zone 43N)",
      totalBboxAreaKm2: Number(((utmGrid.width * utmGrid.height * 900) / 1_000_000).toFixed(2)),
    },
    landsatHlsl30Epochs: landsatEpochs,
    icesat2Atl06Tracks: processedTracks.map((p) => p.record),
    icesat2RepeatTrackChanges: repeatTrackChanges,
  };

  const outPath = path.resolve(process.cwd(), "data", "nasa-derived-siachen.json");
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(output, null, 2), "utf8");
  console.log(`\nSaved authentic NASA derived dataset to ${outPath}`);
}

main().catch((err) => {
  console.error("NASA PROCESSING FAILED:", err);
  process.exit(1);
});
