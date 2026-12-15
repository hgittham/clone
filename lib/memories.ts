import "server-only";
import { db, vec } from "./db";
import { embedText } from "./ai";
import { rrfMerge } from "./memory-utils";
import type { MemoryView } from "@/components/MemoryCard";

type Filter = { entryId?: string; personId?: string; kind?: string; q?: string; includeHidden?: boolean; limit?: number };

/** Load memories with people, source entry and perspective links, for display. Always user-scoped. */
export async function listMemories(userId: string, f: Filter = {}): Promise<MemoryView[]> {
  const sql = await db();
  let ids: string[] | null = null;
  if (f.q && f.q.trim()) {
    const q = f.q.trim();
    const qv = await embedText(q).catch(() => null);
    const [sem, kw] = await Promise.all([
      qv
        ? sql<{ id: string }[]>`SELECT id FROM memories WHERE user_id = ${userId} AND embedding IS NOT NULL AND (embedding <=> ${vec(qv)}::vector) < 0.75
                                ORDER BY embedding <=> ${vec(qv)}::vector LIMIT 40`
        : Promise.resolve([]),
      sql<{ id: string }[]>`SELECT id FROM memories WHERE user_id = ${userId} AND (search @@ websearch_to_tsquery('english', ${q}) OR content ILIKE ${"%" + q + "%"})
                            ORDER BY ts_rank(search, websearch_to_tsquery('english', ${q})) DESC LIMIT 40`,
    ]);
    ids = rrfMerge([kw.map((r) => r.id), sem.map((r) => r.id)]);
    if (ids.length === 0) return [];
  }
  const rows = await sql<(MemoryView & { created_at: Date })[]>`
    SELECT m.id, m.kind, m.content, m.provenance, m.confidence, to_char(m.occurred_on, 'YYYY-MM-DD') AS occurred_on,
           m.occurred_text, m.status, m.user_edited, m.entry_id, e.title AS entry_title, m.topics, m.created_at,
           COALESCE((SELECT json_agg(json_build_object('id', p.id, 'name', p.name)) FROM memory_people mp JOIN people p ON p.id = mp.person_id WHERE mp.memory_id = m.id), '[]') AS people,
           COALESCE((SELECT json_agg(json_build_object('relation', l.relation, 'other', o.content)) FROM memory_links l JOIN memories o ON o.id = l.to_id
                     WHERE l.from_id = m.id AND l.relation IN ('updates','contradicts')), '[]') AS links
    FROM memories m LEFT JOIN journal_entries e ON e.id = m.entry_id
    WHERE m.user_id = ${userId}
      ${f.entryId ? sql`AND m.entry_id = ${f.entryId}` : sql``}
      ${f.kind ? sql`AND m.kind = ${f.kind}` : sql``}
      ${f.personId ? sql`AND EXISTS (SELECT 1 FROM memory_people mp WHERE mp.memory_id = m.id AND mp.person_id = ${f.personId})` : sql``}
      ${f.includeHidden ? sql`` : sql`AND m.status = 'active'`}
      ${ids ? sql`AND m.id = ANY(${ids}::uuid[])` : sql``}
    ORDER BY m.created_at DESC
    LIMIT ${f.limit ?? 200}`;
  if (ids) {
    const order = new Map(ids.map((id, i) => [id, i]));
    rows.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
  }
  return rows;
}
