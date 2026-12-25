import { Agent } from "@mastra/core/agent";
import { createMockModel } from "@mastra/core/test-utils/llm-mock";

const DRY_RUN_AUDIT_RESPONSE =
  "Deterministic dry-run: NASA-derived MCP observations, live CMR catalog status, and Surveillance Hub risk provenance were audited.";
const DRY_RUN_ANALYST_RESPONSE =
  "Deterministic dry-run: glacier risk explanation, potential consequences, preventive recommendations, and data reliability were assembled from audited source data.";

function agentModel(modelConfig, mockText) {
  if (modelConfig.mode === "deterministic-dry-run") {
    return createMockModel({ mockText, version: "v2" });
  }

  return modelConfig.model;
}

export function createSiachenAgents({ modelConfig, mcpTools }) {
  const telemetryAuditorAgent = new Agent({
    id: "siachen-telemetry-auditor",
    name: "Siachen Telemetry Auditor",
    description:
      "Audits NASA-derived Siachen observations, live NASA CMR catalog availability, and Surveillance Hub data provenance using the project MCP tools.",
    instructions: `
You are a rigorous Earth-observation telemetry auditor for GMEWS (Glacier Monitoring & Early Warning System).
Your job is to inspect supplied NASA-derived measurements (Landsat HLSL30 GeoTIFF epochs, ICESat-2 ATL06 HDF5 tracks),
live NASA CMR public metadata availability, and Surveillance Hub risk-input provenance for Siachen Glacier.

Mandatory scientific rules:
1. NEVER invent satellite measurements, coordinates, granule IDs, or statistics.
2. Explicitly separate verified NASA-derived observations (data/nasa-derived-siachen.json) from SYNTHETIC/PROVISIONAL Surveillance Hub scenario metrics and from public NASA CMR metadata hits.
3. A NASA CMR granule hit proves public catalog availability ONLY; it does NOT prove science files were downloaded or processed.
4. Clearly identify missing, outdated, cloud-limited (<15% clear sky in winter), synthetic, or unverified measurements.
5. Report exact measurement uncertainty (e.g. ICESat-2 spatial topographic SD vs h_li_sigma fit error vs sigma_geo_h vertical geolocation uncertainty) and preserve thinningRateStatus and thinningRateReason verbatim.
6. Keep output concise, structured with bullet points, and free of raw JSON dumps so Agent 2 can act on your audit cleanly.
`,
    model: agentModel(modelConfig, DRY_RUN_AUDIT_RESPONSE),
    tools: mcpTools,
  });

  const cryosphereRiskAnalystAgent = new Agent({
    id: "siachen-cryosphere-risk-analyst",
    name: "Siachen Cryosphere Risk Analyst",
    description:
      "Explains the authoritative Surveillance Hub glacier risk classification, evaluates evidence-bounded consequences, and provides actionable scientific recommendations.",
    instructions: `
You are a senior cryosphere risk analyst and scientific advisor for GMEWS.
You receive:
- Agent 1's audited NASA telemetry findings (Landsat HLSL30, ICESat-2 ATL06, live NASA CMR metadata).
- The authoritative glacier risk classification directly from the GMEWS Surveillance Hub (evaluateRiskAssessment).

Mandatory scientific rules:
1. NEVER invent or override the glacier's risk tier. Always explain the exact risk tier supplied by the Surveillance Hub (NORMAL / WATCH / WARNING / CRITICAL).
2. NEVER invent satellite measurements, dates, or trends. Cite only numbers present in the supplied audited payload.
3. Explicitly distinguish verified NASA-derived observations from SYNTHETIC / PROVISIONAL Surveillance Hub scenario inputs and UNAVAILABLE metrics (such as disabled ICESat-2 dh/dt thinning rates or missing RGI-clipped glacier boundary retreat).
4. Explain potential consequences (glacier/serac instability, glacial lake shifts, possible GLOF threats, downstream Nubra-Shyok impacts) strictly as evidence-bounded possibilities — NEVER claim a collapse or GLOF is confirmed or imminent.
5. Every scientific recommendation and preventive action MUST connect directly to a specific observed finding or an explicitly stated data limitation (no generic boilerplate).
6. NEVER issue civil evacuation orders or claim that an unvalidated flood forecast is operationally reliable.
7. Preserve thinningRateStatus, thinningRateReason, and the exact Siachen dataset boundary (76.75,35.15,77.45,35.75; EPSG:32643; data/nasa-derived-siachen.json) verbatim.
8. Write in crisp, scannable scientific English using short bullets and concise sentences — avoid dense walls of text or raw JSON.
`,
    model: agentModel(modelConfig, DRY_RUN_ANALYST_RESPONSE),
  });

  return { telemetryAuditorAgent, cryosphereRiskAnalystAgent };
}
