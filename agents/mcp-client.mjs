import path from "node:path";
import { fileURLToPath } from "node:url";
import { MCPClient } from "@mastra/mcp";

const PROJECT_ROOT = fileURLToPath(new URL("../", import.meta.url));
const MCP_SERVER_PATH = path.join(PROJECT_ROOT, "mcp", "server.mjs");

export const EXPECTED_MCP_TOOLS = [
  "siachen_get_siachen_dataset_status",
  "siachen_get_siachen_derived_records",
  "siachen_search_nasa_cmr_granules",
];

export function createSiachenMcpClient() {
  return new MCPClient({
    id: "gmews-siachen-mastra-workflow",
    servers: {
      siachen: {
        command: process.execPath,
        args: [MCP_SERVER_PATH],
        cwd: PROJECT_ROOT,
        stderr: "pipe",
      },
    },
    timeout: 20_000,
    registerProcessHooks: false,
  });
}

export async function discoverSiachenTools(client) {
  const tools = await client.listTools();
  const discovered = Object.keys(tools);
  const missing = EXPECTED_MCP_TOOLS.filter((name) => !discovered.includes(name));

  if (missing.length > 0) {
    throw new Error(
      `The Siachen MCP server did not expose required tools: ${missing.join(", ")}`
    );
  }

  return tools;
}
