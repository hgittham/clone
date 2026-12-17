import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { Composer } from "@/components/Composer";
import { KindBadge } from "@/components/MemoryBadges";
import { fmtDate } from "@/lib/format";
import { Greeting } from "@/components/Greeting";

export const metadata = { title: "Home" };

export default async function Home() {
  const user = await requireUser();
  if (!user.onboarded) redirect("/onboarding");
  const sql = await db();
  const [[stats], recent, people, rewind] = await Promise.all([
    sql<{ entries: number; memories: number; people: number; days: number }[]>`
      SELECT (SELECT count(*)::int FROM journal_entries WHERE user_id = ${user.id}) AS entries,
             (SELECT count(*)::int FROM memories WHERE user_id = ${user.id} AND status = 'active') AS memories,
             (SELECT count(*)::int FROM people WHERE user_id = ${user.id}) AS people,
             (SELECT count(DISTINCT entry_date)::int FROM journal_entries WHERE user_id = ${user.id} AND entry_date > current_date - 30) AS days`,
    sql<{ id: string; kind: string; content: string; created_at: Date; entry_id: string | null }[]>`
      SELECT id, kind, content, created_at, entry_id FROM memories WHERE user_id = ${user.id} AND status = 'active'
      ORDER BY created_at DESC LIMIT 6`,
    sql<{ id: string; name: string; relationship: string | null; n: number }[]>`
      SELECT p.id, p.name, p.relationship, count(mp.memory_id)::int AS n FROM people p
      LEFT JOIN memory_people mp ON mp.person_id = p.id
      WHERE p.user_id = ${user.id} GROUP BY p.id ORDER BY n DESC LIMIT 5`,
    sql<{ id: string; title: string | null; summary: string | null; entry_date: string; years: number }[]>`
      SELECT id, title, summary, to_char(entry_date, 'YYYY-MM-DD') AS entry_date,
             (extract(year FROM current_date) - extract(year FROM entry_date))::int AS years
      FROM journal_entries WHERE user_id = ${user.id}
        AND extract(month FROM entry_date) = extract(month FROM current_date)
        AND extract(day FROM entry_date) = extract(day FROM current_date)
        AND entry_date < current_date
      ORDER BY entry_date DESC LIMIT 1`,
  ]);
  const first = user.display_name.split(" ")[0];

  return (
    <div className="mx-auto max-w-5xl space-y-10">
      <section className="fade-up">
        <h1 className="h-display text-4xl sm:text-5xl"><Greeting name={first} /></h1>
        <p className="mt-2 text-muted">
          {stats.entries === 0
            ? "Your story starts with a single entry. Write anything: today, a memory, an opinion."
            : `${stats.memories} memories from ${stats.entries} ${stats.entries === 1 ? "entry" : "entries"} · ${stats.days} day${stats.days === 1 ? "" : "s"} journaled this month`}
        </p>
      </section>

      <section>
        <Composer />
        <p className="mt-3 text-sm text-muted">
          Already written a lot elsewhere? <Link href="/imports" className="text-ink underline underline-offset-2">Import your ChatGPT, Claude or Google history, or documents</Link>.
        </p>
      </section>

      <Link href="/heart" className="card flex items-center justify-between gap-4 p-5 transition hover:shadow-md">
        <div>
          <p className="h-display text-xl">Upset with someone?</p>
          <p className="text-sm text-muted">Talk it through in Heart to Heart: see their side, find middle ground, and draft what to say.</p>
        </div>
        <span className="btn-outline shrink-0">Start →</span>
      </Link>

      {rewind[0] && (
        <Link href={`/journal/${rewind[0].id}`} className="card block p-6 transition hover:shadow-md">
          <p className="text-xs uppercase tracking-widest text-accent">Memory rewind · {rewind[0].years} year{rewind[0].years === 1 ? "" : "s"} ago today</p>
          <p className="h-display mt-2 text-2xl">{rewind[0].title ?? "Untitled entry"}</p>
          {rewind[0].summary && <p className="mt-1 text-muted">{rewind[0].summary}</p>}
        </Link>
      )}

      <section className="grid gap-6 lg:grid-cols-3">
        <Link href="/twin" className="card group relative overflow-hidden p-6 lg:col-span-1">
          <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-accent-soft transition group-hover:scale-110" />
          <div className="relative">
            <p className="text-xs uppercase tracking-widest text-muted">Your digital twin</p>
            <p className="h-display mt-3 text-2xl">Talk to yourself.<br />Understand yourself.</p>
            <p className="mt-2 text-sm text-muted">{stats.memories < 5 ? "Your twin gets better with every entry. Add a few more to bring it to life." : `Grounded in ${stats.memories} of your memories.`}</p>
            <span className="btn-accent mt-5">Open twin →</span>
          </div>
        </Link>

        <div className="card p-6 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="h-display text-xl">Recent memories</h2>
            <Link href="/memories" className="text-sm text-muted hover:text-ink">All memories →</Link>
          </div>
          {recent.length === 0 ? (
            <p className="text-sm text-muted">Memories appear here a few seconds after you save an entry.</p>
          ) : (
            <ul className="divide-y divide-line">
              {recent.map((m) => (
                <li key={m.id} className="flex items-start justify-between gap-4 py-3">
                  <p className="text-[15px]">{m.content}</p>
                  <KindBadge kind={m.kind} />
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {people.length > 0 && (
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="h-display text-xl">People in your story</h2>
            <Link href="/people" className="text-sm text-muted hover:text-ink">All people →</Link>
          </div>
          <div className="flex flex-wrap gap-2">
            {people.map((p) => (
              <Link key={p.id} href={`/people/${p.id}`} className="card flex items-center gap-2 px-3 py-2 text-sm hover:shadow-sm">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-accent-soft text-xs text-accent">{p.name.slice(0, 1)}</span>
                {p.name}{p.relationship && <span className="text-muted">· {p.relationship}</span>}
              </Link>
            ))}
          </div>
        </section>
      )}
      <p className="text-center text-xs text-muted">Joined {fmtDate(user.created_at)} · Private by default</p>
    </div>
  );
}
