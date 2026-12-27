import assert from "node:assert/strict";
import test from "node:test";
import { sanitizeProfessionalStorePermissions } from "./professional-store-access.server.ts";

test("keeps only recognized professional store permissions", () => {
  assert.deepEqual(
    sanitizeProfessionalStorePermissions(JSON.stringify([
      "catalog.read", "photos.write", "admin.*", "catalog.read", 42,
    ])),
    ["catalog.read", "photos.write"],
  );
});

test("returns no permissions for malformed JSON", () => {
  assert.deepEqual(sanitizeProfessionalStorePermissions("{not-json"), []);
});

test("returns no permissions when the stored value is not an array", () => {
  assert.deepEqual(sanitizeProfessionalStorePermissions(JSON.stringify({ permission: "catalog.write" })), []);
});

test("returns no permissions for unknown or empty values", () => {
  assert.deepEqual(sanitizeProfessionalStorePermissions(JSON.stringify(["", "owner", "catalog.delete"])), []);
});
