import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { listMemories } from "@/lib/memories";
import { fmtDate } from "@/lib/format";
import { MemoryCard } from "@/components/MemoryCard";
import { EntryStatusPoller } from "@/components/EntryStatus";
import { EntryEditor } from "@/components/EntryEditor";
import { deleteEntry, reprocessEntry } from "@/app/actions";

export default async function EntryPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ edit?: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const { edit } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const sql = await db();
  const [e] = await sql<{ id: string; title: string | null; content: string; summary: string | null; followups: { question: string; answer: string }[]; entry_date: string; status: string; error: string | null; created_at: Date }[]>`
    SELECT id, title, content, summary, followups, to_char(entry_date, 'YYYY-MM-DD') AS entry_date, status, error, created_at
    FROM journal_entries WHERE id = ${id} AND user_id = ${user.id}`;
  if (!e) notFound();
  const memories = await listMemories(user.id, { entryId: id, includeHidden: true });
  const answered = (e.followups ?? []).filter((f) => f.answer?.trim());

  if (edit) {
    return <div className="mx-auto max-w-3xl"><EntryEditor id={e.id} title={e.title} content={e.content} entryDate={e.entry_date} /></div>;
  }

  return (
    <div className="mx-auto grid max-w-6xl gap-10 lg:grid-cols-[minmax(0,1fr)_380px]">
      <article className="min-w-0">
        <Link href="/journal" className="text-sm text-muted hover:text-ink">← Journal</Link>
        <p className="mt-6 text-sm text-muted">{fmtDate(e.entry_date, { weekday: "long", month: "long", day: "numeric", year: "numeric" })}</p>
        <h1 className="h-display mt-1 text-4xl">{e.title ?? "Untitled entry"}</h1>
        <div className="mt-6 whitespace-pre-wrap font-serif text-[19px] leading-[1.7]">{e.content}</div>
        {answered.length > 0 && (
          <div className="mt-10 space-y-5 border-t border-line pt-6">
            <p className="text-xs uppercase tracking-widest text-muted">Reflections</p>
            {answered.map((f) => (
              <div key={f.question}>
                <p className="text-sm text-muted">{f.question}</p>
                <p className="mt-1 whitespace-pre-wrap font-serif text-[17px] leading-relaxed">{f.answer}</p>
              </div>
            ))}
          </div>
        )}
        <div className="mt-10 flex flex-wrap gap-2 border-t border-line pt-5">
          <Link href={`/journal/${e.id}?edit=1`} className="btn-outline">Edit entry</Link>
          <form action={reprocessEntry}><input type="hidden" name="id" value={e.id} /><button className="btn-ghost">Re-organize memories</button></form>
          <form action={deleteEntry}><input type="hidden" name="id" value={e.id} /><button className="btn-ghost text-warn">Delete entry and its memories</button></form>
        </div>
      </article>

      <aside className="space-y-3 lg:sticky lg:top-10 lg:self-start">
        <div className="flex items-baseline justify-between">
          <h2 className="h-display text-xl">Extracted memories</h2>
          <span className="text-xs text-muted">{memories.length}</span>
        </div>
        {e.summary && <p className="text-sm text-muted"><span className="text-ink">AI summary:</span> {e.summary}</p>}
        <EntryStatusPoller id={e.id} status={e.status} />
        {e.status === "failed" && (
          <div className="card border-warn/40 p-4 text-sm">
            <p className="text-warn">I couldn&apos;t organize this entry.</p>
            <p className="mt-1 text-muted">Your original text is safe. Try again in a moment.</p>
            <form action={reprocessEntry} className="mt-3"><input type="hidden" name="id" value={e.id} /><button className="btn-outline">Try again</button></form>
          </div>
        )}
        {memories.map((m) => <MemoryCard key={m.id} m={m} showSource={false} />)}
        {e.status === "processed" && memories.length === 0 && <p className="text-sm text-muted">No memories were extracted from this entry.</p>}
        <p className="pt-2 text-xs text-muted">Every memory links back to this entry. Edit, hide, or delete anything that&apos;s wrong; hidden memories are never used by your twin.</p>
      </aside>
    </div>
  );
}
