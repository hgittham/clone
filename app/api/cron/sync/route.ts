import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { GCAL_PROVIDER, syncCalendar } from "@/lib/google";
import { processImportBatch } from "@/lib/imports";

export const maxDuration = 300;
export const dynamic = "force-dynamic";

/** Scheduled: sync every active connection, then extract memories from what arrived. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return new NextResponse("Unauthorized", { status: 401 });
  }
  const started = Date.now();
  const sql = await db();
  const conns = await sql<{ user_id: string }[]>`
    SELECT user_id FROM connections WHERE provider = ${GCAL_PROVIDER} AND status = 'active' ORDER BY last_synced_at NULLS FIRST LIMIT 200`;
  let synced = 0, failed = 0;
  for (const c of conns) {
    if (Date.now() - started > 120_000) break;
    try { await syncCalendar(c.user_id); synced++; } catch { failed++; }
  }
  // Use remaining time to process pending connector days (manual imports are driven from the browser).
  const pending = await sql<{ user_id: string; import_id: string }[]>`
    SELECT DISTINCT e.user_id, e.import_id FROM journal_entries e JOIN connections c ON c.import_id = e.import_id
    WHERE e.status = 'pending'`;
  let rounds = 0;
  while (pending.length && Date.now() - started < 260_000) {
    const p = pending[rounds++ % pending.length];
    await processImportBatch(p.user_id, p.import_id, 4);
    if (rounds > 200) break;
  }
  return NextResponse.json({ synced, failed, processRounds: rounds });
}
