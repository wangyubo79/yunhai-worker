import assert from "node:assert/strict";
import test from "node:test";
import { callerFor, disableWebhook } from "../src/policy.mjs";

test("rejects missing and unknown credentials", () => {
  assert.equal(callerFor(null), undefined);
  assert.equal(callerFor("Bearer unknown"), undefined);
});

test("denied write never reaches storage", async () => {
  const caller = callerFor("Bearer demo-reader");
  const result = await disableWebhook(caller, { disable: assert.fail }, "alpha-webhook");
  assert.deepEqual(result, { error: "write_scope_required" });
});

test("authorized write invokes the supplied tenant store", async () => {
  const caller = callerFor("Bearer demo-writer");
  assert.equal(caller.tenant, "alpha");
  const result = await disableWebhook(caller, {
    disable(id) {
      assert.equal(id, "alpha-webhook");
      return { id, enabled: false };
    },
  }, "alpha-webhook");
  assert.deepEqual(result, { id: "alpha-webhook", enabled: false });
});
