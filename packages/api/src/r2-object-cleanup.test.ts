import { describe, expect, it } from "vitest";
import { processR2ObjectCleanup } from "./r2-object-cleanup";

type Row = { id: string; object_key: string; scope: "partners" | "ads"; status: "pending" | "done"; attempts: number };
class FakeDb {
  queue: Row[] = [{ id: "q1", object_key: "ads/a.webp", scope: "ads", status: "pending", attempts: 0 }];
  staging = [{ object_key: "partners/abandoned.webp", scope: "partners" as const, expires_at: "2020-01-01T00:00:00.000Z", finalized_at: null as string | null }];
  async batch(statements: Array<{ run(): Promise<unknown> }>) {
    return Promise.all(statements.map((statement) => statement.run()));
  }
  prepare(query: string) {
    let values: unknown[] = [];
    const statement = {
      bind: (...args: unknown[]) => { values = args; return statement; },
      all: async <T>() => {
        if (query.includes("r2_upload_staging")) return { results: this.staging.filter(x => !x.finalized_at && x.expires_at <= String(values[0])).map(x => ({ object_key: x.object_key, scope: x.scope })) as T[] };
        return { results: this.queue.filter(x => x.status === "pending").map(({id,object_key})=>({id,object_key})) as T[] };
      },
      run: async () => {
        if (query.includes("INSERT OR IGNORE INTO r2_object_cleanup")) {
          const key = String(values[1]); const scope = values[2] as "partners" | "ads";
          if (!this.queue.some(x=>x.object_key===key)) {
            this.queue.push({id:String(values[0]),object_key:key,scope,status:"pending",attempts:0});
            return { success: true, meta: { changes: 1 } };
          }
          return { success: true, meta: { changes: 0 } };
        } else if (query.includes("DELETE FROM r2_upload_staging")) {
          this.staging = this.staging.filter(x=>x.object_key!==values[0]);
        } else if (query.includes("SET status = 'done'")) {
          const row=this.queue.find(x=>x.id===values[2]); if(row) row.status="done";
        } else if (query.includes("attempts = attempts + 1")) {
          const row=this.queue.find(x=>x.id===values[1]); if(row) row.attempts++;
        }
        return { success: true, meta: { changes: 1 } };
      },
    };
    return statement;
  }
}
describe("shared R2 cleanup", () => {
  it("retries failed deletions and queues expired abandoned uploads", async () => {
    const db = new FakeDb(); const fail = new Set(["ads/a.webp"]); const deleted: string[] = [];
    const bucket = { async delete(key: string) { if(fail.has(key)){fail.delete(key);throw new Error("temporary");} deleted.push(key); } };
    await expect(processR2ObjectCleanup(db,bucket)).resolves.toMatchObject({processed:1,failed:1,expiredUploadsQueued:1});
    expect(db.queue.find(x=>x.object_key==="ads/a.webp")).toMatchObject({status:"pending",attempts:1});
    expect(db.staging).toHaveLength(0);
    await expect(processR2ObjectCleanup(db,bucket)).resolves.toMatchObject({processed:1,failed:0});
    expect(db.queue.every(x=>x.status==="done")).toBe(true);
    expect(deleted).toContain("partners/abandoned.webp");
  });
});
