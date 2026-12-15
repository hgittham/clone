import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { listMemories } from "@/lib/memories";
import { MemoryCard } from "@/components/MemoryCard";
import { AddMemory } from "@/components/AddMemory";
import { KIND_LABELS, MEMORY_KINDS } from "@/lib/memory-utils";

export const metadata = { title: "My memories" };

export default async function Memories({ searchParams }: { searchParams: Promise<{ q?: string; kind?: string; hidden?: string }> }) {
  const user = await requireUser();
  const { q, kind, hidden } = await searchParams;
  const validKind = kind && (MEMORY_KINDS as readonly string[]).includes(kind) ? kind : undefined;
  const memories = await listMemories(user.id, { q, kind: validKind, includeHidden: !!hidden });
  const qs = (k?: string, h: boolean = !!hidden) => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (k) p.set("kind", k);
    if (h) p.set("hidden", "1");
    const s = p.toString();
    return s ? `?${s}` : "";
  };

  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="h-display text-4xl">My memories</h1>
          <p className="mt-1 text-muted">Everything Clone has learned about you, and exactly where it came from.</p>
        </div>
        <AddMemory />
      </div>
      <form className="mb-4 flex gap-2">
        {validKind && <input type="hidden" name="kind" value={validKind} />}
        <input name="q" defaultValue={q} placeholder="Search in plain language, e.g. “times I felt proud” or “Dad”" className="input" />
        <button className="btn-primary">Search</button>
      </form>
      <div className="mb-6 flex flex-wrap items-center gap-1.5">
        <Link href={`/memories${qs()}`} className={`chip ${!validKind ? "border-ink text-ink" : ""}`}>All</Link>
        {MEMORY_KINDS.map((k) => (
          <Link key={k} href={`/memories${qs(k)}`} className={`chip ${validKind === k ? "border-ink text-ink" : ""}`}>{KIND_LABELS[k]}</Link>
        ))}
        <Link href={`/memories${qs(validKind, !hidden)}`} className="ml-auto text-xs text-muted hover:text-ink">
          {hidden ? "Hide hidden memories" : "Show hidden memories"}
        </Link>
      </div>
      {memories.length === 0 ? (
        <div className="card p-10 text-center text-muted">
          {q ? "Nothing documented matches that yet." : <>No memories yet. <Link href="/journal/new" className="text-ink underline">Write an entry</Link> and they&apos;ll appear here.</>}
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">{memories.map((m) => <MemoryCard key={m.id} m={m} />)}</div>
      )}
      <p className="mt-8 text-xs text-muted">
        <b>Stated by you</b>: directly in your words. <b>Extracted by AI</b>: identified from your entries. <b>AI inference</b>: a tentative interpretation, shown in italics with a confidence score.
      </p>
    </div>
  );
}
