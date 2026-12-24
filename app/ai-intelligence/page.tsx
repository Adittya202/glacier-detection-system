import type { Metadata } from "next";
import AiIntelligenceHubWorkspace from "@/components/ai/AiIntelligenceHubWorkspace";

export const metadata: Metadata = {
  title: "AI Intelligence Hub | GMEWS v2.8 EO",
  description:
    "Interactive Mastra multi-agent and MCP scientific briefing hub for Siachen Glacier Earth observation telemetry.",
};

export default function AiIntelligencePage() {
  return <AiIntelligenceHubWorkspace />;
}
