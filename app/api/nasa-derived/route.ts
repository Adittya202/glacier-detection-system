import { NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import type { NasaDerivedSiachenDataset } from "@/lib/nasa-derived-types";

export async function GET() {
  const dataPath = path.resolve(process.cwd(), "data", "nasa-derived-siachen.json");
  if (!fs.existsSync(dataPath)) {
    return NextResponse.json(
      {
        available: false,
        status: "UNAVAILABLE",
        message:
          "Processed GeoTIFF/HDF5 dataset has not been generated yet. Run `node scripts/process-nasa-siachen.mjs` with NASA_EARTHDATA_TOKEN configured.",
        dataset: null,
      },
      { status: 404 }
    );
  }

  try {
    const raw = fs.readFileSync(dataPath, "utf8");
    const dataset = JSON.parse(raw) as NasaDerivedSiachenDataset;
    return NextResponse.json({
      available: true,
      status: "DERIVED",
      dataset,
    });
  } catch (err) {
    return NextResponse.json(
      {
        available: false,
        status: "UNAVAILABLE",
        error: err instanceof Error ? err.message : "Failed to read derived dataset.",
        dataset: null,
      },
      { status: 500 }
    );
  }
}
