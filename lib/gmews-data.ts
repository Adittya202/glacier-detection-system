// Unified Single Source of Truth for GMEWS (Glacier Monitoring & Early Warning System)
// Team Poco • AI Congress
// Verified NASA CMR Collection IDs confirmed live on 2026-12-13 UTC.

import {
  RISK_TIER_DEFINITIONS,
  evaluateRiskAssessment,
  type DataProvenanceType,
  type RetrievalStatus,
  type RiskAssessmentResult,
  type RiskTier,
} from "./scientific-models";

export {
  RISK_TIER_DEFINITIONS,
  evaluateRiskAssessment,
  type DataProvenanceType,
  type RetrievalStatus,
  type RiskAssessmentResult,
  type RiskTier,
};

export type NasaDatasetName = "Landsat 8" | "Landsat 9" | "ICESat-2" | "MODIS";

// Verified NASA CMR Collection Concept IDs (confirmed live 2026-12-13 UTC)
export const VERIFIED_NASA_COLLECTIONS = {
  HLSL30: {
    conceptId: "C2021957657-LPCLOUD",
    shortName: "HLSL30",
    version: "2.0",
    provider: "LPCLOUD",
    title: "HLS Landsat Operational Land Imager Surface Reflectance and TOA Brightness Daily Global 30m v2.0",
    startDate: "2013-04-11",
    platforms: ["LANDSAT-8", "LANDSAT-9"] as const,
    spatialResolution: "30 m (MGRS UTM tiles)",
    revisitCadence: "16 days per satellite (8 days combined L8+L9)",
    metadataPublic: true,
    browsePublic: true,
    rawScienceRequiresAuth: true,
  },
  ATL06: {
    conceptId: "C3564876127-NSIDC_CPRD",
    shortName: "ATL06",
    version: "007",
    provider: "NSIDC_CPRD",
    title: "ATLAS/ICESat-2 L3A Land Ice Height V007",
    startDate: "2018-10-14",
    platforms: ["ICESat-2"] as const,
    spatialResolution: "0.7 m along-track / 40 m posted segments (6 laser beams)",
    revisitCadence: "91 days exact repeat",
    metadataPublic: true,
    browsePublic: true,
    rawScienceRequiresAuth: true,
  },
  ATL08: {
    conceptId: "C3565574177-NSIDC_CPRD",
    shortName: "ATL08",
    version: "007",
    provider: "NSIDC_CPRD",
    title: "ATLAS/ICESat-2 L3A Land and Vegetation Height V007",
    startDate: "2018-10-14",
    platforms: ["ICESat-2"] as const,
    spatialResolution: "100 m along-track segments",
    revisitCadence: "91 days exact repeat",
    metadataPublic: true,
    browsePublic: true,
    rawScienceRequiresAuth: true,
  },
  MOD10A1: {
    conceptId: "C3835767770-NSIDC_CPRD",
    shortName: "MOD10A1",
    version: "007",
    provider: "NSIDC_CPRD",
    title: "MODIS/Terra Snow Cover Daily L3 Global 500m SIN Grid V007",
    startDate: "2000-02-24",
    platforms: ["Terra"] as const,
    spatialResolution: "500 m (Sinusoidal Tile h24v05 for Siachen)",
    revisitCadence: "Daily (1–2 days)",
    metadataPublic: true,
    browsePublic: true,
    rawScienceRequiresAuth: true,
  },
  MYD10A1: {
    conceptId: "C3870558188-NSIDC_CPRD",
    shortName: "MYD10A1",
    version: "007",
    provider: "NSIDC_CPRD",
    title: "MODIS/Aqua Snow Cover Daily L3 Global 500m SIN Grid V007",
    startDate: "2002-07-04",
    platforms: ["Aqua"] as const,
    spatialResolution: "500 m (Sinusoidal Tile h24v05 for Siachen)",
    revisitCadence: "Daily (1–2 days)",
    metadataPublic: true,
    browsePublic: true,
    rawScienceRequiresAuth: true,
  },
  MOD09GA: {
    conceptId: "C2202497474-LPCLOUD",
    shortName: "MOD09GA",
    version: "061",
    provider: "LPCLOUD",
    title: "MODIS/Terra Surface Reflectance Daily L2G Global 1km and 500m SIN Grid V061",
    startDate: "2000-02-24",
    platforms: ["Terra"] as const,
    spatialResolution: "500 m / 1 km (Sinusoidal Tile h24v05)",
    revisitCadence: "Daily (1–2 days)",
    metadataPublic: true,
    browsePublic: true,
    rawScienceRequiresAuth: true,
  },
} as const;

export interface NasaDataSourceSpec {
  id: string;
  name: NasaDatasetName;
  agency: string;
  purpose: string;
  spatialResolution: string;
  revisitCadence: string;
  verifiedCollectionIds: string[];
  cmrShortNames: string[];
  primaryIndices: string[];
  metadataAccess: "Public (No Auth)";
  rawDownloadAccess: "Requires NASA_EARTHDATA_TOKEN";
  limitations: string;
}

