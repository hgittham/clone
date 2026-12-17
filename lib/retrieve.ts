import "server-only";
import { db, vec } from "./db";
import { embedText } from "./ai";
import { rrfMerge, type ContextMemory } from "./memory-utils";

export type RetrievedMemory = ContextMemory & { entry_id: string | null };

/**
 * Hybrid retrieval scoped to one user: semantic (pgvector) + keyword (full text)
 * + people mentioned by name, fused with reciprocal-rank fusion.
 */
export async function retrieveMemories(userId: string, query: string, limit = 14, personId?: string): Promise<RetrievedMemory[]> {
  const sql = await db();
  const qv = await embedText(query);
  const personFilter = personId
    ? sql`AND EXISTS (SELECT 1 FROM memory_people mp WHERE mp.memory_id = memories.id AND mp.person_id = ${personId})`
    : sql``;

  const [semantic, keyword, people] = await Promise.all([
    sql<{ id: string }[]>`
      SELECT id FROM memories
      WHERE user_id = ${userId} AND status = 'active' AND embedding IS NOT NULL ${personFilter}
      ORDER BY embedding <=> ${vec(qv)}::vector LIMIT 30`,
    sql<{ id: string }[]>`
      SELECT id FROM memories
      WHERE user_id = ${userId} AND status = 'active' AND search @@ websearch_to_tsquery('english', ${query}) ${personFilter}
      ORDER BY ts_rank(search, websearch_to_tsquery('english', ${query})) DESC LIMIT 30`,
    sql<{ id: string }[]>`
      SELECT mp.memory_id AS id FROM people p
      JOIN memory_people mp ON mp.person_id = p.id
      JOIN memories m ON m.id = mp.memory_id AND m.status = 'active'
      WHERE p.user_id = ${userId} AND length(p.name) > 1 AND ${query.toLowerCase()} LIKE '%' || lower(p.name) || '%'
      ORDER BY m.occurred_on DESC NULLS LAST LIMIT 20`,
  ]);

  const ids = rrfMerge([semantic.map((r) => r.id), keyword.map((r) => r.id), people.map((r) => r.id)]).slice(0, limit);
  if (ids.length === 0) return [];

  const rows = await sql<RetrievedMemory[]>`
    SELECT m.id, m.kind, m.content, m.provenance, m.confidence, m.entry_id,
           to_char(m.occurred_on, 'YYYY-MM-DD') AS occurred_on, m.occurred_text,
           to_char(e.entry_date, 'YYYY-MM-DD') AS entry_date,
           COALESCE(array_agg(p.name) FILTER (WHERE p.name IS NOT NULL), '{}') AS people
    FROM memories m
    LEFT JOIN journal_entries e ON e.id = m.entry_id
    LEFT JOIN memory_people mp ON mp.memory_id = m.id
    LEFT JOIN people p ON p.id = mp.person_id
    WHERE m.user_id = ${userId} AND m.id = ANY(${ids}::uuid[])
    GROUP BY m.id, e.entry_date`;

  // Present chronologically so the model can reason about change over time.
  const byId = new Map(rows.map((r) => [r.id, r]));
  return ids
    .map((id) => byId.get(id))
    .filter((r): r is RetrievedMemory => !!r)
    .sort((a, b) => (a.occurred_on || a.entry_date || "9999").localeCompare(b.occurred_on || b.entry_date || "9999"));
}

/** Changes in perspective linked during extraction, for the memories in context. */
export async function perspectiveChanges(userId: string, ids: string[]) {
  if (ids.length === 0) return [];
  const sql = await db();
  return sql<{ from_content: string; to_content: string; relation: string; from_date: string | null; to_date: string | null }[]>`
    SELECT a.content AS from_content, b.content AS to_content, l.relation,
           to_char(COALESCE(a.occurred_on, ea.entry_date), 'YYYY-MM-DD') AS from_date,
           to_char(COALESCE(b.occurred_on, eb.entry_date), 'YYYY-MM-DD') AS to_date
    FROM memory_links l
    JOIN memories a ON a.id = l.from_id AND a.user_id = ${userId}
    JOIN memories b ON b.id = l.to_id AND b.user_id = ${userId}
    LEFT JOIN journal_entries ea ON ea.id = a.entry_id
    LEFT JOIN journal_entries eb ON eb.id = b.entry_id
    WHERE l.relation IN ('updates', 'contradicts') AND (l.from_id = ANY(${ids}::uuid[]) OR l.to_id = ANY(${ids}::uuid[]))
    LIMIT 10`;
}
