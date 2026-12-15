# GMEWS MCP Server

Standalone, read-only MCP server for Copilot Agent Mode. It runs as a Node.js
stdio process and uses the official `@modelcontextprotocol/sdk`.

## Start

From the repository root, run:

```powershell
node .\mcp\server.mjs
```

The server communicates over stdin/stdout using MCP stdio. It deliberately
doesn't print startup banners or logs to stdout. The VS Code configuration in
`.vscode/mcp.json` starts the same process as `project-mcp`.

Run the local protocol smoke tests with:

```powershell
node .\mcp\verify-server.mjs
```

## Copilot Agent Mode

1. Open this repository as a VS Code workspace and allow the workspace MCP
   server when prompted.
2. If it does not start automatically, open `.vscode/mcp.json`, select
   **Start** above `project-mcp`, or run **MCP: List Servers** from the
   Command Palette and start it there.
3. Open Copilot Chat, select **Agent** mode, and make sure the `project-mcp`
   tools are enabled in the tools picker.
4. Try one of the prompts below. The server process must remain running for
   Agent Mode to call its tools.

## Tools

### `get_siachen_dataset_status`

Parameters: none.

Returns the dataset generation timestamp and processor, Siachen region/bounds,
counts of Landsat HLSL30 epochs, ICESat-2 ATL06 tracks, repeat-track changes,
and the dataset's thinning-rate status.

### `get_siachen_derived_records`

Parameters:

| Name | Type | Default | Description |
| --- | --- | --- | --- |
| `recordType` | `all`, `landsat`, `icesat2`, `repeatTrackChanges` | `all` | Select the derived record group. |
| `year` | integer | none | Filter records by acquisition year. |
| `season` | `January`, `July` | none | Filter Landsat epochs by season. |
| `limit` | integer, 1-25 | 10 | Maximum records returned. |

Returns filtered, curated records from `data/nasa-derived-siachen.json`,
including source collection, measured values, processing notes, and caveats.

### `search_nasa_cmr_granules`

Parameters:

| Name | Type | Default | Description |
| --- | --- | --- | --- |
| `dataset` | `hlsl30`, `atl06`, `atl08`, `mod10a1` | required | Select a verified NASA collection. |
| `startDate` | `YYYY-MM-DD` | required | Inclusive start date. |
| `endDate` | `YYYY-MM-DD` | required | Inclusive end date; maximum date span is five years. |
| `page` | integer, 1-50 | 1 | CMR result page. |
| `pageSize` | integer, 1-25 | 10 | Maximum granules returned per page. |

Returns public granule metadata from NASA CMR for the fixed Siachen bounding
box (`76.75,35.15,77.45,35.75`). It does not retrieve raw science files.

## Architecture and safety

- `mcp/server.mjs` is an isolated Node.js ESM entrypoint; it does not import or
  modify Next.js pages, components, routes, or app behavior.
- `get_siachen_dataset_status` and `get_siachen_derived_records` read the
  existing generated JSON dataset and never write project files.
- `search_nasa_cmr_granules` sends a bounded HTTPS metadata query to the fixed
  NASA CMR endpoint. The server does not accept arbitrary URLs, access
  `.env` files, read Earthdata credentials, or return download links.
- All tools are annotated read-only. NASA CMR is marked as an external
  read-only lookup.
- Tool errors are returned as MCP tool errors. Startup failures go to stderr;
  stdout is reserved for the stdio protocol.

## Example prompts for a submission demo

- “Use `get_siachen_dataset_status` and summarize the data coverage and
  processing status. Preserve its caveats.”
- “Use `get_siachen_derived_records` for Landsat records from 2024, limit 2,
  and compare snow/ice area with open-water area.”
- “Use `search_nasa_cmr_granules` for ATL06 from 2024-01-01 to 2024-12-31.
  Summarize the matching public granule metadata without claiming the files
  were downloaded.”