export const NASA_DATA_SOURCES: NasaDataSourceSpec[] = [
  {
    id: "landsat-8",
    name: "Landsat 8",
    agency: "NASA LP DAAC / USGS (HLSL30 v2.0)",
    purpose: "30 m surface reflectance for glacier boundary (NDSI) and glacial lake (NDWI) mapping.",
    spatialResolution: "30 m multispectral (MGRS UTM)",
    revisitCadence: "16 days (8 days combined with Landsat 9)",
    verifiedCollectionIds: [VERIFIED_NASA_COLLECTIONS.HLSL30.conceptId],
    cmrShortNames: ["HLSL30 (platform=LANDSAT-8)"],
    primaryIndices: ["NDSI (B03/B06)", "NDWI (B03/B05)", "FCC", "Fmask QA"],
    metadataAccess: "Public (No Auth)",
    rawDownloadAccess: "Requires NASA_EARTHDATA_TOKEN",
    limitations: "Optical sensor blocked by cloud cover; raw .tif bands require Earthdata Bearer token.",
  },
  {
    id: "landsat-9",
    name: "Landsat 9",
    agency: "NASA LP DAAC / USGS (HLSL30 v2.0)",
    purpose: "Collection-2-derived 30 m surface reflectance (launched Sep 2021) for semi-annual area change.",
    spatialResolution: "30 m multispectral (MGRS UTM)",
    revisitCadence: "16 days (8 days combined with Landsat 8)",
    verifiedCollectionIds: [VERIFIED_NASA_COLLECTIONS.HLSL30.conceptId],
    cmrShortNames: ["HLSL30 (platform=LANDSAT-9)"],
    primaryIndices: ["NDSI (B03/B06)", "NDWI (B03/B05)", "FCC", "Fmask QA"],
    metadataAccess: "Public (No Auth)",
    rawDownloadAccess: "Requires NASA_EARTHDATA_TOKEN",
    limitations: "Operational from late 2021 onward; cloud-free compositing required in Karakoram.",
  },
  {
    id: "icesat-2",
    name: "ICESat-2",
    agency: "NASA NSIDC DAAC (ATL06 / ATL08 V007)",
    purpose: "Six-beam photon-counting laser altimetry for glacier surface height transects (from Oct 14, 2018).",
    spatialResolution: "0.7 m along-track / 40 m posted land-ice segments",
    revisitCadence: "91 days exact repeat (~22–29 intersecting tracks/yr over Siachen)",
    verifiedCollectionIds: [
      VERIFIED_NASA_COLLECTIONS.ATL06.conceptId,
      VERIFIED_NASA_COLLECTIONS.ATL08.conceptId,
    ],
    cmrShortNames: ["ATL06 V007", "ATL08 V007"],
    primaryIndices: ["Land Ice Height (h_li)", "h_li_sigma Uncertainty", "atl06_quality_summary"],
    metadataAccess: "Public (No Auth)",
    rawDownloadAccess: "Requires NASA_EARTHDATA_TOKEN",
    limitations: "Zero data before Oct 14, 2018; narrow ground tracks are NOT glacier-wide averages.",
  },
  {
    id: "modis",
    name: "MODIS",
    agency: "NASA NSIDC & LP DAAC (Terra & Aqua)",
    purpose: "Daily regional 500 m snow-cover extent (NDSI_Snow_Cover) and surface reflectance across Karakoram.",
    spatialResolution: "500 m (Sinusoidal Tile h24v05 for Siachen)",
    revisitCadence: "Daily (1–2 days)",
    verifiedCollectionIds: [
      VERIFIED_NASA_COLLECTIONS.MOD10A1.conceptId,
      VERIFIED_NASA_COLLECTIONS.MYD10A1.conceptId,
      VERIFIED_NASA_COLLECTIONS.MOD09GA.conceptId,
    ],
    cmrShortNames: ["MOD10A1 V007", "MYD10A1 V007", "MOD09GA V061"],
    primaryIndices: ["NDSI_Snow_Cover", "Snow_Albedo_Daily_Tile"],
    metadataAccess: "Public (No Auth)",
    rawDownloadAccess: "Requires NASA_EARTHDATA_TOKEN",
    limitations: "500 m resolution is too coarse for individual proglacial lake or snout delineation.",
  },
];

// ============================================================================
// STANDARDIZED OBSERVATION PROVENANCE RECORD
// ============================================================================

export interface ProvenanceObservation {
  id: string;
  glacierId: string;
  observationDate: string;
  dataset: string;
  collectionId: string;
  granuleId: string | null;
  measurementType: string;
  value: number | null;
  unit: string;
  source: string;
  dataType: DataProvenanceType;
  retrievalStatus: RetrievalStatus;
  confidence: "High" | "Moderate" | "Low";
  uncertainty: string;
  processingMethod: string;
  lastUpdated: string;
}

export interface GlacierRegion {
  id: string;
  name: string;
  code: string;
  region: string;
  isPrimaryFocus: boolean;
  coords: string;
  lat: number;
  lon: number;
  bbox: string; // west,south,east,north
  areaKm2: number;
  glacialLakeAreaKm2: number;
  meanElevationM: number;
  metrics: {
    lakeExpansion6mPct: number | null;
    retreatRateMPerYr: number | null;
    elevationThinningMPerYr: number | null;
  };
  riskTier: RiskTier;
  dataType: DataProvenanceType;
  description: string;
  datasets: NasaDatasetName[];
}

export const GLACIER_REGIONS: GlacierRegion[] = [
  {
    id: "siachen",
    name: "Siachen Glacier",
    code: "GL-SIACHEN-01",
    region: "Eastern Karakoram",
    isPrimaryFocus: true,
    coords: "35.42° N, 77.10° E",
    lat: 35.42,
    lon: 77.1,
    bbox: "76.75,35.15,77.45,35.75",
    areaKm2: 712.0,
    glacialLakeAreaKm2: 2.74,
    meanElevationM: 5366.6,
    metrics: {
      lakeExpansion6mPct: 15.1,
      retreatRateMPerYr: 26.2,
      elevationThinningMPerYr: 1.56,
    },
    riskTier: "Warning",
    dataType: "SYNTHETIC",
    description:
      "Primary GMEWS monitoring region (35.42° N, 77.10° E). Live NASA CMR granule coverage verified across HLSL30, ATL06/ATL08, and MODIS; numerical area/elevation metrics remain demonstration baselines pending raster processing.",
    datasets: ["Landsat 8", "Landsat 9", "ICESat-2", "MODIS"],
  },
  {
    id: "imja",
    name: "Imja Glacier & Imja Tsho",
    code: "GL-KHUMBU-03",
    region: "Khumbu Himalaya, Nepal",
    isPrimaryFocus: false,
    coords: "27.90° N, 86.93° E",
    lat: 27.9,
    lon: 86.93,
    bbox: "86.85,27.84,87.02,27.96",
    areaKm2: 34.8,
    glacialLakeAreaKm2: 1.62,
    meanElevationM: 5010,
    metrics: {
      lakeExpansion6mPct: 32.5,
      retreatRateMPerYr: 54.0,
      elevationThinningMPerYr: 2.65,
    },
    riskTier: "Critical",
    dataType: "SYNTHETIC",
    description:
      "Reference Himalayan moraine-dammed lake basin with verified NASA CMR coverage (479 HLSL30, 26 ATL06, 1,025 MOD10A1 granules in 2024–2026). Risk metrics are demonstration inputs.",
    datasets: ["Landsat 8", "Landsat 9", "ICESat-2", "MODIS"],
  },
  {
    id: "trakarding",
    name: "Trakarding Glacier & Tsho Rolpa",
    code: "GL-ROLWALING-02",
    region: "Rolwaling Valley, Nepal",
    isPrimaryFocus: false,
    coords: "27.86° N, 86.48° E",
    lat: 27.86,
    lon: 86.48,
    bbox: "86.40,27.80,86.56,27.92",
    areaKm2: 28.4,
    glacialLakeAreaKm2: 1.54,
    meanElevationM: 4580,
    metrics: {
      lakeExpansion6mPct: 16.2,
      retreatRateMPerYr: 31.0,
      elevationThinningMPerYr: 1.72,
    },
    riskTier: "Warning",
    dataType: "SYNTHETIC",
    description:
      "Reference Rolwaling Valley glacier-lake system with verified NASA CMR coverage (119 HLSL30, 29 ATL06, 1,025 MOD10A1 granules in 2024–2026). Risk metrics are demonstration inputs.",
    datasets: ["Landsat 8", "Landsat 9", "ICESat-2", "MODIS"],
  },
  {
    id: "gangotri",
    name: "Gangotri Glacier",
    code: "GL-GARHWAL-01",
    region: "Garhwal Himalaya, India",
    isPrimaryFocus: false,
    coords: "30.92° N, 79.08° E",
    lat: 30.92,
    lon: 79.08,
    bbox: "78.95,30.78,79.22,31.02",
    areaKm2: 143.6,
    glacialLakeAreaKm2: 0.78,
    meanElevationM: 4720,
    metrics: {
      lakeExpansion6mPct: 9.4,
      retreatRateMPerYr: 19.5,
      elevationThinningMPerYr: 1.12,
    },
    riskTier: "Watch",
    dataType: "SYNTHETIC",
    description:
      "Reference Garhwal Himalaya trunk glacier with verified NASA CMR coverage (513 HLSL30, 35 ATL06, 1,031 MOD10A1 granules in 2024–2026). Risk metrics are demonstration inputs.",
    datasets: ["Landsat 8", "Landsat 9", "ICESat-2", "MODIS"],
  },
  {
    id: "baltoro",
    name: "Baltoro Glacier",
    code: "GL-KARAKORAM-05",
    region: "Central Karakoram",
    isPrimaryFocus: false,
    coords: "35.74° N, 76.38° E",
    lat: 35.74,
    lon: 76.38,
    bbox: "76.10,35.58,76.68,35.88",
    areaKm2: 524.0,
    glacialLakeAreaKm2: 1.15,
    meanElevationM: 4860,
    metrics: {
      lakeExpansion6mPct: 3.4,
      retreatRateMPerYr: 6.2,
      elevationThinningMPerYr: 0.34,
    },
    riskTier: "Normal",
    dataType: "SYNTHETIC",
    description:
      "Reference Central Karakoram glacier with verified NASA CMR coverage (507 HLSL30, 64 ATL06, 1,031 MOD10A1 granules in 2024–2026). Risk metrics are demonstration inputs.",
    datasets: ["Landsat 8", "Landsat 9", "ICESat-2", "MODIS"],
  },
];

