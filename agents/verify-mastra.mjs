import { readFile } from "node:fs/promises";
import { parseEnv } from "node:util";
import { createSiachenMcpClient, discoverSiachenTools } from "./mcp-client.mjs";
import { createSiachenMastraRuntime } from "./mastra.mjs";

const PROVIDER_ENV_FILES = [".env.local", ".env"];
const PROVIDER_ENV_KEYS = [
  "OPENAI_API_KEY",
  "ANTHROPIC_API_KEY",
  "GOOGLE_API_KEY",
  "GOOGLE_GENERATIVE_AI_API_KEY",
  "GEMINI_API_KEY",
];

async function loadProviderEnvironment() {
  for (const fileName of PROVIDER_ENV_FILES) {
    const filePath = new URL(`../${fileName}`, import.meta.url);
    let contents;
    try {
      contents = await readFile(filePath, "utf8");
    } catch (error) {
      if (error instanceof Error && "code" in error && error.code === "ENOENT") {
        continue;
      }
      throw error;
    }

    const parsed = parseEnv(contents);
    for (const key of PROVIDER_ENV_KEYS) {
      if (!process.env[key] && parsed[key]) {
        process.env[key] = parsed[key];
      }
    }
  }

  if (!process.env.GOOGLE_API_KEY) {
    process.env.GOOGLE_API_KEY =
      process.env.GOOGLE_GENERATIVE_AI_API_KEY || process.env.GEMINI_API_KEY || "";
  }
}

function resolveModelConfig() {
  if (process.env.OPENAI_API_KEY) {
    return { mode: "live-model", provider: "OpenAI", model: "openai/gpt-6-luna" };
  }
  if (process.env.ANTHROPIC_API_KEY) {
    return {
      mode: "live-model",
      provider: "Anthropic",
      model: "anthropic/claude-sonnet-5-5",
    };
  }
  if (process.env.GOOGLE_API_KEY) {
    const model =
      process.env.GEMINI_MODEL?.trim() ||
      process.env.MASTRA_GOOGLE_MODEL?.trim() ||
      "google/gemini-3.5-flash-lite";
    return {
      mode: "live-model",
      provider: "Google",
      model: model.includes("/") ? model : `google/${model}`,
    };
  }

  return { mode: "deterministic-dry-run", provider: "Mastra mock model" };
}

function currentDateRange() {
  const today = new Date().toISOString().slice(0, 10);
  return {
    startDate: `${today.slice(0, 4)}-01-01`,
    endDate: today,
    recordYear: Number(today.slice(0, 4)),
  };
}

async function main() {
  await loadProviderEnvironment();
  const modelConfig = resolveModelConfig();
  const mcpClient = createSiachenMcpClient();

  try {
    const tools = await discoverSiachenTools(mcpClient);
    const { mastra, agents } = createSiachenMastraRuntime({
      tools,
      modelConfig,
    });

    const workflow = mastra.getWorkflow("siachenBriefingWorkflow");
    const run = await workflow.createRun();
    const result = await run.start({
      inputData: currentDateRange(),
    });

    if (result.status !== "success") {
      throw new Error(`Siachen briefing workflow ended with status '${result.status}'.`);
    }

    const report = result.result;
    if (
      report.thinningRateStatus === "" ||
      !report.briefing.includes(report.thinningRateStatus) ||
      !report.briefing.includes(report.datasetBoundary.boundingBox) ||
      !report.briefing.includes(report.datasetBoundary.sourceFile) ||
      (report.thinningRateReason &&
        !report.briefing.includes(report.thinningRateReason))
    ) {
      throw new Error(
        "Workflow output failed the required caveat or dataset-boundary checks."
      );
    }

    process.stdout.write(
      `${JSON.stringify(
        {
          verification: "passed",
          modelMode: modelConfig.mode,
          modelProvider: modelConfig.provider,
          discoveredMcpTools: Object.keys(tools),
          registeredAgents: [
            agents.telemetryAuditorAgent.name,
            agents.cryosphereRiskAnalystAgent.name,
          ],
          workflowId: "siachen-glacier-briefing",
          result: report,
        },
        null,
        2
      )}\n`
    );
  } finally {
    await mcpClient.disconnect();
  }
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : "Unknown verification error.";
  process.stderr.write(`Mastra verification failed: ${message}\n`);
  process.exitCode = 1;
});
