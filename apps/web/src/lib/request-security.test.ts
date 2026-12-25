import assert from "node:assert/strict";
import test from "node:test";
import { isSameOriginMutation } from "./request-security.server.ts";

test("accepts an exact same-origin mutation", () => {
  const request = new Request("https://superadmin.universpk.com/api/example", {
    method: "POST",
    headers: { origin: "https://superadmin.universpk.com" },
  });
  assert.equal(isSameOriginMutation(request), true);
});

test("rejects a mutation without Origin", () => {
  const request = new Request("https://superadmin.universpk.com/api/example", { method: "POST" });
  assert.equal(isSameOriginMutation(request), false);
});

test("rejects a foreign origin", () => {
  const request = new Request("https://superadmin.universpk.com/api/example", {
    method: "POST",
    headers: { origin: "https://attacker.example" },
  });
  assert.equal(isSameOriginMutation(request), false);
});

test("rejects a malformed origin", () => {
  const request = new Request("https://superadmin.universpk.com/api/example", {
    method: "POST",
    headers: { origin: "not a URL" },
  });
  assert.equal(isSameOriginMutation(request), false);
});
