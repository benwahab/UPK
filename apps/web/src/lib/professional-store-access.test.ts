import assert from "node:assert/strict";
import test from "node:test";
import {
  authorizeProfessionalStore,
  listAccessibleProfessionalStores,
  sanitizeProfessionalStorePermissions,
} from "./professional-store-access.server.ts";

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

function mockDb(rows: Record<string, unknown>[], firstRows: Record<string, unknown>[]) {
  let firstCall = 0;
  const db = {
    prepare: () => ({
      bind: () => ({
        all: async () => ({ results: rows }),
        first: async () => firstRows[firstCall++] ?? null,
      }),
    }),
  };
  return db as unknown as D1Database;
}

test("authorizes the owner without a membership row", async () => {
  const db = mockDb([], [{ id: "store-a", owner_id: "user-a" }]);
  const access = await authorizeProfessionalStore(db, "user-a", "store-a", "catalog.write");
  assert.equal(access?.role, "owner");
  assert.deepEqual(access?.permissions, ["*"]);
});

test("denies a user who is neither owner nor active member", async () => {
  const db = mockDb([], [{ id: "store-a", owner_id: "user-a" }, null as unknown as Record<string, unknown>]);
  const access = await authorizeProfessionalStore(db, "user-b", "store-a", "catalog.read");
  assert.equal(access, null);
});

test("enforces the exact employee permission", async () => {
  const db = mockDb([], [
    { id: "store-a", owner_id: "user-a" },
    { establishment_id: "store-a", permissions_json: JSON.stringify(["catalog.read"]) },
    { status: "approved" },
  ]);
  assert.equal(await authorizeProfessionalStore(db, "user-b", "store-a", "catalog.read") !== null, true);
  const deniedDb = mockDb([], [
    { id: "store-a", owner_id: "user-a" },
    { establishment_id: "store-a", permissions_json: JSON.stringify(["catalog.read"]) },
    { status: "approved" },
  ]);
  assert.equal(await authorizeProfessionalStore(deniedDb, "user-b", "store-a", "catalog.write"), null);
});

test("lists stores from ownership and active memberships", async () => {
  const db = {
    prepare: () => ({
      bind: () => ({
        all: async () => ({ results: [
          { id: "store-a", owner_id: "user-a" },
          { id: "store-b", owner_id: "user-c" },
        ] }),
      }),
    }),
  } as unknown as D1Database;
  const stores = await listAccessibleProfessionalStores(db, "user-a");
  assert.deepEqual(stores.map((store) => store.id), ["store-a", "store-b"]);
});

test("coupe l'accès d'un collaborateur quand le compte du propriétaire n'est pas actif", async () => {
  for (const status of ["suspended", "pending", null]) {
    const db = mockDb([], [
      { id: "store-a", owner_id: "user-a" },
      { establishment_id: "store-a", permissions_json: JSON.stringify(["catalog.read"]) },
      status === null ? (null as unknown as Record<string, unknown>) : { status },
    ]);
    assert.equal(await authorizeProfessionalStore(db, "user-b", "store-a", "catalog.read"), null);
  }
});