// ============================================================================
// HISTORICAL 6-MONTH SNAPSHOTS (2017–2026) WITH EXPLICIT PROVENANCE & GAPS
// - 2017–2024 mass balance & facies are preserved from presentation baseline and
//   explicitly marked UNVERIFIED / SYNTHETIC (no verified DOI citation yet).
// - ICESat-2 elevation is null in 2017 and Jan 2018 (pre-launch: science began Oct 14, 2018).
// - 2025–2026 processed metrics are explicitly null (UNAVAILABLE) — no extrapolation!
// ============================================================================

export interface SiachenFaciesBreakdown {
  fpzPct: number;
  wszPct: number;
  bizPct: number;
  dcizPct: number;
  totalAblationPct: number;
}

export interface HistoricalSnapshot {
  id: string;
  glacierId: string;
  date: string;
  label: string;
  year: number;
  season: "January" | "July";
  glacierAreaKm2: number | null;
  glacialLakeAreaKm2: number | null;
  meanSurfaceElevationM: number | null;
  massBalanceMweYr: number | null;
  lakeExpansion6mPct: number | null;
  retreatRateMPerYr: number | null;
  elevationThinningMPerYr: number | null;
  riskTier: RiskTier;
  facies: SiachenFaciesBreakdown | null;
  dataSources: NasaDatasetName[];
  dataType: DataProvenanceType;
  retrievalStatus: RetrievalStatus;
  provenanceNote: string;
  uncertainty: string;
}

