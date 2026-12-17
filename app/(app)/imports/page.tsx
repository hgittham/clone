import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { ImportUploader } from "@/components/ImportUploader";
import { IMPORT_SOURCES, type ImportSource } from "@/lib/importers";
import { fmtDate } from "@/lib/format";
import { allImportsProgress } from "@/lib/imports";
import { ImportRunner } from "@/components/ImportRunner";
import { ConnectionsPanel, type CalendarConn } from "@/components/ConnectionsPanel";
import { googleConfigured } from "@/lib/google";

export const metadata = { title: "Import your history" };

const GUIDES = [
  { name: "ChatGPT", steps: "Settings → Data controls → Export data. You'll get an email with a .zip: upload it as is." },
  { name: "Claude", steps: "Settings → Privacy → Export data. Download the .zip from the email and upload it here." },
  { name: "Google", steps: "takeout.google.com → Deselect all → select My Activity (Search, YouTube, Gemini Apps…) → choose JSON format → export and upload the .zip." },
  { name: "Documents", steps: "Letters, notes, a memoir, old journals: PDF, .txt or .md. Each file is split into parts and read like journal entries." },
];

const CONNECT_ERRORS: Record<string, string> = {
  denied: "Google Calendar wasn't connected: permission was declined.",
  state: "That connection attempt expired. Please try again.",
  scope: "Please allow calendar access on Google's screen to connect.",
  exchange: "Google didn't complete the connection. Please try again.",
  not_configured: "Google Calendar isn't set up on this server yet.",
};

export default async function Imports({ searchParams }: { searchParams: Promise<{ connect_error?: string; connected?: string }> }) {
  const { connect_error, connected } = await searchParams;
  const user = await requireUser();
  const sql = await db();
  const imports = await sql<{ id: string; source: ImportSource; filename: string | null; status: string; created_at: Date; total: number; review: number; approved: number }[]>`
    SELECT i.id, i.source, i.filename, i.status, i.created_at,
      (SELECT count(*)::int FROM journal_entries e WHERE e.import_id = i.id) AS total,
      (SELECT count(*)::int FROM memories m JOIN journal_entries e ON e.id = m.entry_id WHERE e.import_id = i.id AND m.status = 'review') AS review,
      (SELECT count(*)::int FROM memories m JOIN journal_entries e ON e.id = m.entry_id WHERE e.import_id = i.id AND m.status = 'active') AS approved
    FROM imports i WHERE i.user_id = ${user.id} AND i.source <> 'gcal' ORDER BY i.created_at DESC`;
  const [conn] = await sql<NonNullable<CalendarConn>[]>`
    SELECT c.account_label, c.status, c.last_synced_at::text AS last_synced_at, c.last_error, c.import_id, COALESCE(i.auto_approve, false) AS auto_approve,
      (SELECT count(*)::int FROM memories m JOIN journal_entries e ON e.id = m.entry_id WHERE e.import_id = c.import_id AND m.status = 'review') AS review,
      (SELECT count(*)::int FROM journal_entries e WHERE e.import_id = c.import_id) AS days
    FROM connections c LEFT JOIN imports i ON i.id = c.import_id WHERE c.user_id = ${user.id} AND c.provider = 'google_calendar'`;
  const progress = await allImportsProgress(user.id);

  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="h-display text-4xl">Import your history</h1>
      <p className="mt-1 mb-8 max-w-2xl text-muted">
        Bring in what you&apos;ve already written elsewhere. Clone finds memories about you, and you review every one before your twin can use it.
      </p>
      <ConnectionsPanel conn={conn ?? null} configured={googleConfigured()}
        notice={connect_error ? CONNECT_ERRORS[connect_error] ?? "Couldn't connect." : connected ? "Google Calendar connected. Your first sync is running." : undefined} />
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
