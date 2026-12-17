import "server-only";
import { db } from "./db";
import { processEntry } from "./extract";

export type ImportProgress = { total: number; done: number; failed: number; pending: number; review: number; approved: number; status: string };

export async function importProgress(userId: string, importId: string): Promise<ImportProgress | null> {
  const sql = await db();
  const [row] = await sql<ImportProgress[]>`
    SELECT i.status,
      (SELECT count(*)::int FROM journal_entries e WHERE e.import_id = i.id) AS total,
      (SELECT count(*)::int FROM journal_entries e WHERE e.import_id = i.id AND e.status = 'processed') AS done,
      (SELECT count(*)::int FROM journal_entries e WHERE e.import_id = i.id AND e.status = 'failed') AS failed,
      (SELECT count(*)::int FROM journal_entries e WHERE e.import_id = i.id AND e.status IN ('pending','processing')) AS pending,
      (SELECT count(*)::int FROM memories m JOIN journal_entries e ON e.id = m.entry_id WHERE e.import_id = i.id AND m.status = 'review') AS review,
      (SELECT count(*)::int FROM memories m JOIN journal_entries e ON e.id = m.entry_id WHERE e.import_id = i.id AND m.status = 'active') AS approved
    FROM imports i WHERE i.id = ${importId} AND i.user_id = ${userId}`;
  return row ?? null;
}

/** Progress across all of a user's imports. */
export async function allImportsProgress(userId: string): Promise<ImportProgress> {
  const sql = await db();
  const [row] = await sql<ImportProgress[]>`
    SELECT 'mixed' AS status,
      count(*)::int AS total,
      count(*) FILTER (WHERE e.status = 'processed')::int AS done,
      count(*) FILTER (WHERE e.status = 'failed')::int AS failed,
      count(*) FILTER (WHERE e.status IN ('pending','processing'))::int AS pending,
      (SELECT count(*)::int FROM memories m WHERE m.user_id = ${userId} AND m.status = 'review') AS review,
      0 AS approved
    FROM journal_entries e JOIN imports i ON i.id = e.import_id AND i.status <> 'ready'
    WHERE e.user_id = ${userId}`;
  return row;
}

/**
 * Process the next few pending imported entries (of one import, or of any of the
 * user's imports when importId is null). Safe to call concurrently.
 */
export async function processImportBatch(userId: string, importId: string | null, batch = 4): Promise<void> {
  const sql = await db();
  const scope = importId ? sql`import_id = ${importId}` : sql`import_id IS NOT NULL`;
  // Recover entries stuck by a timed-out invocation.
  await sql`UPDATE journal_entries SET status = 'pending'
            WHERE user_id = ${userId} AND ${scope} AND status = 'processing' AND updated_at < now() - interval '4 minutes'`;
  const claimed = await sql<{ id: string }[]>`
    UPDATE journal_entries SET status = 'processing', updated_at = now()
    WHERE id IN (
      SELECT id FROM journal_entries
      WHERE user_id = ${userId} AND ${scope} AND status = 'pending'
      ORDER BY entry_date DESC LIMIT ${batch} FOR UPDATE SKIP LOCKED)
    RETURNING id`;
  await Promise.all(claimed.map((c) => processEntry(c.id, userId)));
  await sql`UPDATE imports i SET status = 'ready'
            WHERE i.user_id = ${userId} AND i.status = 'processing'
              AND NOT EXISTS (SELECT 1 FROM journal_entries e WHERE e.import_id = i.id AND e.status IN ('pending','processing'))`;
}
