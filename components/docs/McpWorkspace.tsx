"use client";

import Link from "next/link";
import { useState } from "react";

type RpcResult = {
  loading: boolean;
  payload: unknown;
  error: string | null;
};

const INITIAL_STATE: RpcResult = {
  loading: false,
  payload: null,
  error: null,
};

export default function McpWorkspace() {
  const [initializeResult, setInitializeResult] =
    useState<RpcResult>(INITIAL_STATE);
  const [toolsResult, setToolsResult] = useState<RpcResult>(INITIAL_STATE);
  const [callResult, setCallResult] = useState<RpcResult>(INITIAL_STATE);

  async function callRpc(
    body: Record<string, unknown>,
    setResult: (result: RpcResult) => void
  ) {
    setResult({ loading: true, payload: null, error: null });
    try {
      const response = await fetch("/api/mcp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: "localhost-preview", ...body }),
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      setResult({
        loading: false,
        payload: await response.json(),
        error: null,
      });
    } catch (error) {
      setResult({
        loading: false,
        payload: null,
        error: error instanceof Error ? error.message : "Request failed",
      });
    }
  }

  return (
    <div className="flex-1 min-h-[calc(100vh-52px)] overflow-y-auto bg-[#070b14] px-6 py-8 text-slate-200">
      <main className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-col gap-4 rounded-2xl border border-sky-500/25 bg-slate-900/70 p-6 md:flex-row md:items-center md:justify-between">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-sky-400">
                terminal
              </span>
              <h1 className="font-heading text-2xl font-semibold text-white">
                GMEWS MCP Server
              </h1>
              <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] uppercase text-emerald-300">
                Built
              </span>
            </div>
            <p className="max-w-2xl text-sm text-slate-400">
              Read-only Model Context Protocol tools expose glacier catalog,
              risk summary, and verified NASA dataset information to MCP
              clients over Streamable HTTP.
            </p>
          </div>
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-300 hover:border-sky-500/40 hover:text-white"
          >
            <span className="material-symbols-outlined text-[16px]">
              arrow_back
            </span>
            Mission Control
          </Link>
        </div>

        <section className="grid gap-4 md:grid-cols-3">
          <InfoCard label="Server" value="gmews-mcp-server" />
          <InfoCard label="Transport" value="Streamable HTTP" />
          <InfoCard label="Endpoint" value="/api/mcp" mono />
        </section>

        <section className="grid gap-4 lg:grid-cols-3">
          <TestCard
            title="1. Initialize"
            description="Negotiate the MCP protocol and server capabilities."
            action={() =>
              callRpc(
                {
                  method: "initialize",
                  params: {
                    protocolVersion: "2025-06-18",
                    capabilities: {},
                    clientInfo: { name: "localhost-preview", version: "1.0.0" },
                  },
                },
                setInitializeResult
              )
            }
            actionLabel="Run initialize"
            result={initializeResult}
          />
          <TestCard
            title="2. List tools"
            description="Discover the read-only tools exposed by GMEWS."
            action={() =>
              callRpc({ method: "tools/list", params: {} }, setToolsResult)
            }
            actionLabel="List tools"
            result={toolsResult}
          />
          <TestCard
            title="3. Call a tool"
            description="Return the four-tier risk summary."
            action={() =>
              callRpc(
                {
                  method: "tools/call",
                  params: { name: "get_risk_summary", arguments: {} },
                },
                setCallResult
              )
            }
            actionLabel="Call get_risk_summary"
            result={callResult}
          />
        </section>

        <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
          <h2 className="font-heading text-lg font-semibold text-white">
            Tools exposed
          </h2>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {[
              ["list_glaciers", "Catalog entries with optional riskTier filter"],
              ["get_glacier", "One glacier record by ID"],
              ["get_risk_summary", "Monitored-site tier counts"],
              ["list_nasa_datasets", "Verified NASA collection specifications"],
            ].map(([name, description]) => (
              <div
                key={name}
                className="rounded-xl border border-slate-800 bg-slate-950 p-4"
              >
                <code className="text-xs text-sky-300">{name}</code>
                <p className="mt-1 text-xs text-slate-400">{description}</p>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}

function InfoCard({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
      <p className="text-[10px] uppercase tracking-wider text-slate-500">
        {label}
      </p>
      <p
        className={`mt-1 text-sm text-white ${mono ? "font-mono text-sky-300" : "font-heading"}`}
      >
        {value}
      </p>
    </div>
  );
}

function TestCard({
  title,
  description,
  action,
  actionLabel,
  result,
}: {
  title: string;
  description: string;
  action: () => void;
  actionLabel: string;
  result: RpcResult;
}) {
  return (
    <div className="flex min-h-72 flex-col rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
      <h2 className="font-heading text-base font-semibold text-white">
        {title}
      </h2>
      <p className="mt-1 min-h-10 text-xs text-slate-400">{description}</p>
      <button
        type="button"
        onClick={action}
        disabled={result.loading}
        className="mt-4 rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-2 font-mono text-xs text-sky-300 hover:bg-sky-500/20 disabled:cursor-wait disabled:opacity-60"
      >
        {result.loading ? "Running..." : actionLabel}
      </button>
      <pre className="mt-4 max-h-44 flex-1 overflow-auto whitespace-pre-wrap rounded-lg border border-slate-800 bg-slate-950 p-3 text-[10px] leading-relaxed text-slate-300">
        {result.error
          ? `Error: ${result.error}`
          : result.payload
            ? JSON.stringify(result.payload, null, 2)
            : "No response yet"}
      </pre>
    </div>
  );
}
