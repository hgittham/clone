export const EMBEDDING_DIMS = 1536;

/**
 * Idempotent schema. Original entries (journal_entries) are never rewritten by AI.
 * AI-derived records (memories) are stored separately with source, provenance,
 * confidence, extraction version and edit history.
 */
export const SCHEMA_SQL = /* sql */ `
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  display_name text NOT NULL,
  pronouns text,
  birth_date date,
  hometown text,
  bio text,
  communication_style text,
  onboarded boolean NOT NULL DEFAULT false,
  training_opt_in boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sessions (
  id text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions(user_id);

CREATE TABLE IF NOT EXISTS journal_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title text,
  content text NOT NULL,
  followups jsonb NOT NULL DEFAULT '[]'::jsonb,
  entry_date date NOT NULL DEFAULT current_date,
  source text NOT NULL DEFAULT 'text',
  status text NOT NULL DEFAULT 'pending',
  error text,
  summary text,
  processed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS journal_user_date_idx ON journal_entries(user_id, entry_date DESC);

CREATE TABLE IF NOT EXISTS people (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name text NOT NULL,
  relationship text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, name)
);

CREATE TABLE IF NOT EXISTS memories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  entry_id uuid REFERENCES journal_entries(id) ON DELETE CASCADE,
  kind text NOT NULL,
  content text NOT NULL,
  provenance text NOT NULL DEFAULT 'extracted',
  confidence real NOT NULL DEFAULT 0.7,
  occurred_on date,
  occurred_text text,
  emotion text,
  topics text[] NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'active',
  user_edited boolean NOT NULL DEFAULT false,
  extraction_version text NOT NULL DEFAULT 'v1',
  embedding vector(${1536}),
  search tsvector GENERATED ALWAYS AS (to_tsvector('english'::regconfig, content)) STORED,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS memories_user_idx ON memories(user_id, status);
CREATE INDEX IF NOT EXISTS memories_entry_idx ON memories(entry_id);
CREATE INDEX IF NOT EXISTS memories_search_idx ON memories USING gin(search);
CREATE INDEX IF NOT EXISTS memories_embedding_idx ON memories USING hnsw (embedding vector_cosine_ops);

CREATE TABLE IF NOT EXISTS memory_people (
  memory_id uuid NOT NULL REFERENCES memories(id) ON DELETE CASCADE,
  person_id uuid NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  PRIMARY KEY (memory_id, person_id)
);

-- How a newer memory relates to an older one. History is never overwritten.
CREATE TABLE IF NOT EXISTS memory_links (
  from_id uuid NOT NULL REFERENCES memories(id) ON DELETE CASCADE,
  to_id uuid NOT NULL REFERENCES memories(id) ON DELETE CASCADE,
  relation text NOT NULL,
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (from_id, to_id)
);

CREATE TABLE IF NOT EXISTS memory_history (
  id bigserial PRIMARY KEY,
  memory_id uuid NOT NULL REFERENCES memories(id) ON DELETE CASCADE,
  previous_content text NOT NULL,
  previous_kind text NOT NULL,
  changed_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mode text NOT NULL,
  title text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  role text NOT NULL,
  content text NOT NULL,
  citations jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS messages_conv_idx ON messages(conversation_id, created_at);

CREATE TABLE IF NOT EXISTS audit_logs (
  id bigserial PRIMARY KEY,
  user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  action text NOT NULL,
  detail jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Iteration 2: imports of outside history (AI chat exports, Google activity, documents)
CREATE TABLE IF NOT EXISTS imports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source text NOT NULL,
  filename text,
  status text NOT NULL DEFAULT 'uploading',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS imports_user_idx ON imports(user_id, created_at DESC);
ALTER TABLE journal_entries ADD COLUMN IF NOT EXISTS import_id uuid REFERENCES imports(id) ON DELETE CASCADE;
ALTER TABLE journal_entries ADD COLUMN IF NOT EXISTS external_id text;
CREATE UNIQUE INDEX IF NOT EXISTS journal_external_idx ON journal_entries(user_id, external_id) WHERE external_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS journal_import_idx ON journal_entries(import_id, status);

-- Iteration 2: Heart to Heart conversations are about one person
ALTER TABLE imports ADD COLUMN IF NOT EXISTS auto_approve boolean NOT NULL DEFAULT false;

-- Iteration 2: opt-in connected sources, synced in the background
CREATE TABLE IF NOT EXISTS connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider text NOT NULL,
  account_label text,
  scopes text,
  access_token_enc text,
  refresh_token_enc text,
  expires_at timestamptz,
  import_id uuid REFERENCES imports(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'active',
  last_synced_at timestamptz,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, provider)
);

ALTER TABLE conversations ADD COLUMN IF NOT EXISTS person_id uuid REFERENCES people(id) ON DELETE SET NULL;
`;
