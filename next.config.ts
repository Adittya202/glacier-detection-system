import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: [
    "@mastra/core",
    "@mastra/mcp",
    "@modelcontextprotocol/sdk",
  ],
  outputFileTracingIncludes: {
    "/api/ai/briefing": ["./data/nasa-derived-siachen.json"],
    "/api/nasa-derived": ["./data/nasa-derived-siachen.json"],
    "/api/observations": ["./data/nasa-derived-siachen.json"],
  },
};

export default nextConfig;
