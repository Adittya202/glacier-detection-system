// CLI Verification Script for Authenticated NASA Earthdata Protected File Access
// Tests actual Landsat HLSL30 GeoTIFF (.tif) and ICESat-2 ATL06 HDF5 (.h5) binary retrieval.
// NEVER prints or logs NASA_EARTHDATA_TOKEN.
//
// Usage:
//   1. Configure NASA_EARTHDATA_TOKEN in .env.local (never committed to Git).
//   2. Start server (or let Next.js load .env.local):
//      BASE_URL=http://127.0.0.1:3000 node scripts/verify-protected-access.mjs

import assert from "node:assert/strict";

const BASE_URL = process.env.BASE_URL || "http://127.0.0.1:3000";

async function run() {
  console.log(`Checking server-side auth status at ${BASE_URL}/api/nasa-protected?mode=status ...`);
  const statusRes = await fetch(`${BASE_URL}/api/nasa-protected?mode=status`);
  const statusData = await statusRes.json();
  assert.equal(statusRes.status, 200);
  console.log(`Server authConfigured: ${statusData.authConfigured}`);

  if (!statusData.authConfigured) {
    console.error(
      "\nBLOCKED: NASA_EARTHDATA_TOKEN is not configured in server environment (.env.local or Vercel)."
    );
    console.error("Configure your replacement token in .env.local, restart the Next.js server, and re-run.");
    process.exit(2);
  }

  console.log("\nVerifying actual protected Landsat HLSL30 (.tif) and ICESat-2 ATL06 (.h5) access...");
  const verifyRes = await fetch(`${BASE_URL}/api/nasa-protected?mode=verify&dataset=both`);
  const verifyData = await verifyRes.json();

  // Safety check: confirm no JWT/Bearer token leaked in API response
  const serialized = JSON.stringify(verifyData);
  assert.ok(!serialized.includes("Bearer "), "Token leakage detected!");

  console.log(`\nHTTP ${verifyRes.status} — Overall Status: ${verifyData.status}`);
  for (const item of verifyData.results || []) {
    console.log(`\nDataset: ${item.dataset} (${item.collectionId})`);
    console.log(`  Granule:     ${item.granuleTitle} (${item.granuleId})`);
    console.log(`  Acquired:    ${item.acquisitionDate}`);
    if (item.probe) {
      const sizeMb = item.probe.totalFileBytes
        ? `${(item.probe.totalFileBytes / (1024 * 1024)).toFixed(2)} MB`
        : "N/A";
      console.log(`  HTTP Status: ${item.probe.httpStatus} (${item.probe.redirectHops} redirect hops)`);
      console.log(`  Source URL:  ${item.probe.sourceUrl}`);
      console.log(`  Final Host:  ${item.probe.finalHost}`);
      console.log(`  File Size:   ${sizeMb} (validated first ${item.probe.bytesRead} bytes)`);
      console.log(
        `  Signature:   ${item.probe.signature?.detectedFormat} | valid=${item.probe.signature?.signatureValid} | magic=0x${item.probe.signature?.magicHex}`
      );
      if (item.probe.error) {
        console.log(`  Error:       ${item.probe.error}`);
      }
    } else if (item.discoveryError) {
      console.log(`  Discovery Error: ${item.discoveryError}`);
    }
  }

  assert.equal(verifyRes.status, 200, `Protected verification failed with HTTP ${verifyRes.status}`);
  assert.equal(verifyData.ok, true, "Not all protected datasets verified cleanly");
  console.log("\nALL PROTECTED SCIENTIFIC FILE DOWNLOAD VALIDATIONS PASSED.");
}

run().catch((err) => {
  console.error("\nPROTECTED FILE VERIFICATION FAILED:", err.message || err);
  process.exit(1);
});
