import { NextResponse } from "next/server";
import { apiUser, audit } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET() {
  const user = await apiUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const sql = await db();
  const [entries, memories, people, links, conversations, messages] = await Promise.all([
    sql`SELECT id, title, content, followups, entry_date, source, summary, created_at, updated_at FROM journal_entries WHERE user_id = ${user.id} ORDER BY entry_date`,
    sql`SELECT m.id, m.entry_id, m.kind, m.content, m.provenance, m.confidence, m.occurred_on, m.occurred_text, m.emotion, m.topics, m.status, m.user_edited, m.extraction_version, m.created_at, m.updated_at,
               COALESCE(array_agg(mp.person_id) FILTER (WHERE mp.person_id IS NOT NULL), '{}') AS person_ids
        FROM memories m LEFT JOIN memory_people mp ON mp.memory_id = m.id WHERE m.user_id = ${user.id} GROUP BY m.id ORDER BY m.created_at`,
    sql`SELECT id, name, relationship, notes, created_at FROM people WHERE user_id = ${user.id}`,
    sql`SELECT l.* FROM memory_links l JOIN memories m ON m.id = l.from_id WHERE m.user_id = ${user.id}`,
    sql`SELECT id, mode, title, created_at FROM conversations WHERE user_id = ${user.id}`,
    sql`SELECT msg.conversation_id, msg.role, msg.content, msg.citations, msg.created_at FROM messages msg JOIN conversations c ON c.id = msg.conversation_id WHERE c.user_id = ${user.id} ORDER BY msg.created_at`,
  ]);
  await audit(user.id, "export");
  const { id: _id, ...profile } = user;
  const data = { exported_at: new Date().toISOString(), format: "clone-export-v1", profile, entries, memories, people, memory_links: links, conversations, messages };
  return new NextResponse(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="clone-export-${new Date().toISOString().slice(0, 10)}.json"`,
    },
  });
}