export const SIACHEN_HISTORICAL_RECORDS: HistoricalSnapshot[] = [
  {
    id: "siachen-2017-01",
    glacierId: "siachen",
    date: "2017-01-15",
    label: "Jan 2017",
    year: 2017,
    season: "January",
    glacierAreaKm2: 721.4,
    glacialLakeAreaKm2: 1.42,
    meanSurfaceElevationM: null, // ICESat-2 pre-launch (launched Sep 2018)
    massBalanceMweYr: -0.92,
    lakeExpansion6mPct: 2.1,
    retreatRateMPerYr: 8.5,
    elevationThinningMPerYr: null,
    riskTier: "Normal",
    facies: { fpzPct: 2.64, wszPct: 18.86, bizPct: 34.28, dcizPct: 44.23, totalAblationPct: 78.50 },
    dataSources: ["Landsat 8", "MODIS"],
    dataType: "SYNTHETIC",
    retrievalStatus: "SYNTHETIC",
    provenanceNote: "UNVERIFIED presentation baseline (no DOI confirmed). ICESat-2 elevation unavailable (pre-launch).",
    uncertainty: "Unquantified (unverified demonstration baseline)",
  },
  {
    id: "siachen-2017-07",
    glacierId: "siachen",
    date: "2017-07-15",
    label: "Jul 2017",
    year: 2017,
    season: "July",
    glacierAreaKm2: 720.8,
    glacialLakeAreaKm2: 1.54,
    meanSurfaceElevationM: null,
    massBalanceMweYr: -0.92,
    lakeExpansion6mPct: 8.5,
    retreatRateMPerYr: 11.2,
    elevationThinningMPerYr: null,
    riskTier: "Watch",
    facies: { fpzPct: 2.64, wszPct: 18.86, bizPct: 34.28, dcizPct: 44.23, totalAblationPct: 78.50 },
    dataSources: ["Landsat 8", "MODIS"],
    dataType: "SYNTHETIC",
    retrievalStatus: "SYNTHETIC",
    provenanceNote: "UNVERIFIED presentation baseline (facies from unverified SAR slide figure). ICESat-2 pre-launch.",
    uncertainty: "Unquantified (unverified demonstration baseline)",
  },
  {
    id: "siachen-2018-01",
    glacierId: "siachen",
    date: "2018-01-15",
    label: "Jan 2018",
    year: 2018,
    season: "January",
    glacierAreaKm2: 720.5,
    glacialLakeAreaKm2: 1.52,
    meanSurfaceElevationM: null,
    massBalanceMweYr: -0.58,
    lakeExpansion6mPct: 1.4,
    retreatRateMPerYr: 9.0,
    elevationThinningMPerYr: null,
    riskTier: "Normal",
    facies: { fpzPct: 2.66, wszPct: 22.64, bizPct: 32.20, dcizPct: 42.50, totalAblationPct: 74.70 },
    dataSources: ["Landsat 8", "MODIS"],
    dataType: "SYNTHETIC",
    retrievalStatus: "SYNTHETIC",
    provenanceNote: "UNVERIFIED presentation baseline. ICESat-2 science operations began Oct 14, 2018.",
    uncertainty: "Unquantified (unverified demonstration baseline)",
  },
  {
    id: "siachen-2018-07",
    glacierId: "siachen",
    date: "2018-07-15",
    label: "Jul 2018",
    year: 2018,
    season: "July",
    glacierAreaKm2: 719.9,
    glacialLakeAreaKm2: 1.63,
    meanSurfaceElevationM: null,
    massBalanceMweYr: -0.58,
    lakeExpansion6mPct: 7.2,
    retreatRateMPerYr: 12.1,
    elevationThinningMPerYr: null,
    riskTier: "Watch",
    facies: { fpzPct: 2.66, wszPct: 22.64, bizPct: 32.20, dcizPct: 42.50, totalAblationPct: 74.70 },
    dataSources: ["Landsat 8", "MODIS"],
    dataType: "SYNTHETIC",
    retrievalStatus: "SYNTHETIC",
    provenanceNote: "UNVERIFIED presentation baseline. ICESat-2 pre-science window.",
    uncertainty: "Unquantified (unverified demonstration baseline)",
  },
  {
    id: "siachen-2019-01",
    glacierId: "siachen",
    date: "2019-01-15",
    label: "Jan 2019",
    year: 2019,
    season: "January",
    glacierAreaKm2: 719.6,
    glacialLakeAreaKm2: 1.61,
    meanSurfaceElevationM: 5375.0,
    massBalanceMweYr: -0.04,
    lakeExpansion6mPct: 1.2,
    retreatRateMPerYr: 7.4,
    elevationThinningMPerYr: 0.35,
    riskTier: "Normal",
    facies: { fpzPct: 2.67, wszPct: 18.87, bizPct: 34.67, dcizPct: 43.79, totalAblationPct: 78.45 },
    dataSources: ["Landsat 8", "ICESat-2", "MODIS"],
    dataType: "SYNTHETIC",
    retrievalStatus: "SYNTHETIC",
    provenanceNote: "UNVERIFIED presentation baseline (23 ATL06, 179 HLSL30 granules exist in CMR for 2019 but are not raster-processed).",
    uncertainty: "Unquantified (unverified demonstration baseline)",
  },
  {
    id: "siachen-2019-07",
    glacierId: "siachen",
    date: "2019-07-15",
    label: "Jul 2019",
    year: 2019,
    season: "July",
    glacierAreaKm2: 719.1,
    glacialLakeAreaKm2: 1.71,
    meanSurfaceElevationM: 5374.5,
    massBalanceMweYr: -0.04,
    lakeExpansion6mPct: 6.2,
    retreatRateMPerYr: 10.8,
    elevationThinningMPerYr: 0.55,
    riskTier: "Watch",
    facies: { fpzPct: 2.67, wszPct: 18.87, bizPct: 34.67, dcizPct: 43.79, totalAblationPct: 78.45 },
    dataSources: ["Landsat 8", "ICESat-2", "MODIS"],
    dataType: "SYNTHETIC",
    retrievalStatus: "SYNTHETIC",
    provenanceNote: "UNVERIFIED presentation baseline; raw NASA granules verified available in CMR.",
    uncertainty: "Unquantified (unverified demonstration baseline)",
  },
  {
    id: "siachen-2020-01",
    glacierId: "siachen",
    date: "2020-01-15",
    label: "Jan 2020",
    year: 2020,
    season: "January",
    glacierAreaKm2: 719.0,
    glacialLakeAreaKm2: 1.68,
    meanSurfaceElevationM: 5374.4,
    massBalanceMweYr: 0.12,
    lakeExpansion6mPct: 1.8,
    retreatRateMPerYr: 6.5,
    elevationThinningMPerYr: 0.22,
    riskTier: "Normal",
    facies: { fpzPct: 2.67, wszPct: 24.52, bizPct: 29.46, dcizPct: 43.35, totalAblationPct: 72.81 },
    dataSources: ["Landsat 8", "ICESat-2", "MODIS"],
    dataType: "SYNTHETIC",
    retrievalStatus: "SYNTHETIC",
    provenanceNote: "UNVERIFIED presentation baseline (25 ATL06, 172 HLSL30 granules exist in CMR for 2020).",
    uncertainty: "Unquantified (unverified demonstration baseline)",
  },
  {
    id: "siachen-2020-07",
    glacierId: "siachen",
    date: "2020-07-15",
    label: "Jul 2020",
    year: 2020,
    season: "July",
    glacierAreaKm2: 718.6,
    glacialLakeAreaKm2: 1.75,
    meanSurfaceElevationM: 5374.0,
    massBalanceMweYr: 0.12,
    lakeExpansion6mPct: 4.2,
    retreatRateMPerYr: 9.2,
    elevationThinningMPerYr: 0.40,
    riskTier: "Normal",
    facies: { fpzPct: 2.67, wszPct: 24.52, bizPct: 29.46, dcizPct: 43.35, totalAblationPct: 72.81 },
    dataSources: ["Landsat 8", "ICESat-2", "MODIS"],
    dataType: "SYNTHETIC",
    retrievalStatus: "SYNTHETIC",
    provenanceNote: "UNVERIFIED presentation baseline.",
    uncertainty: "Unquantified (unverified demonstration baseline)",
  },
  {
    id: "siachen-2021-01",
    glacierId: "siachen",
    date: "2021-01-15",
    label: "Jan 2021",
    year: 2021,
    season: "January",
    glacierAreaKm2: 718.1,
    glacialLakeAreaKm2: 1.79,
    meanSurfaceElevationM: 5373.4,
    massBalanceMweYr: -0.68,
    lakeExpansion6mPct: 2.3,
    retreatRateMPerYr: 11.4,
    elevationThinningMPerYr: 0.68,
    riskTier: "Watch",
    facies: { fpzPct: 2.62, wszPct: 22.89, bizPct: 31.16, dcizPct: 43.32, totalAblationPct: 74.48 },
    dataSources: ["Landsat 8", "ICESat-2", "MODIS"],
    dataType: "SYNTHETIC",
    retrievalStatus: "SYNTHETIC",
    provenanceNote: "UNVERIFIED presentation baseline (29 ATL06, 211 HLSL30 granules exist in CMR for 2021).",
    uncertainty: "Unquantified (unverified demonstration baseline)",
  },
  {
    id: "siachen-2021-07",
    glacierId: "siachen",
    date: "2021-07-15",
    label: "Jul 2021",
    year: 2021,
    season: "July",
    glacierAreaKm2: 717.4,
    glacialLakeAreaKm2: 1.96,
    meanSurfaceElevationM: 5372.5,
    massBalanceMweYr: -0.68,
    lakeExpansion6mPct: 9.5,
    retreatRateMPerYr: 16.8,
    elevationThinningMPerYr: 0.92,
    riskTier: "Watch",
    facies: { fpzPct: 2.62, wszPct: 22.89, bizPct: 31.16, dcizPct: 43.32, totalAblationPct: 74.48 },
    dataSources: ["Landsat 8", "ICESat-2", "MODIS"],
    dataType: "SYNTHETIC",
    retrievalStatus: "SYNTHETIC",
    provenanceNote: "UNVERIFIED presentation baseline.",
    uncertainty: "Unquantified (unverified demonstration baseline)",
  },
  {
    id: "siachen-2022-01",
    glacierId: "siachen",
    date: "2022-01-15",
    label: "Jan 2022",
    year: 2022,
    season: "January",
    glacierAreaKm2: 716.8,
    glacialLakeAreaKm2: 1.94,
    meanSurfaceElevationM: 5371.7,
    massBalanceMweYr: -1.16,
    lakeExpansion6mPct: 3.1,
    retreatRateMPerYr: 14.2,
    elevationThinningMPerYr: 1.05,
    riskTier: "Watch",
    facies: { fpzPct: 2.56, wszPct: 35.93, bizPct: 29.09, dcizPct: 32.42, totalAblationPct: 61.52 },
    dataSources: ["Landsat 8", "Landsat 9", "ICESat-2", "MODIS"],
    dataType: "SYNTHETIC",
    retrievalStatus: "SYNTHETIC",
    provenanceNote: "UNVERIFIED presentation baseline (28 ATL06, 352 HLSL30 granules exist in CMR for 2022).",
    uncertainty: "Unquantified (unverified demonstration baseline)",
  },
  {
    id: "siachen-2022-07",
    glacierId: "siachen",
    date: "2022-07-15",
    label: "Jul 2022",
    year: 2022,
    season: "July",
    glacierAreaKm2: 715.9,
    glacialLakeAreaKm2: 2.24,
    meanSurfaceElevationM: 5370.4,
    massBalanceMweYr: -1.16,
    lakeExpansion6mPct: 15.5,
    retreatRateMPerYr: 25.4,
    elevationThinningMPerYr: 1.54,
    riskTier: "Warning",
    facies: { fpzPct: 2.56, wszPct: 35.93, bizPct: 29.09, dcizPct: 32.42, totalAblationPct: 61.52 },
    dataSources: ["Landsat 8", "Landsat 9", "ICESat-2", "MODIS"],
    dataType: "SYNTHETIC",
    retrievalStatus: "SYNTHETIC",
    provenanceNote: "UNVERIFIED presentation baseline.",
    uncertainty: "Unquantified (unverified demonstration baseline)",
  },
  {
    id: "siachen-2023-01",
    glacierId: "siachen",
    date: "2023-01-15",
    label: "Jan 2023",
    year: 2023,
    season: "January",
    glacierAreaKm2: 715.4,
    glacialLakeAreaKm2: 2.18,
    meanSurfaceElevationM: 5369.6,
    massBalanceMweYr: -0.82,
    lakeExpansion6mPct: 4.8,
    retreatRateMPerYr: 17.6,
    elevationThinningMPerYr: 1.15,
    riskTier: "Watch",
    facies: { fpzPct: 2.65, wszPct: 29.17, bizPct: 28.22, dcizPct: 39.96, totalAblationPct: 68.18 },
    dataSources: ["Landsat 8", "Landsat 9", "ICESat-2", "MODIS"],
    dataType: "SYNTHETIC",
    retrievalStatus: "SYNTHETIC",
    provenanceNote: "UNVERIFIED presentation baseline (22 ATL06, 356 HLSL30 granules exist in CMR for 2023).",
    uncertainty: "Unquantified (unverified demonstration baseline)",
  },
  {
    id: "siachen-2023-07",
    glacierId: "siachen",
    date: "2023-07-15",
    label: "Jul 2023",
    year: 2023,
    season: "July",
    glacierAreaKm2: 714.6,
    glacialLakeAreaKm2: 2.46,
    meanSurfaceElevationM: 5368.5,
    massBalanceMweYr: -0.82,
    lakeExpansion6mPct: 12.8,
    retreatRateMPerYr: 22.0,
    elevationThinningMPerYr: 1.38,
    riskTier: "Watch",
    facies: { fpzPct: 2.65, wszPct: 29.17, bizPct: 28.22, dcizPct: 39.96, totalAblationPct: 68.18 },
    dataSources: ["Landsat 8", "Landsat 9", "ICESat-2", "MODIS"],
    dataType: "SYNTHETIC",
    retrievalStatus: "SYNTHETIC",
    provenanceNote: "UNVERIFIED presentation baseline.",
    uncertainty: "Unquantified (unverified demonstration baseline)",
  },
  {
    id: "siachen-2024-01",
    glacierId: "siachen",
    date: "2024-01-15",
    label: "Jan 2024",
    year: 2024,
    season: "January",
    glacierAreaKm2: 714.1,
    glacialLakeAreaKm2: 2.38,
    meanSurfaceElevationM: 5367.8,
    massBalanceMweYr: -0.64,
    lakeExpansion6mPct: 5.2,
    retreatRateMPerYr: 19.4,
    elevationThinningMPerYr: 1.24,
    riskTier: "Watch",
    facies: { fpzPct: 2.62, wszPct: 19.02, bizPct: 37.99, dcizPct: 40.37, totalAblationPct: 78.35 },
    dataSources: ["Landsat 8", "Landsat 9", "ICESat-2", "MODIS"],
    dataType: "SYNTHETIC",
    retrievalStatus: "SYNTHETIC",
    provenanceNote: "UNVERIFIED presentation baseline (23 ATL06, 360 HLSL30 granules exist in CMR for 2024).",
    uncertainty: "Unquantified (unverified demonstration baseline)",
  },
  {
    id: "siachen-2024-07",
    glacierId: "siachen",
    date: "2024-07-15",
    label: "Jul 2024",
    year: 2024,
    season: "July",
    glacierAreaKm2: 713.4,
    glacialLakeAreaKm2: 2.74,
    meanSurfaceElevationM: 5366.6,
    massBalanceMweYr: -0.64,
    lakeExpansion6mPct: 15.1,
    retreatRateMPerYr: 26.2,
    elevationThinningMPerYr: 1.56,
    riskTier: "Warning",
    facies: { fpzPct: 2.62, wszPct: 19.02, bizPct: 37.99, dcizPct: 40.37, totalAblationPct: 78.35 },
    dataSources: ["Landsat 8", "Landsat 9", "ICESat-2", "MODIS"],
    dataType: "SYNTHETIC",
    retrievalStatus: "SYNTHETIC",
    provenanceNote: "UNVERIFIED presentation baseline.",
    uncertainty: "Unquantified (unverified demonstration baseline)",
  },
  // 2025–2026: Raw NASA CMR granules ARE verified available (346 & 332 HLSL30, 24 & 22 ATL06),
  // but no raster/HDF5 extraction has been performed yet — honestly marked UNAVAILABLE (no extrapolation!).
  {
    id: "siachen-2025-01",
    glacierId: "siachen",
    date: "2025-01-15",
    label: "Jan 2025",
    year: 2025,
    season: "January",
    glacierAreaKm2: null,
    glacialLakeAreaKm2: null,
    meanSurfaceElevationM: null,
    massBalanceMweYr: null,
    lakeExpansion6mPct: null,
    retreatRateMPerYr: null,
    elevationThinningMPerYr: null,
    riskTier: "Normal",
    facies: null,
    dataSources: ["Landsat 8", "Landsat 9", "ICESat-2", "MODIS"],
    dataType: "DERIVED",
    retrievalStatus: "UNAVAILABLE",
    provenanceNote: "NASA granules exist in CMR for 2025 (346 HLSL30, 24 ATL06), but pixel/HDF5 processing requires NASA_EARTHDATA_TOKEN + GIS worker. Not extrapolated.",
    uncertainty: "N/A — pending raster processing",
  },
  {
    id: "siachen-2025-07",
    glacierId: "siachen",
    date: "2025-07-15",
    label: "Jul 2025",
    year: 2025,
    season: "July",
    glacierAreaKm2: null,
    glacialLakeAreaKm2: null,
    meanSurfaceElevationM: null,
    massBalanceMweYr: null,
    lakeExpansion6mPct: null,
    retreatRateMPerYr: null,
    elevationThinningMPerYr: null,
    riskTier: "Normal",
    facies: null,
    dataSources: ["Landsat 8", "Landsat 9", "ICESat-2", "MODIS"],
    dataType: "DERIVED",
    retrievalStatus: "UNAVAILABLE",
    provenanceNote: "NASA granules exist in CMR for 2025, pending authenticated raster/HDF5 extraction.",
    uncertainty: "N/A — pending raster processing",
  },
  {
    id: "siachen-2026-01",
    glacierId: "siachen",
    date: "2026-01-15",
    label: "Jan 2026",
    year: 2026,
    season: "January",
    glacierAreaKm2: null,
    glacialLakeAreaKm2: null,
    meanSurfaceElevationM: null,
    massBalanceMweYr: null,
    lakeExpansion6mPct: null,
    retreatRateMPerYr: null,
    elevationThinningMPerYr: null,
    riskTier: "Normal",
    facies: null,
    dataSources: ["Landsat 8", "Landsat 9", "ICESat-2", "MODIS"],
    dataType: "DERIVED",
    retrievalStatus: "UNAVAILABLE",
    provenanceNote: "NASA granules exist in CMR for 2026 (332 HLSL30, 22 ATL06), pending authenticated raster/HDF5 extraction.",
    uncertainty: "N/A — pending raster processing",
  },
  {
    id: "siachen-2026-07",
    glacierId: "siachen",
    date: "2026-07-15",
    label: "Jul 2026",
    year: 2026,
    season: "July",
    glacierAreaKm2: null,
    glacialLakeAreaKm2: null,
    meanSurfaceElevationM: null,
    massBalanceMweYr: null,
    lakeExpansion6mPct: null,
    retreatRateMPerYr: null,
    elevationThinningMPerYr: null,
    riskTier: "Normal",
    facies: null,
    dataSources: ["Landsat 8", "Landsat 9", "ICESat-2", "MODIS"],
    dataType: "DERIVED",
    retrievalStatus: "UNAVAILABLE",
    provenanceNote: "NASA granules exist in CMR for 2026 (latest HLSL30 2026-12-09), pending authenticated raster/HDF5 extraction.",
    uncertainty: "N/A — pending raster processing",
  },
];

