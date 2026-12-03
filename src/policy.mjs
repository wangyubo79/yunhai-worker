const tokens = new Map([
  ["demo-reader", { tenant: "alpha", canWrite: false }],
  ["demo-writer", { tenant: "alpha", canWrite: true }],
  ["demo-other-writer", { tenant: "bravo", canWrite: true }],
]);

export function callerFor(authorization) {
  const match = /^Bearer ([^ ]+)$/i.exec(authorization ?? "");
  return match ? tokens.get(match[1]) : undefined;
}

export async function disableWebhook(caller, integrations, integrationId) {
  if (!caller.canWrite) return { error: "write_scope_required" };
  return integrations.disable(integrationId);
}
