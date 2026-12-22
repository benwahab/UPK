import { describe, expect, it } from "vitest";
import { processProfessionalR2Cleanup } from "./professional-r2-cleanup";

type QueueItem = { id: string; object_key: string; status: "pending" | "done"; attempts: number };
type FakeStatement = {
  bind(...params: unknown[]): FakeStatement;
  all<T>(): Promise<{ results: T[] }>;
  run(): Promise<{ success: boolean }>;
};

class FakeQueueDatabase {
  rows: QueueItem[] = [
    { id: "task-1", object_key: "professionals/a/photo.webp", status: "pending", attempts: 0 },
    { id: "task-2", object_key: "professionals/b/photo.webp", status: "pending", attempts: 0 },
  ];

  prepare(query: string) {
    let values: unknown[] = [];
    const statement: FakeStatement = {
      bind: (...params: unknown[]) => {
        values = params;
        return statement;
      },
      all: async <T>() => ({ results: this.rows.filter((row) => row.status === "pending") as T[] }),
      run: async () => {
        const id = query.includes("attempts = attempts + 1") ? values[1] : values[2];
        const row = this.rows.find((item) => item.id === id);
        if (!row) return { success: true };
        if (query.includes("SET status = 'done'")) {
          row.status = "done";
        } else if (query.includes("attempts = attempts + 1")) {
          row.attempts += 1;
        }
        return { success: true };
      },
    };
    return statement;
  }
}

describe("file durable de nettoyage R2 professionnel", () => {
  it("conserve les échecs en attente et les retente au passage suivant", async () => {
    const db = new FakeQueueDatabase();
    const failedKeys = new Set(["professionals/a/photo.webp"]);
    const deleted: string[] = [];
    const errors: string[] = [];
    const bucket = {
      async delete(key: string) {
        if (failedKeys.has(key)) {
          failedKeys.delete(key);
          throw new Error("R2 indisponible");
        }
        deleted.push(key);
      },
    };

    await expect(processProfessionalR2Cleanup(db, bucket, (message) => errors.push(message)))
      .resolves.toEqual({ processed: 1, failed: 1 });
    expect(db.rows).toEqual([
      { id: "task-1", object_key: "professionals/a/photo.webp", status: "pending", attempts: 1 },
      { id: "task-2", object_key: "professionals/b/photo.webp", status: "done", attempts: 0 },
    ]);
    expect(errors).toHaveLength(1);

    await expect(processProfessionalR2Cleanup(db, bucket)).resolves.toEqual({ processed: 1, failed: 0 });
    expect(db.rows.every((row) => row.status === "done")).toBe(true);
    expect(deleted).toEqual(["professionals/b/photo.webp", "professionals/a/photo.webp"]);
  });
});
