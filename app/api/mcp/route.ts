import { NextRequest, NextResponse } from "next/server";
import {
  GLACIER_CATALOG,
  MONITORED_SITES,
  NASA_DATA_SOURCES,
  evaluateRiskAssessment,
  type RiskTier,
} from "@/lib/gmews-data";

export const runtime = "nodejs";

type JsonRpcRequest = {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
};

type JsonRpcResponse = {
  jsonrpc: "2.0";
  id: string | number | null;
  result?: unknown;
  error?: {
    code: number;
    message: string;
  };
};

const MCP_PROTOCOL_VERSION = "2025-06-18";
const MCP_SERVER_NAME = "gmews-mcp-server";
const MCP_SERVER_VERSION = "1.0.0";

const tools = [
  {
    name: "list_glaciers",
    title: "List monitored glaciers",
    description:
      "List GMEWS glacier catalog entries, optionally filtered by provisional risk tier.",
    inputSchema: {
      type: "object",
      properties: {
        riskTier: {
          type: "string",
          enum: ["Normal", "Watch", "Warning", "Critical"],
          description: "Optional risk-tier filter.",
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "get_glacier",
    title: "Get glacier details",
    description: "Get a monitored glacier by catalog ID.",
    inputSchema: {
      type: "object",
      properties: {
        id: {
          type: "string",
          description: "Glacier catalog ID, for example siachen_main.",
        },
      },
      required: ["id"],
      additionalProperties: false,
    },
  },
  {
    name: "get_risk_summary",
    title: "Get cryosphere risk summary",
    description:
      "Get the current four-tier risk summary across GMEWS monitored sites.",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: "list_nasa_datasets",
    title: "List NASA datasets",
    description: "List GMEWS-verified NASA Earth observation datasets.",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
  },
] as const;

function jsonRpcResponse(
  id: string | number | null,
  result?: unknown,
  error?: JsonRpcResponse["error"]
): NextResponse<JsonRpcResponse> {
  return NextResponse.json(
    {
      jsonrpc: "2.0",
      id,
      ...(error ? { error } : { result }),
    },
    {
      headers: {
        "MCP-Protocol-Version": MCP_PROTOCOL_VERSION,
      },
    }
  );
}

function toolText(value: unknown): {
  content: Array<{ type: "text"; text: string }>;
  structuredContent: unknown;
} {
  return {
    content: [{ type: "text", text: JSON.stringify(value, null, 2) }],
    structuredContent: value,
  };
}

function callTool(name: string, args: Record<string, unknown>) {
  if (name === "list_glaciers") {
    const riskTier = args.riskTier as RiskTier | undefined;
    const glaciers = riskTier
      ? GLACIER_CATALOG.filter((glacier) => glacier.riskTier === riskTier)
      : GLACIER_CATALOG;
    return toolText({
      count: glaciers.length,
      riskTier: riskTier ?? "all",
      glaciers,
    });
  }

  if (name === "get_glacier") {
    const id = typeof args.id === "string" ? args.id : "";
    const glacier = GLACIER_CATALOG.find((item) => item.id === id);
    if (!glacier) {
      throw new Error(`Unknown glacier ID: ${id || "(missing)"}`);
    }
    return toolText(glacier);
  }

  if (name === "get_risk_summary") {
    const summary: Record<RiskTier, number> = {
      Normal: 0,
      Watch: 0,
      Warning: 0,
      Critical: 0,
    };
    for (const site of Object.values(MONITORED_SITES)) {
      const assessment = evaluateRiskAssessment({
        ...site.metrics,
        dataType: site.dataType,
      });
      summary[assessment.tier] += 1;
    }
    return toolText({
      monitoredSites: Object.keys(MONITORED_SITES).length,
      summary,
      notice:
        "Risk values are provisional and may include synthetic demonstration inputs.",
    });
  }

  if (name === "list_nasa_datasets") {
    return toolText({
      count: NASA_DATA_SOURCES.length,
      datasets: NASA_DATA_SOURCES,
    });
  }

  throw new Error(`Unknown tool: ${name}`);
}

export async function GET() {
  return NextResponse.json({
    name: MCP_SERVER_NAME,
    version: MCP_SERVER_VERSION,
    protocolVersion: MCP_PROTOCOL_VERSION,
    transport: "Streamable HTTP",
    endpoint: "/api/mcp",
    protocol: "JSON-RPC 2.0",
    tools: tools.map((tool) => tool.name),
  });
}

export async function POST(request: NextRequest) {
  let payload: JsonRpcRequest;
  try {
    payload = (await request.json()) as JsonRpcRequest;
  } catch {
    return jsonRpcResponse(null, undefined, {
      code: -32700,
      message: "Parse error",
    });
  }

  if (payload.jsonrpc !== "2.0" || typeof payload.method !== "string") {
    return jsonRpcResponse(payload.id ?? null, undefined, {
      code: -32600,
      message: "Invalid Request",
    });
  }

  const id = payload.id ?? null;

  // Notifications do not receive a JSON-RPC response.
  if (payload.id === undefined) {
    if (payload.method === "notifications/initialized") {
      return new NextResponse(null, {
        status: 202,
        headers: { "MCP-Protocol-Version": MCP_PROTOCOL_VERSION },
      });
    }
  }

  if (payload.method === "initialize") {
    return jsonRpcResponse(id, {
      protocolVersion: MCP_PROTOCOL_VERSION,
      capabilities: {
        tools: { listChanged: false },
      },
      serverInfo: {
        name: MCP_SERVER_NAME,
        version: MCP_SERVER_VERSION,
      },
      instructions:
        "GMEWS MCP tools provide read-only access to monitored glacier catalog data, provisional risk summaries, and verified NASA dataset specifications.",
    });
  }

  if (payload.method === "ping") {
    return jsonRpcResponse(id, {});
  }

  if (payload.method === "tools/list") {
    return jsonRpcResponse(id, { tools });
  }

  if (payload.method === "tools/call") {
    const params = payload.params ?? {};
    const name = typeof params.name === "string" ? params.name : "";
    const args =
      params.arguments && typeof params.arguments === "object"
        ? (params.arguments as Record<string, unknown>)
        : {};
    try {
      return jsonRpcResponse(id, callTool(name, args));
    } catch (error) {
      return jsonRpcResponse(id, {
        content: [
          {
            type: "text",
            text: error instanceof Error ? error.message : "Tool call failed",
          },
        ],
        isError: true,
      });
    }
  }

  return jsonRpcResponse(id, undefined, {
    code: -32601,
    message: `Method not found: ${payload.method}`,
  });
}
