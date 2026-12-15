import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { ProfileForm } from "@/components/ProfileForm";
import { DeleteAccount } from "@/components/DeleteAccount";
import { setTrainingOptIn, logout } from "@/app/actions";

export const metadata = { title: "Settings" };

function Section({ title, desc, children }: { title: string; desc?: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-4 border-t border-line py-8 md:grid-cols-[240px_1fr]">
      <div><h2 className="h-display text-xl">{title}</h2>{desc && <p className="mt-1 text-sm text-muted">{desc}</p>}</div>
      <div>{children}</div>
    </section>
  );
}

export default async function Settings() {
  const user = await requireUser();
  const sql = await db();
  const [usage] = await sql<{ entries: number; memories: number; chars: number }[]>`
    SELECT (SELECT count(*)::int FROM journal_entries WHERE user_id = ${user.id}) AS entries,
           (SELECT count(*)::int FROM memories WHERE user_id = ${user.id}) AS memories,
           (SELECT COALESCE(sum(length(content)),0)::int FROM journal_entries WHERE user_id = ${user.id}) AS chars`;
  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="h-display mb-6 text-4xl">Settings</h1>
      <Section title="Profile" desc="Used by your digital twin to represent you."><ProfileForm user={user} /></Section>

      <Section title="Privacy & consent" desc="Your account is private by default. Nothing is shared with anyone.">
        <ul className="mb-5 space-y-2 text-sm text-muted">
          <li>• Your entries are processed by AI models (via Vercel AI Gateway) only to build your memories and answer you.</li>
          <li>• Your twin is only visible to you. Sharing, family access, and legacy features will each need separate, explicit consent.</li>
          <li>• Hidden memories are never used by your twin.</li>
        </ul>
        <form action={setTrainingOptIn} className="card flex items-start justify-between gap-4 p-4">
          <label className="text-sm">
            <span className="font-medium">Allow my anonymized journal to improve Clone&apos;s models</span>
            <span className="mt-1 block text-muted">Off by default. Currently {user.training_opt_in ? "ON" : "OFF"}.</span>
          </label>
          <input type="hidden" name="training_opt_in" value={user.training_opt_in ? "" : "on"} />
          <button className="btn-outline shrink-0">{user.training_opt_in ? "Turn off" : "Turn on"}</button>
        </form>
      </Section>

      <Section title="Plan & usage" desc="Clone is in early preview. Paid plans come later.">
        <div className="card grid grid-cols-3 divide-x divide-line">
          {[["Entries", usage.entries], ["Memories", usage.memories], ["Words", Math.round(usage.chars / 5.5)]].map(([l, v]) => (
            <div key={l as string} className="p-4"><p className="h-display text-2xl">{Number(v).toLocaleString()}</p><p className="text-xs text-muted">{l}</p></div>
          ))}
        </div>
        <p className="mt-3 text-sm text-muted">Plan: <b className="text-ink">Free preview</b></p>
      </Section>

      <Section title="Your data" desc="You own everything you put into Clone.">
        <a href="/api/export" className="btn-outline">Export all my data (JSON)</a>
        <p className="mt-2 text-xs text-muted">Includes original entries, memories with provenance, people, and twin conversations.</p>
      </Section>

      <Section title="Account">
        <p className="mb-4 text-sm text-muted">Signed in as {user.email}</p>
        <form action={logout} className="mb-8"><button className="btn-outline">Sign out</button></form>
        <DeleteAccount />
      </Section>
    </div>
  );
}
