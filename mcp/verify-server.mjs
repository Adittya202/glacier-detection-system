import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const serverPath = fileURLToPath(new URL("./server.mjs", import.meta.url));
const client = new Client({
  name: "gmews-mcp-smoke-test",
  version: "1.0.0",
});
const transport = new StdioClientTransport({
  command: process.execPath,
  args: [serverPath],
  stderr: "pipe",
});

try {
  await client.connect(transport);

  const { tools } = await client.listTools();
  assert.deepEqual(
    tools.map((tool) => tool.name).sort(),
    [
      "get_siachen_dataset_status",
      "get_siachen_derived_records",
      "search_nasa_cmr_granules",
    ]
  );

  const status = await client.callTool({
    name: "get_siachen_dataset_status",
    arguments: {},
  });
  assert.equal(status.isError, undefined);
  assert.equal(status.structuredContent?.region?.id, "siachen");
  assert.equal(status.structuredContent?.recordCounts?.landsatEpochs, 6);

  const records = await client.callTool({
    name: "get_siachen_derived_records",
    arguments: {
      recordType: "landsat",
      year: 2024,
      limit: 2,
    },
  });
  assert.equal(records.isError, undefined);
  assert.equal(records.structuredContent?.records?.length, 2);
  assert.ok(
    records.structuredContent.records.every(
      (record) => record.recordType === "landsat" && record.year === 2024
    )
  );

  const seasonalRecords = await client.callTool({
    name: "get_siachen_derived_records",
    arguments: {
      recordType: "all",
      season: "January",
      limit: 25,
    },
  });
  assert.equal(seasonalRecords.isError, undefined);
  assert.ok(
    seasonalRecords.structuredContent.records.every(
      (record) =>
        record.recordType !== "landsat" || record.season === "January"
    )
  );

  const invalidSearch = await client.callTool({
    name: "search_nasa_cmr_granules",
    arguments: {
      dataset: "unsupported",
      startDate: "2024-01-01",
      endDate: "2024-02-01",
    },
  });
  assert.equal(invalidSearch.isError, true);

  process.stdout.write("MCP server smoke tests passed (stdio, tool discovery, local reads, input validation).\n");
} finally {
  await client.close();
}
