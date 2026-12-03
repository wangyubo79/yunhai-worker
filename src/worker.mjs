import { DurableObject } from "cloudflare:workers";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { z } from "zod";
import { callerFor, disableWebhook } from "./policy.mjs";

export class Integrations extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS integration (
      id TEXT PRIMARY KEY, enabled INTEGER NOT NULL
    )`);
  }

  seed(tenant) {
    this.sql.exec("INSERT OR IGNORE INTO integration VALUES (?, 1)", `${tenant}-webhook`);
  }

  async list(tenant) {
    this.seed(tenant);
    return this.sql.exec("SELECT id, enabled FROM integration ORDER BY id")
      .toArray().map(row => ({ id: row.id, enabled: Boolean(row.enabled) }));
  }

  async disable(tenant, integrationId) {
    this.seed(tenant);
    const rows = this.sql.exec(
      "UPDATE integration SET enabled = 0 WHERE id = ? RETURNING id",
      integrationId,
    ).toArray();
    return rows.length ? { id: rows[0].id, enabled: false } : { error: "integration_not_found" };
  }
}

function toolResult(data) {
  return {
    content: [{ type: "text", text: JSON.stringify(data) }],
    ...(data.error ? { isError: true } : {}),
  };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== "/mcp") return new Response(null, { status: 404 });
    // Fixture bearer tokens are intentionally public and usable on loopback only.
    if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) {
      return new Response(null, { status: 403 });
    }
    const origin = request.headers.get("Origin");
    if (origin && origin !== url.origin) return new Response(null, { status: 403 });
    const caller = callerFor(request.headers.get("Authorization"));
    if (!caller) {
      return new Response(null, { status: 401, headers: { "WWW-Authenticate": "Bearer" } });
    }
    // This stateless endpoint serves JSON replies to POST. It offers no SSE stream.
    if (request.method !== "POST") {
      return new Response(null, { status: 405, headers: { Allow: "POST" } });
    }
    const store = env.INTEGRATIONS.getByName(caller.tenant);
    const server = new McpServer({ name: "yunhai-tool-demo", version: "1.0.0" });
    server.registerTool("list_integrations", {
      description: "List synthetic integrations for the authenticated tenant.",
      inputSchema: {},
      annotations: { readOnlyHint: true },
    }, async () => toolResult({ integrations: await store.list(caller.tenant) }));
    server.registerTool("disable_webhook", {
      description: "Disable a synthetic webhook in the authenticated tenant.",
      inputSchema: { integrationId: z.string().min(1).max(64) },
      annotations: { destructiveHint: true, idempotentHint: true },
    }, async ({ integrationId }) => toolResult(await disableWebhook(
      caller, { disable: id => store.disable(caller.tenant, id) }, integrationId,
    )));
    const transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });
    await server.connect(transport);
    return transport.handleRequest(request);
  },
};
