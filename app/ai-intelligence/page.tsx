import { Metadata } from "next";
import AiIntelligenceHubWorkspace from "@/components/ai/AiIntelligenceHubWorkspace";

export const metadata: Metadata = {
  title: "AI Glacier Risk Assessment & Recommendation Hub | GMEWS",
  description:
    "Two-agent Mastra + Google Gemini + MCP glacier risk assessment and preventive recommendation system synced with the GMEWS Surveillance Hub for Siachen Glacier.",
};

export default function AiIntelligencePage() {
  return <AiIntelligenceHubWorkspace />;
}
