type CleanupRow = { id: string; object_key: string };

type PreparedStatement = {
  bind(...values: unknown[]): PreparedStatement;
  all<T>(): Promise<{ results?: T[] }>;
  run(): Promise<unknown>;
};

type CleanupDatabase = {
  prepare(query: string): PreparedStatement;
};

type CleanupBucket = {
  delete(key: string): Promise<void>;
};

export type ProfessionalR2CleanupResult = {
  processed: number;
  failed: number;
};

/**
 * Traite un lot borné de suppressions R2 durables.
 * Une suppression R2 répétée est sans danger ; si l'écriture D1 échoue après
 * la suppression, la tâche reste en attente et sera rejouée au prochain cron.
 */
export async function processProfessionalR2Cleanup(
  db: CleanupDatabase,
  bucket: CleanupBucket,
  onError: (message: string, error: unknown) => void = () => undefined,
): Promise<ProfessionalR2CleanupResult> {
  const pending = await db.prepare(
    "SELECT id, object_key FROM professional_r2_cleanup WHERE status = 'pending' ORDER BY created_at LIMIT 50",
  ).all<CleanupRow>();

  let processed = 0;
  let failed = 0;
  for (const item of pending.results ?? []) {
    try {
      await bucket.delete(item.object_key);
      const now = new Date().toISOString();
      await db.prepare(
        "UPDATE professional_r2_cleanup SET status = 'done', deleted_at = ?, updated_at = ?, last_error = NULL WHERE id = ? AND status = 'pending'",
      ).bind(now, now, item.id).run();
      processed += 1;
    } catch (error) {
      failed += 1;
      onError("R2 cleanup failed for task " + item.id + "; it will be retried.", error);
      try {
        await db.prepare(
          "UPDATE professional_r2_cleanup SET attempts = attempts + 1, last_error = 'R2 deletion failed', updated_at = ? WHERE id = ? AND status = 'pending'",
        ).bind(new Date().toISOString(), item.id).run();
      } catch (recordError) {
        onError("R2 cleanup retry state could not be recorded for task " + item.id + ".", recordError);
      }
    }
  }
  return { processed, failed };
}
