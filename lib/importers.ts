// Pure parsers for outside history exports. They run in the browser so large
// exports never have to be uploaded whole: only the user's own words are sent.

export type ImportSource = "chatgpt" | "claude" | "google" | "file" | "gcal";
export type ImportItem = { external_id: string; title: string; date: string; text: string };

export const IMPORT_SOURCES: Record<ImportSource, string> = {
  chatgpt: "ChatGPT history",
  claude: "Claude history",
  google: "Google activity",
  file: "Document",
  gcal: "Google Calendar",
};

const MAX_ITEM_CHARS = 6000;
export const MAX_ITEMS_PER_IMPORT = 2000;

const isoDay = (d: Date) => (isNaN(d.getTime()) ? new Date().toISOString().slice(0, 10) : d.toISOString().slice(0, 10));
const clip = (s: string, n = MAX_ITEM_CHARS) => (s.length > n ? s.slice(0, n) + " …" : s);

function hash(s: string): string {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}

/** Join a conversation's user turns, skipping empty or trivially short ones. */
function userTurnsText(turns: string[]): string {
  return turns.map((t) => t.trim()).filter((t) => t.length > 1).map((t) => `- ${t}`).join("\n");
}

// ---------- ChatGPT (conversations.json from Settings → Data controls → Export) ----------
type GptNode = { message?: { author?: { role?: string }; content?: { parts?: unknown[]; text?: string }; create_time?: number | null } | null };
type GptConv = { id?: string; conversation_id?: string; title?: string; create_time?: number; mapping?: Record<string, GptNode> };

export function parseChatGPT(data: unknown): ImportItem[] {
  if (!Array.isArray(data)) return [];
  const items: ImportItem[] = [];
  for (const c of data as GptConv[]) {
    if (!c || typeof c !== "object" || !c.mapping) continue;
    const nodes = Object.values(c.mapping)
      .map((n) => n?.message)
      .filter((m): m is NonNullable<GptNode["message"]> => !!m && m.author?.role === "user")
      .sort((a, b) => (a.create_time ?? 0) - (b.create_time ?? 0));
    const turns = nodes.map((m) =>
      (m.content?.parts ?? [m.content?.text]).filter((p): p is string => typeof p === "string").join(" ")
    );
    const text = userTurnsText(turns);
    if (text.length < 20) continue;
    const id = c.conversation_id || c.id || hash((c.title ?? "") + (c.create_time ?? ""));
    items.push({
      external_id: `chatgpt:${id}`,
      title: c.title?.trim() || "ChatGPT conversation",
      date: isoDay(new Date((c.create_time ?? Date.now() / 1000) * 1000)),
      text: clip(text),
    });
  }
  return items;
}

// ---------- Claude (conversations.json from Settings → Privacy → Export data) ----------
type ClaudeMsg = { sender?: string; text?: string; content?: { type?: string; text?: string }[] };
type ClaudeConv = { uuid?: string; name?: string; created_at?: string; chat_messages?: ClaudeMsg[] };

export function parseClaude(data: unknown): ImportItem[] {
  if (!Array.isArray(data)) return [];
  const items: ImportItem[] = [];
  for (const c of data as ClaudeConv[]) {
    if (!c || !Array.isArray(c.chat_messages)) continue;
    const turns = c.chat_messages
      .filter((m) => m.sender === "human")
      .map((m) => m.text || (m.content ?? []).filter((x) => x.type === "text").map((x) => x.text ?? "").join(" "));
    const text = userTurnsText(turns);
    if (text.length < 20) continue;
    items.push({
      external_id: `claude:${c.uuid ?? hash((c.name ?? "") + (c.created_at ?? ""))}`,
      title: c.name?.trim() || "Claude conversation",
      date: isoDay(new Date(c.created_at ?? Date.now())),
      text: clip(text),
    });
  }
  return items;
}

// ---------- Google Takeout "My Activity" (JSON format), e.g. Search, YouTube, Gemini Apps ----------
type ActivityItem = { header?: string; title?: string; time?: string; titleUrl?: string };

export function parseGoogleActivity(data: unknown, product = "Google"): ImportItem[] {
  if (!Array.isArray(data)) return [];
  const byDay = new Map<string, string[]>();
  for (const a of data as ActivityItem[]) {
    if (!a?.title || !a.time) continue;
    const day = isoDay(new Date(a.time));
    const line = `${a.header && a.header !== product ? `[${a.header}] ` : ""}${a.title}`;
    if (!byDay.has(day)) byDay.set(day, []);
    const list = byDay.get(day)!;
    if (!list.includes(line)) list.push(line);
  }
  return [...byDay.entries()].map(([day, lines]) => ({
    external_id: `google:${product}:${day}`,
    title: `${product} activity · ${day}`,
    date: day,
    text: clip(lines.map((l) => `- ${l}`).join("\n")),
  }));
}

// ---------- Plain documents (txt, md, extracted PDF text) ----------
export function chunkDocument(name: string, text: string, date = new Date()): ImportItem[] {
  const clean = text.replace(/\r/g, "").replace(/\n{3,}/g, "\n\n").trim();
  if (clean.length < 20) return [];
  const chunks: string[] = [];
  let buf = "";
  for (const para of clean.split(/\n\n/)) {
    if (buf && buf.length + para.length > MAX_ITEM_CHARS) { chunks.push(buf); buf = ""; }
    buf = buf ? `${buf}\n\n${para}` : para.slice(0, MAX_ITEM_CHARS);
  }
  if (buf) chunks.push(buf);
  const base = hash(name + clean.slice(0, 2000) + clean.length);
  return chunks.map((c, i) => ({
    external_id: `file:${base}:${i}`,
    title: chunks.length > 1 ? `${name} (part ${i + 1} of ${chunks.length})` : name,
    date: isoDay(date),
    text: c,
  }));
}

/** Detect which export a parsed JSON file is. */
export function detectJson(data: unknown, filename: string): { source: ImportSource; items: ImportItem[] } | null {
  if (!Array.isArray(data) || data.length === 0) return null;
  const first = data[0] as Record<string, unknown>;
  if (first && "mapping" in first) return { source: "chatgpt", items: parseChatGPT(data) };
  if (first && "chat_messages" in first) return { source: "claude", items: parseClaude(data) };
  if (first && "header" in first && "time" in first) {
    const product = /gemini/i.test(filename) ? "Gemini" : /youtube/i.test(filename) ? "YouTube" : /search/i.test(filename) ? "Google Search" : String(first.header || "Google");
    return { source: "google", items: parseGoogleActivity(data, product) };
  }
  return null;
}