// ============================================================================
// MONITORED SIACHEN SUB-BASIN SITES (UNIFIED ACROSS HOME, DASHBOARD, INVESTIGATE, ALERTS, DOCS)
// ============================================================================

export interface MonitoredSite {
  id: string;
  name: string;
  code: string;
  riskTier: RiskTier;
  coords: string;
  lat: number;
  lon: number;
  elevation: string;
  velocity: string;
  volume: string;
  volumeTrend: string;
  displacement: string;
  riskFactor: string;
  description: string;
  dataType: DataProvenanceType;
  provenanceNote: string;
  focalPoint: { x: number; y: number };
  metrics: {
    lakeExpansion6mPct: number | null;
    retreatRateMPerYr: number | null;
    elevationThinningMPerYr: number | null;
  };
}

export const MONITORED_SITES: Record<string, MonitoredSite> = {
  teram_shehr: {
    id: "teram_shehr",
    name: "Teram Shehr Subglacial Basin",
    code: "GL-SIACHEN-04",
    riskTier: "Critical",
    coords: "35.480° N, 77.180° E",
    lat: 35.48,
    lon: 77.18,
    elevation: "4,780 m ASL",
    velocity: "Surge scenario (+42% vol)",
    volume: "78.2M m³ (scenario)",
    volumeTrend: "+42.0% 6-mo scenario",
    displacement: "-2.8 m/yr (scenario)",
    riskFactor: "Provisional Critical — Expert Review Required",
    description:
      "Demonstration scenario representing elevated subglacial/proglacial meltwater volume exceeding provisional Critical thresholds. Requires specialist verification and authenticated raster/ATL06 processing for operational confirmation.",
    dataType: "SYNTHETIC",
    provenanceNote: "SYNTHETIC scenario inputs (provisional thresholds); live NASA CMR granule metadata available via /api/nasa-search.",
    focalPoint: { x: 530, y: 260 },
    metrics: {
      lakeExpansion6mPct: 42.0,
      retreatRateMPerYr: 56.2,
      elevationThinningMPerYr: 2.8,
    },
  },
  siachen_trunk: {
    id: "siachen_trunk",
    name: "Siachen Glacier (Central Trunk)",
    code: "SM-01",
    riskTier: "Warning",
    coords: "35.420° N, 77.100° E",
    lat: 35.42,
    lon: 77.1,
    elevation: "5,364 m ASL",
    velocity: "0.28 m/day (baseline)",
    volume: "712.0 km² ice area",
    volumeTrend: "+15.1% lake scenario",
    displacement: "-1.56 m/yr (baseline)",
    riskFactor: "Provisional Warning — Multi-Sensor Watch",
    description:
      "Primary 76 km central glacier trunk from Indira Col to Nubra snout. Covered by NASA HLSL30 (1,394 granules 2023–2026), ICESat-2 ATL06 (91 tracks), and daily MODIS MOD10A1.",
    dataType: "SYNTHETIC",
    provenanceNote: "SYNTHETIC baseline metrics aligned to Jul 2024 presentation scenario.",
    focalPoint: { x: 340, y: 230 },
    metrics: {
      lakeExpansion6mPct: 15.1,
      retreatRateMPerYr: 26.2,
      elevationThinningMPerYr: 1.56,
    },
  },
  saltoro_ridge: {
    id: "saltoro_ridge",
    name: "Saltoro Hanging Wall Serac",
    code: "SR-08",
    riskTier: "Warning",
    coords: "35.380° N, 76.980° E",
    lat: 35.38,
    lon: 76.98,
    elevation: "6,120 m ASL",
    velocity: "Steep flank creep (scenario)",
    volume: "420,000 m³ ice mass",
    volumeTrend: "+16.4% melt scenario",
    displacement: "-1.90 m/yr (scenario)",
    riskFactor: "Provisional Warning — Slope Instability",
    description:
      "High-elevation steep flank sector monitored for seasonal snowline shift and overhanging ice instability. Numerical rates represent demonstration inputs.",
    dataType: "SYNTHETIC",
    provenanceNote: "SYNTHETIC scenario inputs.",
    focalPoint: { x: 180, y: 210 },
    metrics: {
      lakeExpansion6mPct: 16.4,
      retreatRateMPerYr: 32.0,
      elevationThinningMPerYr: 1.9,
    },
  },
  nubra_snout: {
    id: "nubra_snout",
    name: "Nubra Valley Outflow Snout",
    code: "NB-02",
    riskTier: "Watch",
    coords: "35.180° N, 77.220° E",
    lat: 35.18,
    lon: 77.22,
    elevation: "3,620 m ASL",
    velocity: "Seasonal meltwater runoff",
    volume: "Terminal moraine zone",
    volumeTrend: "+9.8% pond scenario",
    displacement: "-0.95 m/yr (scenario)",
    riskFactor: "Provisional Watch — Terminus Monitoring",
    description:
      "Terminal ablation snout draining into the Upper Nubra River. Monitored for terminus retreat and proglacial pond formation using 30 m HLSL30 imagery.",
    dataType: "SYNTHETIC",
    provenanceNote: "SYNTHETIC scenario inputs.",
    focalPoint: { x: 320, y: 420 },
    metrics: {
      lakeExpansion6mPct: 9.8,
      retreatRateMPerYr: 14.5,
      elevationThinningMPerYr: 0.95,
    },
  },
};

