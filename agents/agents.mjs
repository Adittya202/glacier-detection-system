import { Agent } from "@mastra/core/agent";
import { createMockModel } from "@mastra/core/test-utils/llm-mock";

const DRY_RUN_AUDIT_RESPONSE =
  "Deterministic dry-run: MCP observations were supplied to the telemetry audit step.";
const DRY_RUN_ANALYST_RESPONSE =
  "Deterministic dry-run: the scientific briefing is assembled from the audited source data.";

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
      "Audits NASA-derived Siachen measurements and live NASA CMR metadata using the project MCP tools.",
    instructions: `
You are a careful Earth-observation telemetry auditor.
Use only the supplied GMEWS MCP observations and the fixed Siachen dataset boundary.
Distinguish processed Landsat measurements, ICESat-2 observations, and live CMR
catalog metadata. A CMR granule match proves metadata availability only; it does
not prove that a science file was downloaded or processed. Report unavailable
external data explicitly. Do not infer a hazard alert or a glacier-wide trend
from incomplete samples. Preserve every supplied scientific caveat verbatim.
`,
    model: agentModel(modelConfig, DRY_RUN_AUDIT_RESPONSE),
    tools: mcpTools,
  });

  const cryosphereRiskAnalystAgent = new Agent({
    id: "siachen-cryosphere-risk-analyst",
    name: "Siachen Cryosphere Risk Analyst",
    description:
      "Produces a bounded scientific briefing from the telemetry auditor's evidence.",
    instructions: `
You are a conservative cryosphere risk analyst. Synthesize only the supplied,
audited evidence. Preserve thinningRateStatus and its caveat verbatim. Keep the
Siachen bounding box and source dataset boundary explicit. Do not invent risk
tiers, measurements, operational warnings, causal claims, or coverage that the
evidence does not contain. Separate derived measurements from public CMR
metadata and state when live metadata is unavailable.
`,
    model: agentModel(modelConfig, DRY_RUN_ANALYST_RESPONSE),
  });

  return { telemetryAuditorAgent, cryosphereRiskAnalystAgent };
}
