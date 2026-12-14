// Automated Scientific Formulas, Risk Engine & GLOF Simulator Unit Tests
// Run with: node scripts/verify-scientific.mjs

import assert from "node:assert/strict";
import {
  INSTRUMENT_BAND_SPECS,
  computeNDSI,
  computeNDWI_McFeeters,
  computeMNDWI_Xu,
  computeNirSwirRatio,
  pixelCountToAreaKm2,
  evaluateRiskAssessment,
  runGlofScenarioSimulation,
} from "../lib/scientific-models.ts";
import {
  isTrustedNasaDataUrl,
  sanitizeSensitiveString,
  validateScientificFileSignature,
} from "../lib/nasa-earthdata-auth.ts";

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`PASS [SCI]: ${name}`);
}

// 1. Instrument-Specific Spectral Bands & Formulas
test("Distinct instrument band specs exist for HLSL30, Landsat C2 L2, MODIS Terra & MODIS Aqua", () => {
  assert.equal(INSTRUMENT_BAND_SPECS.HLSL30.swir1Band.startsWith("B06"), true);
  assert.equal(INSTRUMENT_BAND_SPECS.MODIS_TERRA.swir1Band.startsWith("Band 6"), true);
  assert.equal(INSTRUMENT_BAND_SPECS.MODIS_AQUA.swir1Band.startsWith("Band 7"), true);
});

test("NDSI computes (Green - SWIR1) / (Green + SWIR1) accurately and guards zero denominator", () => {
  const snow = computeNDSI(0.8, 0.1);
  assert.ok(snow !== null && Math.abs(snow - 7 / 9) < 1e-6);
  const rock = computeNDSI(0.2, 0.4);
  assert.ok(rock !== null && Math.abs(rock - (-0.2 / 0.6)) < 1e-6);
  assert.equal(computeNDSI(0, 0), null);
});

test("McFeeters NDWI (Green/NIR) separates water from snow, whereas Xu MNDWI (Green/SWIR1) equals NDSI", () => {
  // Typical snow pixel: Green=0.80, NIR=0.75, SWIR1=0.08
  const snowNdsi = computeNDSI(0.80, 0.08);
  const snowMcFeeters = computeNDWI_McFeeters(0.80, 0.75);
  const snowMndwi = computeMNDWI_Xu(0.80, 0.08);
  assert.ok(snowNdsi !== null && snowNdsi > 0.8);
  assert.ok(snowMcFeeters !== null && snowMcFeeters < 0.1, "Snow should NOT trigger McFeeters NDWI > 0.30");
  assert.ok(snowMndwi !== null && Math.abs(snowMndwi - snowNdsi) < 1e-9, "MNDWI shares Green & SWIR1 with NDSI");

  // Typical clear glacial lake water pixel: Green=0.18, NIR=0.05, SWIR1=0.03
  const waterMcFeeters = computeNDWI_McFeeters(0.18, 0.05);
  assert.ok(waterMcFeeters !== null && waterMcFeeters > 0.5);
  assert.equal(computeNDWI_McFeeters(0, 0), null);
  assert.equal(computeMNDWI_Xu(0, 0), null);
});

test("NIR/SWIR band ratio & pixel-to-km2 conversion", () => {
  const ratio = computeNirSwirRatio(0.6, 0.2);
  assert.ok(ratio !== null && Math.abs(ratio - 3.0) < 1e-9);
  assert.equal(computeNirSwirRatio(0.6, 0), null);
  assert.equal(pixelCountToAreaKm2(1_000_000, 30), 900);
});

// 2. Risk Assessment Engine (4-tier + missing data handling)
test("Risk engine applies conservative max-severity aggregation across 4 provisional tiers", () => {
  const normal = evaluateRiskAssessment({
    lakeExpansion6mPct: 2.0,
    retreatRateMPerYr: 5.0,
    elevationThinningMPerYr: 0.2,
  });
  assert.equal(normal.tier, "Normal");
  assert.equal(normal.provisionalStatus, "PROVISIONAL_UNVALIDATED");

  const watch = evaluateRiskAssessment({
    lakeExpansion6mPct: 7.5,
    retreatRateMPerYr: 5.0,
    elevationThinningMPerYr: 0.2,
  });
  assert.equal(watch.tier, "Watch");

  const warning = evaluateRiskAssessment({
    lakeExpansion6mPct: 16.0,
    retreatRateMPerYr: 8.0,
    elevationThinningMPerYr: 0.2,
  });
  assert.equal(warning.tier, "Warning");

  const critical = evaluateRiskAssessment({
    lakeExpansion6mPct: 2.0,
    retreatRateMPerYr: 55.0,
    elevationThinningMPerYr: 0.2,
  });
  assert.equal(critical.tier, "Critical");
});