export interface GlacierCatalogItem {
  id: string;
  name: string;
  code: string;
  sector:
    | "Main Siachen Trunk"
    | "Saltoro Flank"
    | "Teram Shehr"
    | "Nubra Basin"
    | "Shyok Confluence"
    | "Himalayan Reference";
  bbox: string;
  areaKm2: number;
  lengthKm: number;
  volumeKm3: number;
  elevationM: number;
  velocityCmDay: number;
  riskTier: RiskTier;
  trend: "Surging" | "Accelerating" | "Stable" | "Retreating";
  moraineStability: number;
  description: string;
  dataType: DataProvenanceType;
  datasets: NasaDatasetName[];
}

export const GLACIER_CATALOG: GlacierCatalogItem[] = [
  {
    id: "siachen_main",
    name: "Siachen Glacier (Central Trunk)",
    code: "GL-SIACHEN-01",
    sector: "Main Siachen Trunk",
    bbox: "76.75,35.15,77.45,35.75",
    areaKm2: 712,
    lengthKm: 76,
    volumeKm3: 340,
    elevationM: 5364,
    velocityCmDay: 28,
    riskTier: "Warning",
    trend: "Accelerating",
    moraineStability: 74,
    description:
      "Primary GMEWS target (76 km trunk). Live NASA CMR granule coverage verified; numerical attributes are demonstration baselines.",
    dataType: "SYNTHETIC",
    datasets: ["Landsat 8", "Landsat 9", "ICESat-2", "MODIS"],
  },
  {
    id: "teram_shehr",
    name: "Teram Shehr Subglacial Basin",
    code: "GL-SIACHEN-04",
    sector: "Teram Shehr",
    bbox: "77.05,35.38,77.35,35.58",
    areaKm2: 185,
    lengthKm: 28,
    volumeKm3: 84,
    elevationM: 4780,
    velocityCmDay: 42,
    riskTier: "Critical",
    trend: "Surging",
    moraineStability: 48,
    description:
      "Eastern Siachen tributary modeled as a provisional Critical subglacial reservoir scenario.",
    dataType: "SYNTHETIC",
    datasets: ["Landsat 8", "Landsat 9", "ICESat-2", "MODIS"],
  },
  {
    id: "saltoro_serac",
    name: "Saltoro Hanging Wall Serac",
    code: "GL-SALTORO-09",
    sector: "Saltoro Flank",
    bbox: "76.85,35.28,77.10,35.48",
    areaKm2: 94,
    lengthKm: 16,
    volumeKm3: 28,
    elevationM: 6120,
    velocityCmDay: 14,
    riskTier: "Warning",
    trend: "Accelerating",
    moraineStability: 42,
    description: "Steep western ridge flank sector; numerical stability index is a demonstration baseline.",
    dataType: "SYNTHETIC",
    datasets: ["Landsat 9", "ICESat-2"],
  },
  {
    id: "bilafond_la",
    name: "Bilafond La Glacier",
    code: "GL-SALTORO-04",
    sector: "Saltoro Flank",
    bbox: "76.80,35.22,77.05,35.42",
    areaKm2: 62,
    lengthKm: 12,
    volumeKm3: 19,
    elevationM: 5540,
    velocityCmDay: 6,
    riskTier: "Watch",
    trend: "Stable",
    moraineStability: 82,
    description: "Southwestern alpine saddle glacier flanking Siachen.",
    dataType: "SYNTHETIC",
    datasets: ["Landsat 8", "MODIS"],
  },
  {
    id: "lolofond",
    name: "Lolofond Tributary Glacier",
    code: "GL-SIACHEN-02",
    sector: "Main Siachen Trunk",
    bbox: "76.90,35.30,77.15,35.48",
    areaKm2: 54,
    lengthKm: 11,
    volumeKm3: 14,
    elevationM: 5280,
    velocityCmDay: 8,
    riskTier: "Normal",
    trend: "Stable",
    moraineStability: 88,
    description: "Western tributary entering the middle Siachen trunk.",
    dataType: "SYNTHETIC",
    datasets: ["Landsat 8", "Landsat 9"],
  },
  {
    id: "chong_kumdan",
    name: "Chong Kumdan Glacier",
    code: "GL-SHYOK-07",
    sector: "Shyok Confluence",
    bbox: "77.45,35.10,77.80,35.35",
    areaKm2: 142,
    lengthKm: 24,
    volumeKm3: 52,
    elevationM: 4920,
    velocityCmDay: 32,
    riskTier: "Warning",
    trend: "Surging",
    moraineStability: 64,
    description: "Historically surge-prone Upper Shyok glacier monitored as regional context.",
    dataType: "SYNTHETIC",
    datasets: ["Landsat 8", "Landsat 9", "MODIS"],
  },
  {
    id: "rimo_system",
    name: "Rimo Glacier System (North & Central)",
    code: "GL-SHYOK-01",
    sector: "Shyok Confluence",
    bbox: "77.30,35.30,77.75,35.60",
    areaKm2: 286,
    lengthKm: 44,
    volumeKm3: 118,
    elevationM: 5680,
    velocityCmDay: 12,
    riskTier: "Watch",
    trend: "Stable",
    moraineStability: 78,
    description: "East-draining Upper Shyok ice field adjacent to Teram Shehr.",
    dataType: "SYNTHETIC",
    datasets: ["ICESat-2", "MODIS"],
  },
  {
    id: "indira_col",
    name: "Indira Col Accumulation Névé",
    code: "GL-SIACHEN-00",
    sector: "Main Siachen Trunk",
    bbox: "76.75,35.55,77.05,35.75",
    areaKm2: 96,
    lengthKm: 14,
    volumeKm3: 45,
    elevationM: 5753,
    velocityCmDay: 3,
    riskTier: "Normal",
    trend: "Stable",
    moraineStability: 96,
    description: "Northern accumulation headwall of Siachen Glacier above 5,700 m.",
    dataType: "SYNTHETIC",
    datasets: ["ICESat-2", "MODIS"],
  },
  {
    id: "nubra_snout",
    name: "Nubra Valley Terminal Snout",
    code: "GL-NUBRA-01",
    sector: "Nubra Basin",
    bbox: "77.12,35.12,77.32,35.25",
    areaKm2: 34,
    lengthKm: 7,
    volumeKm3: 8,
    elevationM: 3620,
    velocityCmDay: 18,
    riskTier: "Watch",
    trend: "Retreating",
    moraineStability: 62,
    description: "Terminal ablation snout discharging into the Upper Nubra River.",
    dataType: "SYNTHETIC",
    datasets: ["Landsat 8", "Landsat 9", "MODIS"],
  },
  {
    id: "imja_ref",
    name: "Imja Glacier & Imja Tsho (Ref)",
    code: "GL-KHUMBU-03",
    sector: "Himalayan Reference",
    bbox: "86.85,27.84,87.02,27.96",
    areaKm2: 35,
    lengthKm: 10,
    volumeKm3: 11,
    elevationM: 5010,
    velocityCmDay: 24,
    riskTier: "Critical",
    trend: "Retreating",
    moraineStability: 46,
    description: "Khumbu Himalaya reference glacier-lake benchmark (verified CMR coverage).",
    dataType: "SYNTHETIC",
    datasets: ["Landsat 8", "Landsat 9", "ICESat-2", "MODIS"],
  },
  {
    id: "trakarding_ref",
    name: "Trakarding & Tsho Rolpa (Ref)",
    code: "GL-ROLWALING-02",
    sector: "Himalayan Reference",
    bbox: "86.40,27.80,86.56,27.92",
    areaKm2: 28,
    lengthKm: 9,
    volumeKm3: 9,
    elevationM: 4580,
    velocityCmDay: 19,
    riskTier: "Warning",
    trend: "Retreating",
    moraineStability: 54,
    description: "Rolwaling Valley reference moraine-dammed lake benchmark (verified CMR coverage).",
    dataType: "SYNTHETIC",
    datasets: ["Landsat 8", "Landsat 9", "ICESat-2", "MODIS"],
  },
  {
    id: "gangotri_ref",
    name: "Gangotri Glacier (Ref)",
    code: "GL-GARHWAL-01",
    sector: "Himalayan Reference",
    bbox: "78.95,30.78,79.22,31.02",
    areaKm2: 144,
    lengthKm: 30,
    volumeKm3: 48,
    elevationM: 4720,
    velocityCmDay: 15,
    riskTier: "Watch",
    trend: "Retreating",
    moraineStability: 72,
    description: "Garhwal Himalaya reference trunk glacier (verified CMR coverage).",
    dataType: "SYNTHETIC",
    datasets: ["Landsat 8", "Landsat 9", "ICESat-2", "MODIS"],
  },
  {
    id: "baltoro_ref",
    name: "Baltoro Glacier (Ref)",
    code: "GL-KARAKORAM-05",
    sector: "Himalayan Reference",
    bbox: "76.10,35.58,76.68,35.88",
    areaKm2: 524,
    lengthKm: 63,
    volumeKm3: 245,
    elevationM: 4860,
    velocityCmDay: 11,
    riskTier: "Normal",
    trend: "Stable",
    moraineStability: 89,
    description: "Central Karakoram stability reference glacier (verified CMR coverage).",
    dataType: "SYNTHETIC",
    datasets: ["Landsat 8", "Landsat 9", "ICESat-2", "MODIS"],
  },
];

