import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { importProgress } from "@/lib/imports";
import { IMPORT_SOURCES, type ImportSource } from "@/lib/importers";
import { KIND_LABELS, type MemoryKind } from "@/lib/memory-utils";
import { ImportRunner } from "@/components/ImportRunner";
import { approveImportMemories, deleteImport, reviewMemory } from "@/app/actions";
import { SubmitButton } from "@/components/SubmitButton";

export default async function ImportDetail({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const sql = await db();
  const [imp] = await sql<{ id: string; source: ImportSource; filename: string | null }[]>`
    SELECT id, source, filename FROM imports WHERE id = ${id} AND user_id = ${user.id}`;
  if (!imp) notFound();
  const progress = (await importProgress(user.id, id))!;
  const pending = await sql<{ id: string; kind: string; content: string; provenance: string; confidence: number; entry_id: string; entry_title: string | null; entry_date: string }[]>`
    SELECT m.id, m.kind, m.content, m.provenance, m.confidence, m.entry_id, e.title AS entry_title, to_char(e.entry_date, 'YYYY-MM-DD') AS entry_date
    FROM memories m JOIN journal_entries e ON e.id = m.entry_id
    WHERE e.import_id = ${id} AND m.user_id = ${user.id} AND m.status = 'review'
    ORDER BY e.entry_date DESC, m.created_at LIMIT 300`;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <Link href="/imports" className="text-sm text-muted hover:text-ink">← Imports</Link>
        <h1 className="h-display mt-4 text-3xl">{imp.filename ?? IMPORT_SOURCES[imp.source]}</h1>
        <p className="mt-1 text-muted">
          {IMPORT_SOURCES[imp.source]} · {progress.total.toLocaleString()} {progress.total === 1 ? "item" : "items"} · {progress.approved} approved · {progress.review} waiting for review
        </p>
      </div>

      <ImportRunner id={id} initial={progress} />

      {pending.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted">Approve what&apos;s right. Discard anything wrong or that you don&apos;t want your twin to know.</p>
          <form action={approveImportMemories}>
            <input type="hidden" name="import_id" value={id} />
            <SubmitButton pendingText="Approving…">Approve all {progress.review}</SubmitButton>
          </form>
        </div>
      )}

      <ul className="space-y-2">
        {pending.map((m) => (
          <li key={m.id} className="card p-4">
            <p className={`text-[15px] ${m.provenance === "inferred" ? "italic" : ""}`}>{m.content}</p>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="chip">{KIND_LABELS[m.kind as MemoryKind] ?? m.kind}</span>
                {m.provenance === "inferred" && <span className="chip border-dashed text-warn">AI inference · {Math.round(m.confidence * 100)}%</span>}
                <Link href={`/journal/${m.entry_id}`} className="text-muted hover:text-ink">from “{m.entry_title ?? "item"}” · {m.entry_date}</Link>
              </div>
              <div className="flex gap-1">
                <form action={reviewMemory}><input type="hidden" name="id" value={m.id} /><input type="hidden" name="decision" value="approve" /><button className="btn-outline px-3 py-1 text-xs">Approve</button></form>
                <form action={reviewMemory}><input type="hidden" name="id" value={m.id} /><input type="hidden" name="decision" value="discard" /><button className="btn-ghost px-3 py-1 text-xs">Discard</button></form>
              </div>
            </div>
          </li>
        ))}
      </ul>
      {progress.pending === 0 && pending.length === 0 && (
        <div className="card p-8 text-center text-muted">
          {progress.approved ? <>All done. These memories are now part of your twin. <Link href="/memories" className="text-ink underline">See your memories</Link></> : "No memories about you were found in this import."}
        </div>
      )}

      <form action={deleteImport} className="border-t border-line pt-5">
        <input type="hidden" name="id" value={id} />
        <button className="btn-ghost text-warn">Delete this import and every memory from it</button>
      </form>
    </div>
  );
}
