#!/usr/bin/env node

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { registerSiachenMcpTools } from "./siachen-tools.mjs";

const server = new McpServer({
  name: "gmews-project-mcp",
  version: "1.0.0",
});

registerSiachenMcpTools(server);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : "Unknown startup error.";
  process.stderr.write(`GMEWS MCP server failed to start: ${message}\n`);
  process.exitCode = 1;
});
