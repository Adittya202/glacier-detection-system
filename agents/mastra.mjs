import { Mastra } from "@mastra/core/mastra";
import { InMemoryStore } from "@mastra/core/storage";
import { createSiachenAgents } from "./agents.mjs";
import { createSiachenBriefingWorkflow } from "./siachen-workflow.mjs";

export function createSiachenMastraRuntime({ tools, modelConfig, onProgress }) {
  const agents = createSiachenAgents({ modelConfig, mcpTools: tools });
  const siachenBriefingWorkflow = createSiachenBriefingWorkflow({
    tools,
    telemetryAuditorAgent: agents.telemetryAuditorAgent,
    cryosphereRiskAnalystAgent: agents.cryosphereRiskAnalystAgent,
    modelMode: modelConfig.mode,
    onProgress,
  });

  const mastra = new Mastra({
    storage: new InMemoryStore({ id: "siachen-mastra-verification" }),
    agents,
    workflows: { siachenBriefingWorkflow },
  });

  return { mastra, agents, siachenBriefingWorkflow };
}
