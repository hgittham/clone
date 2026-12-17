import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { HeartStart } from "@/components/HeartStart";
import { TwinChat } from "@/components/TwinChat";
import { fmtDate } from "@/lib/format";

export const metadata = { title: "Heart to Heart" };

type Cit = { n: number; id: string; kind: string; content: string; provenance: string; date: string | null; entry_id: string | null };

export default async function Heart({ searchParams }: { searchParams: Promise<{ c?: string; person?: string }> }) {
  const user = await requireUser();
  const { c, person } = await searchParams;
  const sql = await db();
  const [people, convs, [{ n }]] = await Promise.all([
    sql<{ id: string; name: string; relationship: string | null }[]>`
      SELECT p.id, p.name, p.relationship FROM people p LEFT JOIN memory_people mp ON mp.person_id = p.id
      WHERE p.user_id = ${user.id} GROUP BY p.id ORDER BY count(mp.memory_id) DESC, p.name`,
    sql<{ id: string; title: string | null; updated_at: Date; person_name: string | null }[]>`
      SELECT c.id, c.title, c.updated_at, p.name AS person_name FROM conversations c LEFT JOIN people p ON p.id = c.person_id
      WHERE c.user_id = ${user.id} AND c.mode = 'heart' ORDER BY c.updated_at DESC LIMIT 20`,
    sql<{ n: number }[]>`SELECT count(*)::int AS n FROM memories WHERE user_id = ${user.id} AND status = 'active'`,
  ]);
  const current = c && /^[0-9a-f-]{36}$/i.test(c) ? convs.find((x) => x.id === c) : undefined;

  let chat = null;
  if (current) {
    const [meta] = await sql<{ person_id: string | null }[]>`SELECT person_id FROM conversations WHERE id = ${current.id}`;
    const msgs = await sql<{ role: "user" | "assistant"; content: string; citations: Cit[] }[]>`
      SELECT role, content, citations FROM messages WHERE conversation_id = ${current.id} ORDER BY created_at`;
    const initialMessages = msgs.map((m) => {
      if (m.role !== "assistant") return { role: m.role, content: m.content };
      const ev: Cit[] = [];
      for (const cit of m.citations ?? []) ev[cit.n - 1] = cit;
      return { role: m.role, content: m.content, evidence: ev };
    });
    chat = (
      <TwinChat key={current.id} name={user.display_name} conversationId={current.id} initialMode="heart" lockedMode="heart"
        initialMessages={initialMessages} memoryCount={n} personId={meta?.person_id ?? null} basePath="/heart"
        title={`Heart to Heart${current.person_name ? ` · ${current.person_name}` : ""}`} />
    );
  }

  return (
    <div className="mx-auto grid max-w-6xl gap-8 lg:grid-cols-[minmax(0,1fr)_240px]">
      <div className="min-w-0">
        {chat ?? (
          <>
            <h1 className="h-display text-4xl">Heart to Heart</h1>
            <p className="mt-2 mb-8 max-w-2xl text-muted">
              Upset with someone? Talk it through privately. I&apos;ll help you understand what you&apos;re feeling, see their side using what you&apos;ve
              documented about them, find middle ground, and draft what you might say.
            </p>
            <HeartStart name={user.display_name} people={people} memoryCount={n} presetPersonId={person} />
            <p className="mt-4 text-xs text-muted">
              AI guidance, not therapy. If you&apos;re ever unsafe or in crisis, please reach out to someone you trust or a local crisis line.
            </p>
          </>
        )}
      </div>
      <aside>
        <Link href="/heart" className="btn-outline mb-4 w-full">+ New Heart to Heart</Link>
        {convs.length > 0 && <p className="mb-2 text-xs uppercase tracking-widest text-muted">Past conversations</p>}
        <ul className="space-y-0.5">
          {convs.map((x) => (
            <li key={x.id}>
              <Link href={`/heart?c=${x.id}`} className={`block rounded-lg px-2.5 py-2 text-sm ${x.id === current?.id ? "bg-card ring-1 ring-line" : "text-muted hover:text-ink"}`}>
                <span className="block truncate">{x.person_name ?? "Someone"}</span>
                <span className="text-xs text-muted">{fmtDate(x.updated_at)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </aside>
    </div>
  );
}
