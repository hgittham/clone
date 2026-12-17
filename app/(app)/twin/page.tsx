import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { TwinChat } from "@/components/TwinChat";
import { deleteConversation } from "@/app/actions";

export const metadata = { title: "Digital twin" };

export default async function Twin({ searchParams }: { searchParams: Promise<{ c?: string; mode?: string; ask?: string }> }) {
  const user = await requireUser();
  const { c, mode, ask } = await searchParams;
  const sql = await db();
  const [convs, [{ n }]] = await Promise.all([
    sql<{ id: string; mode: string; title: string | null; updated_at: Date }[]>`
      SELECT id, mode, title, updated_at FROM conversations WHERE user_id = ${user.id} ORDER BY updated_at DESC LIMIT 30`,
    sql<{ n: number }[]>`SELECT count(*)::int AS n FROM memories WHERE user_id = ${user.id} AND status = 'active'`,
  ]);
  const current = c && /^[0-9a-f-]{36}$/i.test(c) ? convs.find((x) => x.id === c) : undefined;
  if (current?.mode === "heart") redirect(`/heart?c=${current.id}`);
  const messages = current
    ? await sql<{ role: "user" | "assistant"; content: string; citations: { n: number; id: string; kind: string; content: string; provenance: string; date: string | null; entry_id: string | null }[] }[]>`
        SELECT role, content, citations FROM messages WHERE conversation_id = ${current.id} ORDER BY created_at`
    : [];
  const initialMode = (current?.mode ?? mode) === "understand" ? "understand" : "talk";

  // Saved citations only contain cited memories; re-index them by their original number.
  const initialMessages = messages.map((m) => {
    if (m.role !== "assistant") return { role: m.role, content: m.content };
    const ev: never[] = [];
    for (const cit of m.citations ?? []) (ev as unknown as typeof m.citations)[cit.n - 1] = cit;
    return { role: m.role, content: m.content, evidence: ev };
  });

  return (
    <div className="mx-auto grid max-w-6xl gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
      <aside className="hidden lg:block">
        <Link href="/twin" className="btn-outline mb-4 w-full">+ New conversation</Link>
        <ul className="space-y-0.5">
          {convs.map((x) => (
            <li key={x.id} className="group flex items-center">
              <Link href={`/twin?c=${x.id}`} className={`min-w-0 flex-1 truncate rounded-lg px-2.5 py-1.5 text-sm ${x.id === current?.id ? "bg-card ring-1 ring-line" : "text-muted hover:text-ink"}`}>
                <span className="mr-1.5 text-[10px] uppercase text-accent">{x.mode === "talk" ? "Me" : x.mode === "heart" ? "H2H" : "Why"}</span>{x.title ?? "Conversation"}
              </Link>
              <form action={deleteConversation} className="hidden group-hover:block"><input type="hidden" name="id" value={x.id} /><button className="px-1.5 text-xs text-muted hover:text-warn" title="Delete">×</button></form>
            </li>
          ))}
        </ul>
      </aside>
      <TwinChat key={current?.id ?? "new"} name={user.display_name} conversationId={current?.id ?? null} initialMode={initialMode}
        initialMessages={initialMessages} initialAsk={current ? undefined : ask} memoryCount={n} />
    </div>
  );
}
