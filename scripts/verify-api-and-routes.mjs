// End-to-End API & Frontend Route Verification Script
// Expects a running Next.js server at BASE_URL (default http://127.0.0.1:3000)

import assert from "node:assert/strict";

const BASE_URL = process.env.BASE_URL || "http://127.0.0.1:3000";
const REQUIRE_LIVE_NASA = process.env.REQUIRE_LIVE_NASA === "1";

const ROUTES = [
  "/",
  "/dashboard",
  "/investigate",
  "/glof-modeling",
  "/glaciers",
  "/observations",
  "/alerts",
  "/time-series",
  "/pipeline",
  "/data-sources",
  "/briefings",
  "/docs",
];

let passed = 0;

async function test(name, fn) {
  await fn();
  passed += 1;
  console.log(`PASS [E2E]: ${name}`);
}

async function run() {
  // 1. Verify all 12 UI routes render HTTP 200 cleanly
  for (const route of ROUTES) {
    await test(`Route GET ${route} returns HTTP 200 without Next error overlay`, async () => {
      const res = await fetch(`${BASE_URL}${route}`);
      assert.equal(res.status, 200, `Expected 200 for ${route}, got ${res.status}`);
      const html = await res.text();
      assert.ok(!html.includes("Application error: a client-side exception"), `Client error on ${route}`);
      assert.ok(!html.includes("__next_error__"), `Next error boundary rendered on ${route}`);
    });
  }

  // 2. Verify /api/observations
  await test("GET /api/observations returns unified provenance schema & honest gaps", async () => {
    const res = await fetch(`${BASE_URL}/api/observations?glacierId=siachen`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.meta.system, "GMEWS");
    assert.ok(Array.isArray(data.historicalSnapshots) && data.historicalSnapshots.length === 20);
    assert.equal(data.summary.availableSnapshotsCount, 16);
    assert.equal(data.summary.unavailableSnapshotsCount, 4);
    assert.ok(Array.isArray(data.provenanceObservations) && data.provenanceObservations.length === 60);
    assert.equal(data.verifiedCollections.HLSL30.conceptId, "C2021957657-LPCLOUD");
    assert.equal(data.verifiedCollections.ATL06.conceptId, "C3564876127-NSIDC_CPRD");
    assert.equal(data.verifiedCollections.ATL08.conceptId, "C3565574177-NSIDC_CPRD");
    const snap2026 = data.historicalSnapshots.find((r) => r.id === "siachen-2026-07");
    assert.equal(snap2026.retrievalStatus, "UNAVAILABLE");
    assert.equal(snap2026.glacierAreaKm2, null);
    const snap2017 = data.historicalSnapshots.find((r) => r.id === "siachen-2017-01");
    assert.equal(snap2017.dataType, "SYNTHETIC");
    assert.equal(snap2017.meanSurfaceElevationM, null);
  });

  // 3. Verify /api/nasa-search strict validation (400 errors)
  await test("GET /api/nasa-search rejects invalid bbox with HTTP 400", async () => {
    const res = await fetch(`${BASE_URL}/api/nasa-search?bbox=invalid&dataset=Landsat%208`);
    assert.equal(res.status, 400);
    const data = await res.json();
    assert.ok(data.error);
  });

  await test("GET /api/nasa-search rejects inverted dates with HTTP 400", async () => {
    const res = await fetch(
      `${BASE_URL}/api/nasa-search?startDate=2026-06-01&endDate=2025-01-01&dataset=Landsat%208`
    );
    assert.equal(res.status, 400);
  });

  await test("GET /api/nasa-search rejects unsupported dataset with HTTP 400", async () => {
    const res = await fetch(`${BASE_URL}/api/nasa-search?dataset=Sentinel-99`);
    assert.equal(res.status, 400);
  });

  // 3a. Verify /api/nasa-protected security & honest unauthenticated behavior
  await test("GET /api/nasa-protected?mode=status reports authConfigured cleanly without secrets", async () => {
    const res = await fetch(`${BASE_URL}/api/nasa-protected?mode=status`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.requiredEnvVar, "NASA_EARTHDATA_TOKEN");
    assert.equal(typeof data.authConfigured, "boolean");
    assert.ok(!JSON.stringify(data).includes("Bearer"));
  });

  await test("GET /api/nasa-protected?mode=probe blocks untrusted non-NASA hosts (SSRF protection)", async () => {
    const res = await fetch(
      `${BASE_URL}/api/nasa-protected?mode=probe&url=${encodeURIComponent("https://evil.example.com/secret.tif")}`
    );
    assert.equal(res.status, 400);
    const data = await res.json();
    assert.equal(data.ok, false);
    assert.equal(data.probe.code, "INVALID_URL");
  });

  await test("GET /api/nasa-protected?mode=verify returns HTTP 401 AUTH_NOT_CONFIGURED when token unset", async () => {
    const statusRes = await fetch(`${BASE_URL}/api/nasa-protected?mode=status`);
    const statusData = await statusRes.json();
    if (!statusData.authConfigured) {
      const res = await fetch(`${BASE_URL}/api/nasa-protected?mode=verify&dataset=both`);
      assert.equal(res.status, 401);
      const data = await res.json();
      assert.equal(data.ok, false);
      assert.equal(data.status, "AUTH_NOT_CONFIGURED");
    }
  });

  // 3b. Verify offline resilience when NASA CMR is unreachable (never returns synthetic granules!)
  if (!REQUIRE_LIVE_NASA) {
    await test("Offline mode: GET /api/nasa-search returns honest HTTP 502/504 with 0 granules (no synthetic fallback)", async () => {
      const res = await fetch(
        `${BASE_URL}/api/nasa-search?dataset=Landsat%208&startDate=2025-01-01&endDate=2026-12-31&pageSize=3`
      );
      assert.ok(res.status === 502 || res.status === 504, `Expected 502/504 offline, got ${res.status}`);
      const data = await res.json();
      assert.equal(data.status, "UNAVAILABLE");
      assert.equal(data.granules.length, 0);
      assert.ok(data.error);
    });

    await test("Offline mode: GET /api/system-status reports OFFLINE cleanly without secrets", async () => {
      const res = await fetch(`${BASE_URL}/api/system-status`);
      assert.equal(res.status, 200);
      const data = await res.json();
      assert.equal(data.status, "OFFLINE");
      assert.equal(data.authConfigured, false);
    });
  }

  // 4. Verify live NASA CMR integration & caching & pagination & empty results
  if (REQUIRE_LIVE_NASA) {
    let l8Page1Ids = [];

    await test("GET /api/nasa-search live Landsat 8 query returns authentic HLSL30 granules", async () => {
      const res = await fetch(
        `${BASE_URL}/api/nasa-search?dataset=Landsat%208&startDate=2025-01-01&endDate=2026-12-31&page=1&pageSize=3`
      );
      assert.equal(res.status, 200);
      const data = await res.json();
      assert.equal(data.status, "LIVE");
      assert.ok(data.totalHits > 100, `Expected >100 L8 hits, got ${data.totalHits}`);
      assert.equal(data.granules.length, 3);
      assert.equal(data.granules[0].collectionId, "C2021957657-LPCLOUD");
      assert.equal(data.granules[0].platform, "LANDSAT-8");
      assert.equal(data.granules[0].dataType, "NASA_OBSERVED");
      l8Page1Ids = data.granules.map((g) => g.id);
    });

    await test("GET /api/nasa-search duplicate query returns status CACHED (not LIVE)", async () => {
      const res = await fetch(
        `${BASE_URL}/api/nasa-search?dataset=Landsat%208&startDate=2025-01-01&endDate=2026-12-31&page=1&pageSize=3`
      );
      assert.equal(res.status, 200);
      const data = await res.json();
      assert.equal(data.status, "CACHED");
      assert.equal(data.granules[0].retrievalStatus, "CACHED");
    });

    await test("GET /api/nasa-search pagination page=2 returns distinct granules", async () => {
      const res = await fetch(
        `${BASE_URL}/api/nasa-search?dataset=Landsat%208&startDate=2025-01-01&endDate=2026-12-31&page=2&pageSize=3`
      );
      assert.equal(res.status, 200);
      const data = await res.json();
      assert.equal(data.page, 2);
      const page2Ids = data.granules.map((g) => g.id);
      assert.ok(page2Ids.every((id) => !l8Page1Ids.includes(id)), "Page 2 granules must differ from Page 1");
    });

    await test("GET /api/nasa-search live Landsat 9 separates platform LANDSAT-9", async () => {
      const res = await fetch(
        `${BASE_URL}/api/nasa-search?dataset=Landsat%209&startDate=2025-01-01&endDate=2026-12-31&pageSize=3`
      );
      assert.equal(res.status, 200);
      const data = await res.json();
      assert.ok(data.totalHits > 100);
      assert.equal(data.granules[0].platform, "LANDSAT-9");
    });

    await test("GET /api/nasa-search live ICESat-2 ATL06 & ATL08 use distinct verified collections", async () => {
      const r6 = await fetch(
        `${BASE_URL}/api/nasa-search?dataset=ICESat-2&startDate=2024-01-01&endDate=2026-12-31&pageSize=2`
      );
      assert.equal(r6.status, 200);
      const d6 = await r6.json();
      assert.ok(d6.totalHits > 20);
      assert.equal(d6.granules[0].collectionId, "C3564876127-NSIDC_CPRD");

      const r8 = await fetch(
        `${BASE_URL}/api/nasa-search?dataset=ICESat-2%20ATL08&startDate=2024-01-01&endDate=2026-12-31&pageSize=2`
      );
      assert.equal(r8.status, 200);
      const d8 = await r8.json();
      assert.ok(d8.totalHits > 20);
      assert.equal(d8.granules[0].collectionId, "C3565574177-NSIDC_CPRD");
    });

    await test("GET /api/nasa-search live MODIS Terra MOD10A1 returns authentic granules", async () => {
      const res = await fetch(
        `${BASE_URL}/api/nasa-search?dataset=MODIS&startDate=2026-01-01&endDate=2026-12-31&pageSize=2`
      );
      assert.equal(res.status, 200);
      const data = await res.json();
      assert.ok(data.totalHits > 100);
      assert.equal(data.granules[0].collectionId, "C3835767770-NSIDC_CPRD");
    });

    await test("GET /api/nasa-search pre-launch 2017 ICESat-2 returns 0 granules & UNAVAILABLE (no synthetic fallback)", async () => {
      const res = await fetch(
        `${BASE_URL}/api/nasa-search?dataset=ICESat-2&startDate=2017-01-01&endDate=2017-12-31&pageSize=5`
      );
      assert.equal(res.status, 200);
      const data = await res.json();
      assert.equal(data.status, "UNAVAILABLE");
      assert.equal(data.totalHits, 0);
      assert.equal(data.granules.length, 0);
    });

    await test("GET /api/system-status returns live OPERATIONAL NASA CMR probe & exposes no token", async () => {
      const res = await fetch(`${BASE_URL}/api/system-status`);
      assert.equal(res.status, 200);
      const data = await res.json();
      assert.equal(data.status, "OPERATIONAL");
      assert.ok(data.totalVerifiedGranules > 1000);
      assert.ok(typeof data.latestAcquisitionDate === "string" && data.latestAcquisitionDate.length === 10);
      assert.equal(typeof data.authConfigured, "boolean");
      assert.ok(!JSON.stringify(data).includes("Bearer"));
    });

    await test("GET /api/nasa-derived serves authentic GeoTIFF & HDF5 processed Siachen dataset", async () => {
      const res = await fetch(`${BASE_URL}/api/nasa-derived`);
      assert.equal(res.status, 200);
      const data = await res.json();
      assert.equal(data.available, true);
      assert.equal(data.dataset.landsatHlsl30Epochs.length, 6);
      assert.ok(data.dataset.icesat2Atl06Tracks.length >= 2);
    });
  }

  console.log(`\nALL ${passed} E2E ROUTE & API TESTS PASSED.`);
}

run().catch((err) => {
  console.error("E2E TEST FAILED:", err);
  process.exit(1);
});
