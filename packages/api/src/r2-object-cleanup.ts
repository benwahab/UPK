type CleanupRow = { id: string; object_key: string };
type PreparedStatement = {
  bind(...values: unknown[]): PreparedStatement;
  all<T>(): Promise<{ results?: T[] }>;
  run(): Promise<unknown>;
};
type CleanupDatabase = { prepare(query: string): PreparedStatement; batch(statements: PreparedStatement[]): Promise<unknown[]> };
type CleanupBucket = { delete(key: string): Promise<void> };
export type R2ObjectCleanupResult = { processed: number; failed: number; expiredUploadsQueued: number };

/** Processes shared partner/ad assets and queues expired, unfinalized uploads. */
export async function processR2ObjectCleanup(
  db: CleanupDatabase,
  bucket: CleanupBucket,
  onError: (message: string, error: unknown) => void = () => undefined,
): Promise<R2ObjectCleanupResult> {
  let expiredUploadsQueued = 0;
  try {
    const expired = await db.prepare(
      "SELECT object_key, scope FROM r2_upload_staging WHERE finalized_at IS NULL AND expires_at <= ? LIMIT 50",
    ).bind(new Date().toISOString()).all<{ object_key: string; scope: "partners" | "ads" }>();
    for (const upload of expired.results ?? []) {
      const now = new Date().toISOString();
      // Queueing and removing staging must commit together. A concurrent content
      // save either finalizes the staging row first or sees the pending cleanup
      // row and is rejected by the content-save guard.
      const batchResults = await db.batch([
        db.prepare(
          "INSERT OR IGNORE INTO r2_object_cleanup (id, object_key, scope, status, attempts, created_at, updated_at) SELECT ?, ?, ?, 'pending', 0, ?, ? WHERE EXISTS (SELECT 1 FROM r2_upload_staging WHERE object_key = ? AND finalized_at IS NULL AND expires_at <= ?) AND NOT EXISTS (SELECT 1 FROM r2_object_cleanup WHERE object_key = ?)",
        ).bind(crypto.randomUUID(), upload.object_key, upload.scope, now, now, upload.object_key, now, upload.object_key),
        db.prepare(
          "DELETE FROM r2_upload_staging WHERE object_key = ? AND finalized_at IS NULL AND expires_at <= ?",
        ).bind(upload.object_key, now),
      ]);
      if (Number((batchResults[0] as { meta?: { changes?: number } } | undefined)?.meta?.changes ?? 0) === 1) {
        expiredUploadsQueued += 1;
      }
    }
  } catch (error) {
    onError("Expired R2 upload staging could not be queued.", error);
  }

  const pending = await db.prepare(
    "SELECT id, object_key FROM r2_object_cleanup WHERE status = 'pending' ORDER BY created_at LIMIT 50",
  ).all<CleanupRow>();
  let processed = 0;
  let failed = 0;
  for (const item of pending.results ?? []) {
    try {
      await bucket.delete(item.object_key);
      const now = new Date().toISOString();
      await db.prepare(
        "UPDATE r2_object_cleanup SET status = 'done', deleted_at = ?, updated_at = ?, last_error = NULL WHERE id = ? AND status = 'pending'",
      ).bind(now, now, item.id).run();
      processed += 1;
    } catch (error) {
      failed += 1;
      onError("Shared R2 cleanup failed for task " + item.id + "; it will be retried.", error);
      try {
        await db.prepare(
          "UPDATE r2_object_cleanup SET attempts = attempts + 1, last_error = 'R2 deletion failed', updated_at = ? WHERE id = ? AND status = 'pending'",
        ).bind(new Date().toISOString(), item.id).run();
      } catch (recordError) {
        onError("Shared R2 cleanup retry state could not be recorded for task " + item.id + ".", recordError);
      }
    }
  }
  return { processed, failed, expiredUploadsQueued };
}
