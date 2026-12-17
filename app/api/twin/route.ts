import { NextResponse } from "next/server";
import { streamText } from "ai";
import { apiUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { AI_MOCK, MODELS } from "@/lib/ai";
import { retrieveMemories, perspectiveChanges } from "@/lib/retrieve";
import { twinSystemPrompt, type TwinMode } from "@/lib/twin";
import { parseCitations } from "@/lib/memory-utils";

export const maxDuration = 60;

type Body = { conversationId?: string; mode?: TwinMode; message?: string };

export async function POST(req: Request) {
  const user = await apiUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as Body;
  const mode: TwinMode = body.mode === "understand" ? "understand" : "talk";
  const message = (body.message ?? "").trim().slice(0, 4000);
  if (!message) return NextResponse.json({ error: "Empty message" }, { status: 400 });

  const sql = await db();
  let conversationId = body.conversationId;
  if (conversationId) {
    const [c] = await sql`SELECT id FROM conversations WHERE id = ${conversationId} AND user_id = ${user.id}`;
    if (!c) conversationId = undefined;
  }
  if (!conversationId) {
    const [c] = await sql<{ id: string }[]>`
      INSERT INTO conversations (user_id, mode, title) VALUES (${user.id}, ${mode}, ${message.slice(0, 80)}) RETURNING id`;
    conversationId = c.id;
  }

  const history = await sql<{ role: "user" | "assistant"; content: string }[]>`
    SELECT role, content FROM messages WHERE conversation_id = ${conversationId} ORDER BY created_at DESC LIMIT 12`;
  history.reverse();

  // Retrieval uses the latest question plus a little recent context for follow-ups like "why?".
  const lastUser = [...history].reverse().find((h) => h.role === "user")?.content ?? "";
  const retrievalQuery = message.length < 40 && lastUser ? `${lastUser}\n${message}` : message;
  const evidence = await retrieveMemories(user.id, retrievalQuery, 14);
  const changes = await perspectiveChanges(user.id, evidence.map((e) => e.id));
  const samples =
    mode === "talk"
      ? (
          await sql<{ content: string }[]>`
            SELECT left(content, 500) AS content FROM journal_entries WHERE user_id = ${user.id} AND source IN ('text','conversation','chatgpt','claude')
            ORDER BY created_at DESC LIMIT 3`
        ).map((r) => r.content)
      : [];

  await sql`INSERT INTO messages (conversation_id, role, content) VALUES (${conversationId}, 'user', ${message})`;

  const today = new Date().toISOString().slice(0, 10);
  const system = twinSystemPrompt(mode, user, evidence, changes, samples, today);
  const evidenceMeta = evidence.map((e, i) => ({
    n: i + 1,
    id: e.id,
    kind: e.kind,
    content: e.content,
    provenance: e.provenance,
    date: e.occurred_on || e.entry_date,
    entry_id: e.entry_id,
  }));

  const saveAnswer = async (text: string) => {
    const cited = parseCitations(text)
      .map((n) => evidenceMeta[n - 1])
      .filter(Boolean);
    await sql`INSERT INTO messages (conversation_id, role, content, citations)
              VALUES (${conversationId}, 'assistant', ${text}, ${sql.json(cited as never)})`;
    await sql`UPDATE conversations SET updated_at = now() WHERE id = ${conversationId}`;
  };

  const headers = {
    "Content-Type": "text/plain; charset=utf-8",
    "X-Conversation-Id": conversationId!,
    "X-Evidence": Buffer.from(JSON.stringify(evidenceMeta)).toString("base64url"),
    "Cache-Control": "no-store",
  };

  if (AI_MOCK) {
    const text = evidence.length
      ? `(${mode === "talk" ? "Talk as Me" : "Understand Me"} — local mock) Here's what I found: ${evidence
          .slice(0, 3)
          .map((e, i) => `${e.content} [M${i + 1}]`)
          .join(" ")}`
      : "I haven't documented anything about that yet.";
    await saveAnswer(text);
    return new Response(text, { headers });
  }

  const result = streamText({
    model: MODELS.twin,
    system,
    messages: [...history, { role: "user" as const, content: message }],
    onFinish: async ({ text }) => {
      await saveAnswer(text);
    },
    onError: ({ error }) => {
      console.error("twin stream error", error instanceof Error ? error.message : error);
    },
  });
  return result.toTextStreamResponse({ headers });
}
