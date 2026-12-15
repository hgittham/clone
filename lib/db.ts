import postgres from "postgres";
import { SCHEMA_SQL } from "./schema";

declare global {
  // eslint-disable-next-line no-var
  var __cloneSql: postgres.Sql | undefined;
  // eslint-disable-next-line no-var
  var __cloneReady: Promise<void> | undefined;
}

function connectionString() {
  const url =
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.DATABASE_URL_UNPOOLED ||
    process.env.POSTGRES_PRISMA_URL;
  if (!url) {
    throw new Error(
      "DATABASE_URL is not set. Connect a Postgres database (for example Neon) to this project."
    );
  }
  return url;
}

export function rawSql(): postgres.Sql {
  if (!globalThis.__cloneSql) {
    const url = connectionString();
    const local = /localhost|127\.0\.0\.1/.test(url);
    globalThis.__cloneSql = postgres(url, {
      max: 5,
      idle_timeout: 20,
      prepare: false,
      ssl: local ? false : "require",
      onnotice: () => {},
    });
  }
  return globalThis.__cloneSql;
}

/** Returns a ready-to-use SQL client, running idempotent migrations once per instance. */
export async function db(): Promise<postgres.Sql> {
  const sql = rawSql();
  if (!globalThis.__cloneReady) {
    globalThis.__cloneReady = sql.unsafe(SCHEMA_SQL).then(() => undefined);
    globalThis.__cloneReady.catch(() => {
      globalThis.__cloneReady = undefined;
    });
  }
  await globalThis.__cloneReady;
  return sql;
}

/** pgvector literal for a JS number array. */
export function vec(v: number[] | null | undefined): string | null {
  if (!v || v.length === 0) return null;
  return `[${v.map((x) => (Number.isFinite(x) ? x : 0)).join(",")}]`;
}
