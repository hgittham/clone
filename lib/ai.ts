import "server-only";
import { embed, embedMany } from "ai";
import { createHash } from "node:crypto";
import { EMBEDDING_DIMS } from "./schema";

/** Models are routed through Vercel AI Gateway (auth via OIDC on Vercel, or AI_GATEWAY_API_KEY). */
export const MODELS = {
  extraction: process.env.CLONE_EXTRACTION_MODEL || "anthropic/claude-haiku-5.5",
  journaling: process.env.CLONE_JOURNAL_MODEL || "anthropic/claude-haiku-5.5",
  twin: process.env.CLONE_TWIN_MODEL || "anthropic/claude-sonnet-5.5",
  embedding: process.env.CLONE_EMBEDDING_MODEL || "openai/text-embedding-3-small",
};

export const EXTRACTION_VERSION = "v1-2026-12";

/** Local development without AI credentials: deterministic stand-ins. Never enabled on Vercel. */
export const AI_MOCK = process.env.CLONE_AI_MOCK === "1" && !process.env.VERCEL;

function mockEmbedding(text: string): number[] {
  // Bag-of-words hashing so similar texts land near each other.
  const v = new Array(EMBEDDING_DIMS).fill(0);
  for (const w of text.toLowerCase().match(/[a-z0-9']+/g) ?? []) {
    const h = createHash("md5").update(w).digest();
    v[h.readUInt16BE(0) % EMBEDDING_DIMS] += 1;
  }
  const n = Math.hypot(...v) || 1;
  return v.map((x) => x / n);
}

export async function embedText(text: string): Promise<number[]> {
  if (AI_MOCK) return mockEmbedding(text);
  const { embedding } = await embed({ model: MODELS.embedding, value: text });
  return embedding;
}

export async function embedTexts(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return [];
  if (AI_MOCK) return texts.map(mockEmbedding);
  const { embeddings } = await embedMany({ model: MODELS.embedding, values: texts });
  return embeddings;
}
