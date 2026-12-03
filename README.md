# Yunhai Systems MCP Worker

A local Cloudflare Worker exposes two tools on synthetic data. The caller's fixed fixture credential selects the tenant and permissions. `disable_webhook` checks write permission before accessing storage. The resource lookup is restricted to that tenant's SQLite-backed Durable Object.

## Run and verify

Use Node.js 22 or later, npm, and a free local port 8787. Dependency installation requires access to the public npm registry. The running demo uses only local resources.

Terminal 1, from this directory:

```sh
npm ci
WRANGLER_SEND_METRICS=false npm run dev -- --persist-to "$(mktemp -d)"
```

Wait until Wrangler reports that it is ready at `http://127.0.0.1:8787`. Terminal 2, from the same directory:

```sh
npm test
npm run test:policy
```

The integration test performs MCP initialization and tool discovery, then checks:

1. A request without a bearer token receives HTTP 401.
2. The read-only token lists an enabled synthetic webhook.
3. A write from that token is refused with `write_scope_required`.
4. A second tenant's writer cannot disable the first tenant's webhook. The response is `integration_not_found`, and both tenants' state remains unchanged.
5. The authorized write succeeds. A subsequent list call confirms that the webhook is disabled.

The policy tests also assert that a denied write never calls the storage adapter. To repeat the full scenario, stop the local server and restart with the same command, which creates a fresh state directory. The temporary directories contain only synthetic SQLite state. The SDK test is the repeatable MCP client for this demo.

| Fixture credential | Tenant | Access |
| --- | --- | --- |
| `demo-reader` | alpha | Read |
| `demo-writer` | alpha | Read and disable |
| `demo-other-writer` | bravo | Read and disable |

## Limitation

Fixture bearer tokens are public and have no expiry or revocation. Before production, replace the fixture lookup with validation of short-lived audience-bound tokens from an approved identity provider, then enforce delegated actor and action approval. For this demo, Wrangler binds to loopback and the Worker accepts only loopback hostnames.

## References

- [Cloudflare Workers local development](https://developers.cloudflare.com/workers/local-development/)
- [Cloudflare Remote MCP server guide](https://developers.cloudflare.com/agents/model-context-protocol/guides/remote-mcp-server/)
- [SQLite-backed Durable Object Storage](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/)
- [Durable Object class configuration and migrations](https://developers.cloudflare.com/durable-objects/reference/durable-objects-migrations/)
- [MCP TypeScript SDK Streamable HTTP transport](https://github.com/modelcontextprotocol/typescript-sdk/blob/v1.26.0/src/server/webStandardStreamableHttp.ts)
