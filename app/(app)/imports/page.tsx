import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { ImportUploader } from "@/components/ImportUploader";
import { IMPORT_SOURCES, type ImportSource } from "@/lib/importers";
import { fmtDate } from "@/lib/format";
import { allImportsProgress } from "@/lib/imports";
import { ImportRunner } from "@/components/ImportRunner";

export const metadata = { title: "Import your history" };

const GUIDES = [
  { name: "ChatGPT", steps: "Settings → Data controls → Export data. You'll get an email with a .zip: upload it as is." },
  { name: "Claude", steps: "Settings → Privacy → Export data. Download the .zip from the email and upload it here." },
  { name: "Google", steps: "takeout.google.com → Deselect all → select My Activity (Search, YouTube, Gemini Apps…) → choose JSON format → export and upload the .zip." },
  { name: "Documents", steps: "Letters, notes, a memoir, old journals: PDF, .txt or .md. Each file is split into parts and read like journal entries." },
];

export default async function Imports() {
  const user = await requireUser();
  const sql = await db();
  const imports = await sql<{ id: string; source: ImportSource; filename: string | null; status: string; created_at: Date; total: number; review: number; approved: number }[]>`
    SELECT i.id, i.source, i.filename, i.status, i.created_at,
      (SELECT count(*)::int FROM journal_entries e WHERE e.import_id = i.id) AS total,
      (SELECT count(*)::int FROM memories m JOIN journal_entries e ON e.id = m.entry_id WHERE e.import_id = i.id AND m.status = 'review') AS review,
      (SELECT count(*)::int FROM memories m JOIN journal_entries e ON e.id = m.entry_id WHERE e.import_id = i.id AND m.status = 'active') AS approved
    FROM imports i WHERE i.user_id = ${user.id} ORDER BY i.created_at DESC`;
  const progress = await allImportsProgress(user.id);

  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="h-display text-4xl">Import your history</h1>
      <p className="mt-1 mb-8 max-w-2xl text-muted">
        Bring in what you&apos;ve already written elsewhere. Clone finds memories about you, and you review every one before your twin can use it.
      </p>
      {progress.pending > 0 && <div className="mb-6"><ImportRunner id={null} initial={progress} /></div>}
      <ImportUploader />

      <div className="mt-8 grid gap-3 sm:grid-cols-2">
        {GUIDES.map((g) => (
          <div key={g.name} className="card p-4">
            <p className="font-medium">{g.name}</p>
            <p className="mt-1 text-sm text-muted">{g.steps}</p>
          </div>
        ))}
      </div>

      {imports.length > 0 && (
        <section className="mt-12">
          <h2 className="h-display mb-3 text-xl">Your imports</h2>
          <ul className="card divide-y divide-line">
            {imports.map((i) => (
              <li key={i.id}>
                <Link href={`/imports/${i.id}`} className="flex items-center justify-between gap-4 p-4 hover:bg-paper">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{i.filename ?? IMPORT_SOURCES[i.source]}</p>
                    <p className="text-sm text-muted">{IMPORT_SOURCES[i.source]} · {i.total.toLocaleString()} {i.total === 1 ? "item" : "items"} · {fmtDate(i.created_at)}</p>
                  </div>
                  <span className={`chip shrink-0 ${i.review ? "border-accent text-accent" : ""}`}>
                    {i.status !== "ready" ? "Processing" : i.review ? `${i.review} to review` : `${i.approved} memories`}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
