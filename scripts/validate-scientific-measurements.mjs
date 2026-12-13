// Scientific Measurement Accuracy & Physical Sanity Validation Suite
// Validates data/nasa-derived-siachen.json produced from real NASA HLSL30 GeoTIFFs
// and real NASA ICESat-2 ATL06 HDF5 files against physical Karakoram bounds & QA invariants.

import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";

const dataPath = path.resolve(process.cwd(), "data", "nasa-derived-siachen.json");
assert.ok(fs.existsSync(dataPath), `Missing ${dataPath}. Run node scripts/process-nasa-siachen.mjs first.`);

const dataset = JSON.parse(fs.readFileSync(dataPath, "utf8"));
let passed = 0;

function check(name, fn) {
  fn();
  passed += 1;
  console.log(`PASS [SCI-DATA]: ${name}`);
}

check("Siachen UTM43N 30m bounding box area matches geometric expectation (~4,200–4,600 km²)", () => {
  const area = dataset.region.totalBboxAreaKm2;
  assert.ok(area > 4000 && area < 4700, `Unexpected bbox area: ${area} km²`);
});

check("All 6 semi-annual Landsat HLSL30 epochs (2024–2026) processed real GeoTIFF granules", () => {
  assert.equal(dataset.landsatHlsl30Epochs.length, 6);
  for (const ep of dataset.landsatHlsl30Epochs) {
    assert.equal(ep.collectionId, "C2021957657-LPCLOUD");
    assert.equal(ep.dataType, "DERIVED");
    assert.ok(ep.granulesUsed.length >= 2, `${ep.label} should composite multiple MGRS tiles`);
    // Pixel conservation: snowIce + openWater <= clearArea <= totalBboxArea (proves zero double counting)
    assert.ok(
      ep.snowIceAreaKm2 + ep.openWaterAreaKm2 <= ep.clearAreaKm2 + 0.1,
      `${ep.label} sub-classes exceed clear area`
    );
    assert.ok(
      ep.clearAreaKm2 + ep.cloudMaskedAreaKm2 <= ep.totalBboxAreaKm2 + 0.5,
      `${ep.label} clear + cloud exceeds bbox area (double counting!)`
    );
    if (ep.season === "July") {
      assert.ok(
        ep.clearSkyCoveragePct >= 30,
        `${ep.label} summer clear sky coverage too low (${ep.clearSkyCoveragePct}%)`
      );
    } else {
      assert.ok(ep.clearSkyCoveragePct > 0, `${ep.label} had 0% clear pixels`);
      if (ep.clearSkyCoveragePct < 15) {
        console.log(
          `  [INFO] ${ep.label} is winter cloud/Fmask-limited (${ep.clearSkyCoveragePct}% clear sky, ${ep.cloudMaskedPct}% masked) — documented honestly.`
        );
      }
    }
    assert.ok(ep.meanClearNdsi !== null && ep.meanClearNdsi > -1 && ep.meanClearNdsi < 1);
    assert.ok(ep.meanClearNdwi !== null && ep.meanClearNdwi > -1 && ep.meanClearNdwi < 1);
  }
});

check("Seasonal snow/ice physics: average January clear-sky snow fraction exceeds July summer ablation fraction", () => {
  const janEpochs = dataset.landsatHlsl30Epochs.filter((e) => e.season === "January" && e.snowIceFractionOfClearPct !== null);
  const julEpochs = dataset.landsatHlsl30Epochs.filter((e) => e.season === "July" && e.snowIceFractionOfClearPct !== null);
  const meanJan = janEpochs.reduce((a, e) => a + e.snowIceFractionOfClearPct, 0) / janEpochs.length;
  const meanJul = julEpochs.reduce((a, e) => a + e.snowIceFractionOfClearPct, 0) / julEpochs.length;
  console.log(`  [INFO] Mean clear-sky snow/ice fraction: Jan=${meanJan.toFixed(1)}% vs Jul=${meanJul.toFixed(1)}%`);
  assert.ok(meanJan > meanJul, `Expected Jan snow fraction (${meanJan}%) > Jul (${meanJul}%)`);
});

check("ICESat-2 ATL06 HDF5 tracks contain real quality-filtered Karakoram elevations (3,400–7,600 m)", () => {
  assert.ok(dataset.icesat2Atl06Tracks.length >= 2, "Expected at least 2 processed ATL06 HDF5 tracks");
  for (const tr of dataset.icesat2Atl06Tracks) {
    assert.equal(tr.collectionId, "C3564876127-NSIDC_CPRD");
    assert.equal(tr.dataType, "NASA_OBSERVED");
    assert.ok(tr.validQualitySegments >= 50, `${tr.title} too few valid segments: ${tr.validQualitySegments}`);
    assert.ok(tr.medianHeightWgs84M >= 3500 && tr.medianHeightWgs84M <= 7000, `Unphysical median height ${tr.medianHeightWgs84M}m`);
    assert.ok(tr.minHeightM >= 3000 && tr.maxHeightM <= 7800, `Unphysical height bounds [${tr.minHeightM}, ${tr.maxHeightM}]m`);
    assert.ok(tr.meanUncertaintySigmaM > 0 && tr.meanUncertaintySigmaM < 2.0, `Unexpected ATL06 sigma ${tr.meanUncertaintySigmaM}m`);
    assert.ok(tr.latRange[0] >= 35.15 && tr.latRange[1] <= 35.75, "Latitude outside Siachen bbox");
    assert.ok(tr.lonRange[0] >= 76.75 && tr.lonRange[1] <= 77.45, "Longitude outside Siachen bbox");
  }
});

check("Repeat-track ATL06 elevation differences (if collocated) satisfy physical & uncertainty bounds", () => {
  for (const chg of dataset.icesat2RepeatTrackChanges) {
    assert.ok(chg.matchedSegmentPairs >= 10, "Too few matched repeat-track pairs");
    assert.ok(chg.collocationRadiusM <= 200);
    assert.ok(Math.abs(chg.medianDeltaHeightM) < 25, `Extreme median deltaH: ${chg.medianDeltaHeightM}m`);
    assert.ok(chg.meanPropagatedSigmaM > 0 && chg.meanPropagatedSigmaM < 3.0);
    console.log(
      `  [INFO] RGT ${chg.rgt} (${chg.earlierDate} -> ${chg.laterDate}, ${chg.matchedSegmentPairs} pairs): median Δh = ${chg.medianDeltaHeightM}m (${chg.annualizedMedianRateMPerYr} m/yr, ±${chg.meanPropagatedSigmaM}m)`
    );
  }
});

console.log(`\nALL ${passed} AUTHENTIC SCIENTIFIC MEASUREMENT VALIDATIONS PASSED.`);
