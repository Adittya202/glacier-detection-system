import type { Metadata } from "next";
import McpWorkspace from "@/components/docs/McpWorkspace";

export const metadata: Metadata = {
  title: "GMEWS MCP Server | AI Congress",
  description:
    "Model Context Protocol server inventory and live tools for the GMEWS glacier monitoring system.",
};

export default function McpPage() {
  return <McpWorkspace />;
}