// Standardized NASA CMR Granule Metadata Interface (NO synthetic fallback array!)
export interface NasaGranuleRecord {
  id: string;
  title: string;
  dataset: string;
  platform: string;
  collectionId: string;
  shortName: string;
  timeStart: string;
  timeEnd: string;
  updated: string | null;
  bbox: string;
  cloudCover: number | null;
  granuleSizeMb: number | null;
  browseUrl: string | null;
  downloadUrl: string | null;
  requiresAuthForDownload: boolean;
  dataType: "NASA_OBSERVED";
  retrievalStatus: "LIVE" | "CACHED";
  retrievedAt: string;
}

/** Build flat provenance observations for /api/observations consumers */
export function buildProvenanceObservations(glacierId = "siachen"): ProvenanceObservation[] {
  const now = new Date().toISOString();
  const rows: ProvenanceObservation[] = [];

  for (const snap of SIACHEN_HISTORICAL_RECORDS) {
    if (glacierId !== "all" && snap.glacierId !== glacierId) continue;
    rows.push({
      id: `${snap.id}-area`,
      glacierId: snap.glacierId,
      observationDate: snap.date,
      dataset: snap.dataSources.join(", "),
      collectionId: VERIFIED_NASA_COLLECTIONS.HLSL30.conceptId,
      granuleId: null,
      measurementType: "glacier_area",
      value: snap.glacierAreaKm2,
      unit: "km²",
      source: snap.provenanceNote,
      dataType: snap.dataType,
      retrievalStatus: snap.retrievalStatus,
      confidence: "Low",
      uncertainty: snap.uncertainty,
      processingMethod: "Presentation baseline (awaiting authenticated HLSL30 NDSI pixel processing)",
      lastUpdated: now,
    });
    rows.push({
      id: `${snap.id}-lake`,
      glacierId: snap.glacierId,
      observationDate: snap.date,
      dataset: snap.dataSources.join(", "),
      collectionId: VERIFIED_NASA_COLLECTIONS.HLSL30.conceptId,
      granuleId: null,
      measurementType: "glacial_lake_area",
      value: snap.glacialLakeAreaKm2,
      unit: "km²",
      source: snap.provenanceNote,
      dataType: snap.dataType,
      retrievalStatus: snap.retrievalStatus,
      confidence: "Low",
      uncertainty: snap.uncertainty,
      processingMethod: "Presentation baseline (awaiting authenticated HLSL30 NDWI pixel processing)",
      lastUpdated: now,
    });
    rows.push({
      id: `${snap.id}-elev`,
      glacierId: snap.glacierId,
      observationDate: snap.date,
      dataset: "ICESat-2 (ATL06)",
      collectionId: VERIFIED_NASA_COLLECTIONS.ATL06.conceptId,
      granuleId: null,
      measurementType: "mean_surface_elevation",
      value: snap.meanSurfaceElevationM,
      unit: "m",
      source: snap.provenanceNote,
      dataType: snap.dataType,
      retrievalStatus: snap.meanSurfaceElevationM === null ? "UNAVAILABLE" : snap.retrievalStatus,
      confidence: "Low",
      uncertainty: snap.uncertainty,
      processingMethod:
        snap.meanSurfaceElevationM === null
          ? "Unavailable (pre-launch before Oct 2018 or pending HDF5 processing)"
          : "Presentation baseline (awaiting authenticated ATL06 track alignment)",
      lastUpdated: now,
    });
  }

  return rows;
}
