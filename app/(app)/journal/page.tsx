import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtDate } from "@/lib/format";

export const metadata = { title: "Journal" };

export default async function JournalList({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const user = await requireUser();
  const { q } = await searchParams;
  const sql = await db();
  const entries = await sql<{ id: string; title: string | null; summary: string | null; content: string; entry_date: string; status: string; source: string; n: number }[]>`
    SELECT e.id, e.title, e.summary, left(e.content, 280) AS content, to_char(e.entry_date, 'YYYY-MM-DD') AS entry_date, e.status, e.source,
           (SELECT count(*)::int FROM memories m WHERE m.entry_id = e.id AND m.status = 'active') AS n
    FROM journal_entries e WHERE e.user_id = ${user.id} AND e.import_id IS NULL
      ${q ? sql`AND (e.content ILIKE ${"%" + q + "%"} OR e.title ILIKE ${"%" + q + "%"})` : sql``}
    ORDER BY e.entry_date DESC, e.created_at DESC LIMIT 200`;

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="h-display text-4xl">Journal</h1>
          <p className="mt-1 text-muted">Your original words, always preserved exactly as you wrote them.</p>
        </div>
        <Link href="/journal/new" className="btn-primary">+ New entry</Link>
      </div>
      <form className="mb-6"><input name="q" defaultValue={q} placeholder="Search your entries…" className="input" /></form>
      {entries.length === 0 ? (
        <div className="card p-10 text-center">
          <p className="h-display text-2xl">{q ? "No entries match that search." : "No entries yet."}</p>
          {!q && <Link href="/journal/new" className="btn-primary mt-5">Write your first entry</Link>}
        </div>
      ) : (
        <ul className="space-y-3">
          {entries.map((e) => (
            <li key={e.id}>
              <Link href={`/journal/${e.id}`} className="card block p-5 transition hover:shadow-md">
                <div className="flex items-center justify-between gap-3 text-xs text-muted">
                  <span>{fmtDate(e.entry_date, { weekday: "short", month: "short", day: "numeric", year: "numeric" })}</span>
                  <span>{e.status === "processed" ? `${e.n} memories` : e.status === "failed" ? "Needs attention" : "Organizing…"}{e.source === "conversation" ? " · with reflections" : ""}</span>
                </div>
                <p className="h-display mt-1.5 text-xl">{e.title ?? "Untitled entry"}</p>
                <p className="mt-1 line-clamp-2 text-[15px] text-muted">{e.summary ?? e.content}</p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
