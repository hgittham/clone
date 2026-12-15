import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { KIND_LABELS, type MemoryKind } from "@/lib/memory-utils";

export const metadata = { title: "Life timeline" };

type Row = { id: string; kind: string; content: string; date: string; occurred_text: string | null; dated: boolean; entry_id: string | null };

export default async function Timeline({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  const user = await requireUser();
  const { kind } = await searchParams;
  const sql = await db();
  const rows = await sql<Row[]>`
    SELECT m.id, m.kind, m.content, m.occurred_text, m.entry_id, m.occurred_on IS NOT NULL AS dated,
           to_char(COALESCE(m.occurred_on, e.entry_date, m.created_at::date), 'YYYY-MM-DD') AS date
    FROM memories m LEFT JOIN journal_entries e ON e.id = m.entry_id
    WHERE m.user_id = ${user.id} AND m.status = 'active'
      ${kind === "events" ? sql`AND m.kind IN ('event','relationship','goal')` : sql``}
    ORDER BY COALESCE(m.occurred_on, e.entry_date, m.created_at::date) DESC, m.created_at DESC
    LIMIT 500`;

  const byYear = new Map<string, Map<string, Row[]>>();
  for (const r of rows) {
    const y = r.date.slice(0, 4);
    const mo = r.date.slice(0, 7);
    if (!byYear.has(y)) byYear.set(y, new Map());
    const months = byYear.get(y)!;
    if (!months.has(mo)) months.set(mo, []);
    months.get(mo)!.push(r);
  }

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="h-display text-4xl">Life timeline</h1>
      <p className="mt-1 text-muted">Your memories in the order they happened. Undated memories use the day you wrote about them.</p>
      <div className="mt-5 mb-10 flex gap-1.5">
        <Link href="/timeline" className={`chip ${kind !== "events" ? "border-ink text-ink" : ""}`}>Everything</Link>
        <Link href="/timeline?kind=events" className={`chip ${kind === "events" ? "border-ink text-ink" : ""}`}>Experiences & milestones</Link>
      </div>
      {rows.length === 0 && <div className="card p-10 text-center text-muted">Your timeline fills in as you journal.</div>}
      {[...byYear.entries()].map(([year, months]) => (
        <section key={year} className="mb-12">
          <h2 className="h-display sticky top-14 z-10 bg-paper/90 py-2 text-3xl backdrop-blur lg:top-0">{year}</h2>
          {[...months.entries()].map(([mo, items]) => (
            <div key={mo} className="mt-4 border-l border-line pl-6">
              <p className="-ml-[29px] mb-3 flex items-center gap-3 text-sm text-muted">
                <span className="h-2 w-2 rounded-full bg-accent ring-4 ring-paper" />
                {new Date(`${mo}-01T12:00:00Z`).toLocaleDateString("en-US", { month: "long", timeZone: "UTC" })}
              </p>
              <ul className="space-y-2">
                {items.map((r) => (
                  <li key={r.id} className="card px-4 py-3">
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-[15px]">{r.content}</p>
                      <span className="chip shrink-0">{KIND_LABELS[r.kind as MemoryKind] ?? r.kind}</span>
                    </div>
                    <div className="mt-1.5 flex gap-3 text-xs text-muted">
                      <span>{r.occurred_text ?? (r.dated ? r.date : `written ${r.date}`)}</span>
                      {r.entry_id && <Link href={`/journal/${r.entry_id}`} className="hover:text-ink">Source →</Link>}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}
