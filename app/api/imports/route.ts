import { NextResponse } from "next/server";
import { apiUser, audit } from "@/lib/auth";
import { db } from "@/lib/db";
import { IMPORT_SOURCES, MAX_ITEMS_PER_IMPORT, type ImportItem, type ImportSource } from "@/lib/importers";
import { normalizeDate } from "@/lib/memory-utils";

type Body = { importId?: string; source?: ImportSource; filename?: string; items?: ImportItem[]; finished?: boolean };

export async function POST(req: Request) {
  const user = await apiUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as Body;
  const sql = await db();

  let importId = body.importId;
  if (importId) {
    const [i] = await sql`SELECT id FROM imports WHERE id = ${importId} AND user_id = ${user.id}`;
    if (!i) return NextResponse.json({ error: "Import not found" }, { status: 404 });
  } else {
    if (!body.source || !(body.source in IMPORT_SOURCES)) return NextResponse.json({ error: "Unknown source" }, { status: 400 });
    const [i] = await sql<{ id: string }[]>`
      INSERT INTO imports (user_id, source, filename) VALUES (${user.id}, ${body.source}, ${(body.filename ?? "").slice(0, 200) || null}) RETURNING id`;
    importId = i.id;
    await audit(user.id, "import.start", { source: body.source });
  }

  const items = (Array.isArray(body.items) ? body.items : []).slice(0, 50);
  let inserted = 0;
  if (items.length) {
    const [{ n }] = await sql<{ n: number }[]>`SELECT count(*)::int AS n FROM journal_entries WHERE import_id = ${importId}`;
    const room = Math.max(0, MAX_ITEMS_PER_IMPORT - n);
    const [imp] = await sql<{ source: string }[]>`SELECT source FROM imports WHERE id = ${importId}`;
    for (const it of items.slice(0, room)) {
      if (typeof it?.text !== "string" || it.text.trim().length < 20 || typeof it.external_id !== "string") continue;
      const res = await sql`
        INSERT INTO journal_entries (user_id, title, content, entry_date, source, import_id, external_id)
        VALUES (${user.id}, ${String(it.title ?? "").slice(0, 200) || null}, ${it.text.slice(0, 8000)},
                ${normalizeDate(it.date) ?? new Date().toISOString().slice(0, 10)}, ${imp.source}, ${importId}, ${it.external_id.slice(0, 200)})
        ON CONFLICT (user_id, external_id) WHERE external_id IS NOT NULL DO NOTHING`;
      inserted += res.count;
    }
  }
  if (body.finished) await sql`UPDATE imports SET status = 'processing' WHERE id = ${importId} AND status = 'uploading'`;
  return NextResponse.json({ importId, inserted, skipped: items.length - inserted });
}
