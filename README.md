# Clone — Personal Digital Twin (iteration 1)

A private place to document your life, turn it into structured, source-traceable memories, and talk with an AI representation of yourself.

**Live:** https://clone.maixed.com

## What's in this iteration (MVP roadmap steps 1–5)

1. **Accounts & profile**: email/password accounts (bcrypt, httpOnly session cookies stored hashed in Postgres), onboarding profile (bio, communication style) used by the twin.
2. **Conversational journaling**: write or dictate (Web Speech API); "Reflect with me" asks 2–3 AI follow-up questions; original text and answers are stored unchanged.
3. **AI memory extraction**: each entry is processed in the background (`after()`) into atomic memories (experience, fact, opinion, preference, goal, relationship, trait, value) with provenance (explicit / inferred), confidence, dates, people, topics, extraction version, and links to older memories it updates or contradicts. Users can edit (with history), hide, delete, add, or re-run extraction.
4. **Long-term retrieval**: hybrid search (pgvector cosine + Postgres full-text + people-name matching) fused with reciprocal-rank fusion, always scoped to the user.
5. **Digital Twin**: *Talk as Me* (first-person, always labelled AI) and *Understand Me* (analytical, separates documented / inference / unknown). Answers stream, cite memories as `[M#]`, and link back to source entries.

Also: **Heart to Heart** (private conflict mediation about a person you've documented: reflects feelings, labels the other side's perspective as inference, suggests middle ground, drafts a message, with safety handling). **History imports** (ChatGPT and Claude exports, Google Takeout My Activity, PDF/txt/md documents). Files are parsed in the browser; only the user's own messages are uploaded; extracted memories wait in a review queue before the twin can use them. People, Life Timeline, Memory Rewind ("on this day"), JSON export, permanent account deletion, training opt-in (off by default), audit log.

## Stack

- Next.js 16 (App Router, server actions) + React 19 + Tailwind CSS 4, TypeScript
- PostgreSQL + pgvector (Neon), `postgres` driver; schema auto-migrates on first request (`lib/schema.ts`)
- Vercel AI Gateway via the AI SDK: `anthropic/claude-haiku-5.5` (extraction, follow-ups), `anthropic/claude-sonnet-5.5` (twin), `openai/text-embedding-3-small` (embeddings). Override with `CLONE_*_MODEL` env vars.
- Hosted on Vercel. On Vercel the AI Gateway authenticates with OIDC, so no AI key is needed.

> The strategy doc proposes a Python/FastAPI backend. For iteration 1 the backend is a modular monolith inside Next.js (`lib/` = services) to ship faster on one platform; the boundaries (`extract`, `retrieve`, `twin`, `memories`) map 1:1 to future FastAPI services if needed.

## Local development

```bash
cp .env.example .env.local   # set DATABASE_URL (Postgres with pgvector)
# optional: CLONE_AI_MOCK=1 to run without AI credentials (deterministic stand-ins)
npm install
npm run dev
npm test        # unit tests for retrieval/citation helpers
npm run typecheck
```

## Layout

```
app/(auth)        sign in / sign up
app/(app)         home, journal, memories, people, timeline, twin, settings, onboarding
app/api           followups, twin (streaming), export, health, entry status
app/actions.ts    server actions (all user-scoped)
lib/extract.ts    memory extraction pipeline + prompt
lib/retrieve.ts   hybrid retrieval
lib/twin.ts       Talk as Me / Understand Me prompts and grounding rules
lib/schema.ts     database schema
```