test("Risk engine excludes null indicators and never coerces missing measurements to 0", () => {
  const partial = evaluateRiskAssessment({
    lakeExpansion6mPct: null,
    retreatRateMPerYr: 32.0,
    elevationThinningMPerYr: null,
    dataType: "NASA_OBSERVED",
  });
  assert.equal(partial.tier, "Warning");
  assert.equal(partial.availableIndicatorCount, 1);
  assert.equal(partial.missingIndicators.length, 2);
  assert.equal(partial.insufficientEvidence, false);
  assert.equal(partial.confidence, "Low");

  const allMissing = evaluateRiskAssessment({
    lakeExpansion6mPct: null,
    retreatRateMPerYr: null,
    elevationThinningMPerYr: null,
  });
  assert.equal(allMissing.tier, "Normal");
  assert.equal(allMissing.insufficientEvidence, true);
  assert.equal(allMissing.availableIndicatorCount, 0);
  assert.equal(allMissing.confidence, "Low");
});

// 3. GLOF Experimental Scenario Simulator (Froehlich 2008 + Manning-Strickler)
test("GLOF simulator dynamically updates peak Q, hydrograph, and Manning-Strickler arrival times", () => {
  const moderate = runGlofScenarioSimulation({
    breachWidthM: 48,
    waterHeadM: 16,
    impulseWaveM: 4,
    reservoirStorageMillionM3: 32,
    manningN: 0.065,
  });
  const extreme = runGlofScenarioSimulation({
    breachWidthM: 124,
    waterHeadM: 32,
    impulseWaveM: 20,
    reservoirStorageMillionM3: 104.5,
    manningN: 0.055,
  });

  assert.equal(moderate.validationStatus, "EXPERIMENTAL_SCENARIO_SIMULATOR");
  assert.equal(moderate.isValidatedForEvacuation, false);
  assert.ok(extreme.peakDischargeM3s > moderate.peakDischargeM3s * 2);
  assert.ok(extreme.settlements[4].velocityMs > moderate.settlements[4].velocityMs);
  assert.ok(extreme.settlements[4].arrivalMinutes < moderate.settlements[4].arrivalMinutes);
  assert.equal(moderate.hydrograph.length, 28);
});

// 4. NASA Earthdata Auth Security & Binary Signature Validation Tests
test("NASA URL allowlist permits Earthdata Cloud HTTPS and rejects untrusted/HTTP hosts", () => {
  assert.equal(
    isTrustedNasaDataUrl(
      "https://data.lpdaac.earthdatacloud.nasa.gov/lp-prod-protected/HLSL30.020/sample.B03.tif"
    ).valid,
    true
  );
  assert.equal(
    isTrustedNasaDataUrl(
      "https://data.nsidc.earthdatacloud.nasa.gov/nsidc-cumulus-prod-protected/ATLAS/ATL06/sample.h5"
    ).valid,
    true
  );
  assert.equal(isTrustedNasaDataUrl("http://data.lpdaac.earthdatacloud.nasa.gov/sample.tif").valid, false);
  assert.equal(isTrustedNasaDataUrl("https://evil.example.com/steal-token").valid, false);
  assert.equal(isTrustedNasaDataUrl("http://169.254.169.254/latest/meta-data").valid, false);
});

test("Binary signature validator distinguishes GeoTIFF, HDF5, and HTML login redirects", () => {
  const geoTiff = validateScientificFileSignature(new Uint8Array([0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00]), "geotiff");
  assert.equal(geoTiff.detectedFormat, "GeoTIFF");
  assert.equal(geoTiff.signatureValid, true);

  const hdf5 = validateScientificFileSignature(
    new Uint8Array([0x89, 0x48, 0x44, 0x46, 0x0d, 0x0a, 0x1a, 0x0a]),
    "hdf5"
  );
  assert.equal(hdf5.detectedFormat, "HDF5");
  assert.equal(hdf5.signatureValid, true);

  const htmlLogin = validateScientificFileSignature(
    new TextEncoder().encode("<!DOCTYPE html><html><title>Earthdata Login</title></html>"),
    "geotiff"
  );
  assert.equal(htmlLogin.detectedFormat, "HTML_LOGIN_PAGE");
  assert.equal(htmlLogin.signatureValid, false);
});

test("Secret sanitizer strips Bearer tokens and JWTs before logging/responses", () => {
  const cleaned = sanitizeSensitiveString("Failed with Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abc123def456");
  assert.ok(!cleaned.includes("eyJhbGciOiJIUzI1NiJ9"));
  assert.ok(cleaned.includes("[REDACTED]"));
});

console.log(`\nALL ${passed} SCIENTIFIC & AUTH SECURITY UNIT TESTS PASSED.`);
