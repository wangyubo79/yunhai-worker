import assert from "node:assert/strict";
import test from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const url = new URL("http://127.0.0.1:8787/mcp");

async function connect(t, token) {
  const client = new Client({ name: "yunhai-test", version: "1.0.0" });
  const transport = new StreamableHTTPClientTransport(url, {
    requestInit: { headers: { Authorization: `Bearer ${token}` } },
  });
  t.after(() => client.close());
  await client.connect(transport);
  return client;
}

const read = client => client.callTool({ name: "list_integrations", arguments: {} });
const write = client => client.callTool({
  name: "disable_webhook", arguments: { integrationId: "alpha-webhook" },
});
const body = result => JSON.parse(result.content[0].text);

test("auth, discovery, scoped writes and tenant isolation", async t => {
  assert.equal((await fetch(url)).status, 401);
  const sse = await fetch(url, { headers: { Authorization: "Bearer demo-reader" } });
  assert.equal(sse.status, 405);
  const reader = await connect(t, "demo-reader");
  const writer = await connect(t, "demo-writer");
  const other = await connect(t, "demo-other-writer");
  assert.deepEqual((await reader.listTools()).tools.map(t => t.name).sort(),
    ["disable_webhook", "list_integrations"]);

  const before = body(await read(reader));
  assert.deepEqual(before, { integrations: [{ id: "alpha-webhook", enabled: true }] });
  const denied = await write(reader);
  assert.equal(denied.isError, true);
  assert.deepEqual(body(denied), { error: "write_scope_required" });
  const crossTenant = await write(other);
  assert.equal(crossTenant.isError, true);
  assert.deepEqual(body(crossTenant), { error: "integration_not_found" });
  assert.deepEqual(body(await read(reader)), before);
  assert.deepEqual(body(await read(other)), { integrations: [{ id: "bravo-webhook", enabled: true }] });

  const allowed = await write(writer);
  assert.equal(allowed.isError, undefined);
  assert.deepEqual(body(allowed), { id: "alpha-webhook", enabled: false });
  assert.deepEqual(body(await read(reader)), { integrations: [{ id: "alpha-webhook", enabled: false }] });
});
