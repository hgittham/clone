// Pure helpers (no server or DB imports) so they can be unit tested.

export const MEMORY_KINDS = [
  "event",
  "fact",
  "opinion",
  "preference",
  "goal",
  "relationship",
  "trait",
  "value",
] as const;
export type MemoryKind = (typeof MEMORY_KINDS)[number];

export const KIND_LABELS: Record<MemoryKind, string> = {
  event: "Experience",
  fact: "Fact",
  opinion: "Opinion",
  preference: "Preference",
  goal: "Goal",
  relationship: "Relationship",
  trait: "Trait",
  value: "Value",
};

export const PROVENANCE_LABELS: Record<string, string> = {
  explicit: "Stated by you",
  extracted: "Extracted by AI",
  inferred: "AI inference",
  summary: "AI summary",
};

/** Normalize model-produced dates (YYYY, YYYY-MM, YYYY-MM-DD) to a valid ISO date or null. */
export function normalizeDate(input: string | null | undefined): string | null {
  if (!input) return null;
  const s = input.trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) {
    const d = new Date(`${m[1]}-${m[2]}-${m[3]}T00:00:00Z`);
    if (!isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s) return s;
    return null;
  }
  m = s.match(/^(\d{4})-(\d{2})$/);
  if (m && +m[2] >= 1 && +m[2] <= 12) return `${m[1]}-${m[2]}-01`;
  m = s.match(/^(\d{4})$/);
  if (m) return `${m[1]}-01-01`;
  return null;
}

/** Reciprocal-rank fusion of several ranked id lists. */
export function rrfMerge(lists: string[][], k = 60): string[] {
  const score = new Map<string, number>();
  for (const list of lists) {
    list.forEach((id, i) => score.set(id, (score.get(id) ?? 0) + 1 / (k + i + 1)));
  }
  return [...score.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);
}

/** Find [M3]-style citation markers in a model answer, returning unique 1-based indices in order. */
export function parseCitations(text: string): number[] {
  const out: number[] = [];
  for (const m of text.matchAll(/\[M(\d+)(?:\s*,\s*M?(\d+))*\]/g)) {
    for (const n of m[0].matchAll(/\d+/g)) {
      const i = Number(n[0]);
      if (!out.includes(i)) out.push(i);
    }
  }
  return out;
}

export type ContextMemory = {
  id: string;
  kind: string;
  content: string;
  provenance: string;
  confidence: number;
  occurred_on: string | null;
  occurred_text: string | null;
  entry_date: string | null;
  people: string[];
};

/** Render retrieved memories as a numbered evidence block for the twin prompt. */
export function formatEvidence(mems: ContextMemory[]): string {
  if (mems.length === 0) return "(no relevant memories found)";
  return mems
    .map((m, i) => {
      const when = m.occurred_text || m.occurred_on || "date unknown";
      const recorded = m.entry_date ? `recorded ${m.entry_date}` : "";
      const who = m.people.length ? ` | people: ${m.people.join(", ")}` : "";
      return `[M${i + 1}] (${m.kind}; ${m.provenance}; confidence ${m.confidence.toFixed(2)}; happened: ${when}; ${recorded}${who})\n${m.content}`;
    })
    .join("\n\n");
}

/** Combine original entry text with conversational follow-up answers, keeping them distinct. */
export function entryTextForExtraction(content: string, followups: { question: string; answer: string }[]): string {
  const answered = followups.filter((f) => f.answer && f.answer.trim());
  if (answered.length === 0) return content;
  return `${content}\n\n--- Follow-up answers from the user ---\n${answered
    .map((f) => `Q: ${f.question}\nA: ${f.answer.trim()}`)
    .join("\n\n")}`;
}
