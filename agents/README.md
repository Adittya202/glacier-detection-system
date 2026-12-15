# Siachen Mastra workflow

This standalone runner connects Mastra to the existing `mcp/server.mjs` using
the MCP stdio transport. It does not import the Next.js app or add application
routes.

## Run the verification and demo

Requirements: Node.js 22.13 or newer and npm.

From the repository root:

```powershell
npm install
npm run mastra:verify
```

The script loads only recognized model-provider key names from `.env.local` or
`.env` without printing key values. If an OpenAI, Anthropic, or Google key is
available in the process environment or those files, Mastra uses its model
router for both agents. Otherwise, the same workflow runs with Mastra's
deterministic mock model; no LLM API key is needed. The NASA CMR step is still
attempted in either mode, and a connectivity failure is reported as
`UNAVAILABLE` rather than hidden.

To run it directly:

```powershell
node .\agents\verify-mastra.mjs
```

## Workflow

1. **Siachen Telemetry Auditor** queries the MCP server's
   `get_siachen_dataset_status`, `get_siachen_derived_records`, and
   `search_nasa_cmr_granules` tools in sequence. The CMR query is limited to
   ATL06, the server's fixed Siachen bounding box, and the requested dates.
2. **Siachen Cryosphere Risk Analyst** synthesizes those observations into a
   concise briefing. It must preserve the source-provided thinning-rate status
   and caveat, source file, bounding box, and CRS. The workflow adds a
   deterministic safety-boundary block after live model text; mock mode uses a
   reproducible data-driven briefing.

Both agents and the committed workflow are registered on a Mastra instance with
in-memory storage for this local verification process. No state persists after
the process exits.

## Model selection

The runner recognizes `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GOOGLE_API_KEY`,
`GOOGLE_GENERATIVE_AI_API_KEY`, and `GEMINI_API_KEY`. For Mastra's Google
provider routing, Google/Gemini aliases are mapped to `GOOGLE_API_KEY` in
process memory only. Provider selection uses Mastra's model router; a separate
AI SDK provider package is not required by the current Mastra API. No provider
key values are printed or passed to the MCP subprocess.

## Submission description

“We implemented a Mastra multi-agent workflow for Siachen Glacier telemetry.
A Telemetry Auditor agent connects over stdio to our repository’s read-only
MCP server, retrieving derived Landsat/ICESat-2 measurements, dataset status,
and bounded NASA CMR granule metadata. A Cryosphere Risk Analyst then produces
a concise evidence-based briefing while preserving the original thinning-rate
caveat, spatial boundary, and distinction between catalog availability and
processed science data. The workflow supports live Mastra model routing when a
provider key is configured and a deterministic mock-model mode for offline
verification; it does not issue operational hazard alerts.”
