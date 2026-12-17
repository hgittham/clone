import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { listMemories } from "@/lib/memories";
import { MemoryCard } from "@/components/MemoryCard";
import { PersonForm } from "@/components/PersonForm";
import { deletePerson } from "@/app/actions";

export default async function Person({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const sql = await db();
  const [p] = await sql<{ id: string; name: string; relationship: string | null; notes: string | null }[]>`
    SELECT id, name, relationship, notes FROM people WHERE id = ${id} AND user_id = ${user.id}`;
  if (!p) notFound();
  const memories = await listMemories(user.id, { personId: id, includeHidden: true });
  return (
    <div className="mx-auto grid max-w-5xl gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0">
        <Link href="/people" className="text-sm text-muted hover:text-ink">← People</Link>
        <div className="mt-5 flex items-center gap-4">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-accent-soft font-serif text-2xl text-accent">{p.name.slice(0, 1)}</span>
          <div>
            <h1 className="h-display text-4xl">{p.name}</h1>
            <p className="text-muted">{p.relationship ?? "Relationship not set"}</p>
          </div>
        </div>
        <div className="mt-6 flex flex-wrap gap-2">
          <Link href={`/twin?mode=understand&ask=${encodeURIComponent(`What have I documented about ${p.name}, and what does our relationship seem like?`)}`} className="btn-accent">Ask my twin about {p.name}</Link>
          <Link href={`/heart?person=${p.id}`} className="btn-outline">Heart to Heart about {p.name}</Link>
        </div>
        <h2 className="h-display mt-10 mb-3 text-xl">Shared memories ({memories.length})</h2>
        <div className="space-y-3">{memories.map((m) => <MemoryCard key={m.id} m={m} />)}</div>
      </div>
      <aside className="space-y-3">
        <PersonForm p={p} />
        <form action={deletePerson}><input type="hidden" name="id" value={p.id} /><button className="btn-ghost text-warn">Remove person (memories are kept)</button></form>
        <p className="text-xs text-muted">This is your private record. {p.name} can&apos;t see anything you write about them.</p>
      </aside>
    </div>
  );
}
