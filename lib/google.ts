import "server-only";
import { db } from "./db";
import { decrypt, encrypt } from "./crypto";
import { eventsToDays, type GEvent } from "./calendar-format";
import { normalizeDate } from "./memory-utils";

export const GCAL_PROVIDER = "google_calendar";
export const GCAL_SCOPES = ["https://www.googleapis.com/auth/calendar.readonly", "openid", "email"];
const INITIAL_DAYS = 180;

export function googleConfigured() {
  return !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

export function authUrl(redirectUri: string, state: string) {
  const p = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: GCAL_SCOPES.join(" "),
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${p}`;
}

type TokenResponse = { access_token: string; expires_in: number; refresh_token?: string; scope?: string; id_token?: string; error?: string; error_description?: string };

async function tokenRequest(params: Record<string, string>): Promise<TokenResponse> {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!, ...params }),
  });
  const data = (await res.json()) as TokenResponse;
  if (!res.ok || data.error) throw new Error(`Google token error: ${data.error_description || data.error || res.status}`);
  return data;
}

export async function exchangeCode(code: string, redirectUri: string) {
  const t = await tokenRequest({ code, redirect_uri: redirectUri, grant_type: "authorization_code" });
  let email: string | null = null;
  if (t.id_token) {
    try { email = JSON.parse(Buffer.from(t.id_token.split(".")[1], "base64url").toString()).email ?? null; } catch {}
  }
  return { ...t, email };
}

/** Save a new connection and its import bucket (where synced days land for review). */
export async function saveConnection(userId: string, t: Awaited<ReturnType<typeof exchangeCode>>) {
  const sql = await db();
  const [existing] = await sql<{ import_id: string | null; refresh_token_enc: string | null }[]>`
    SELECT import_id, refresh_token_enc FROM connections WHERE user_id = ${userId} AND provider = ${GCAL_PROVIDER}`;
  let importId = existing?.import_id ?? null;
  if (!importId) {
    const [imp] = await sql<{ id: string }[]>`
      INSERT INTO imports (user_id, source, filename, status) VALUES (${userId}, 'gcal', 'Google Calendar (connected)', 'ready') RETURNING id`;
    importId = imp.id;
  }
  const refresh = t.refresh_token ? encrypt(t.refresh_token) : existing?.refresh_token_enc ?? null;
  await sql`
    INSERT INTO connections (user_id, provider, account_label, scopes, access_token_enc, refresh_token_enc, expires_at, import_id, status, last_error)
    VALUES (${userId}, ${GCAL_PROVIDER}, ${t.email}, ${t.scope ?? GCAL_SCOPES.join(" ")}, ${encrypt(t.access_token)}, ${refresh},
            ${new Date(Date.now() + (t.expires_in - 60) * 1000)}, ${importId}, 'active', NULL)
    ON CONFLICT (user_id, provider) DO UPDATE SET account_label = EXCLUDED.account_label, scopes = EXCLUDED.scopes,
      access_token_enc = EXCLUDED.access_token_enc, refresh_token_enc = EXCLUDED.refresh_token_enc, expires_at = EXCLUDED.expires_at,
      import_id = EXCLUDED.import_id, status = 'active', last_error = NULL`;
}

type Conn = { id: string; user_id: string; access_token_enc: string | null; refresh_token_enc: string | null; expires_at: Date | null; import_id: string | null; last_synced_at: Date | null };

async function accessToken(c: Conn): Promise<string> {
  if (c.access_token_enc && c.expires_at && c.expires_at.getTime() > Date.now()) return decrypt(c.access_token_enc);
  if (!c.refresh_token_enc) throw new Error("Google access expired. Please reconnect Google Calendar.");
  const t = await tokenRequest({ refresh_token: decrypt(c.refresh_token_enc), grant_type: "refresh_token" });
  const sql = await db();
  await sql`UPDATE connections SET access_token_enc = ${encrypt(t.access_token)}, expires_at = ${new Date(Date.now() + (t.expires_in - 60) * 1000)} WHERE id = ${c.id}`;
  return t.access_token;
}

async function fetchEvents(token: string, from: Date, to: Date): Promise<GEvent[]> {
  const out: GEvent[] = [];
  let pageToken: string | undefined;
  for (let page = 0; page < 20; page++) {
    const p = new URLSearchParams({ timeMin: from.toISOString(), timeMax: to.toISOString(), singleEvents: "true", orderBy: "startTime", maxResults: "2500" });
    if (pageToken) p.set("pageToken", pageToken);
    const res = await fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events?${p}`, { headers: { Authorization: `Bearer ${token}` } });
    if (res.status === 401) throw new Error("Google access was revoked. Please reconnect Google Calendar.");
    if (!res.ok) throw new Error(`Google Calendar error ${res.status}`);
    const data = (await res.json()) as { items?: GEvent[]; nextPageToken?: string };
    out.push(...(data.items ?? []));
    if (!data.nextPageToken) break;
    pageToken = data.nextPageToken;
  }
  return out;
}

/** Pull new calendar days into the connection's import. Returns days added or changed. */
export async function syncCalendar(userId: string): Promise<number> {
  const sql = await db();
  const [c] = await sql<Conn[]>`SELECT id, user_id, access_token_enc, refresh_token_enc, expires_at, import_id, last_synced_at
                                FROM connections WHERE user_id = ${userId} AND provider = ${GCAL_PROVIDER} AND status = 'active'`;
  if (!c || !c.import_id) return 0;
  try {
    const token = await accessToken(c);
    const now = new Date();
    const from = c.last_synced_at ? new Date(c.last_synced_at.getTime() - 2 * 864e5) : new Date(now.getTime() - INITIAL_DAYS * 864e5);
    // Only days that have finished, so a day isn't extracted twice while it's still happening.
    const to = new Date(`${now.toISOString().slice(0, 10)}T00:00:00Z`);
    const days = eventsToDays(await fetchEvents(token, from, to));
    let changed = 0;
    for (const d of days) {
      const r = await sql`
        INSERT INTO journal_entries (user_id, title, content, entry_date, source, import_id, external_id)
        VALUES (${userId}, ${d.title}, ${d.text}, ${normalizeDate(d.date)}, 'gcal', ${c.import_id}, ${d.external_id})
        ON CONFLICT (user_id, external_id) WHERE external_id IS NOT NULL
        DO UPDATE SET content = EXCLUDED.content, status = 'pending', updated_at = now()
        WHERE journal_entries.content IS DISTINCT FROM EXCLUDED.content`;
      changed += r.count;
    }
    await sql`UPDATE connections SET last_synced_at = ${now}, last_error = NULL WHERE id = ${c.id}`;
    if (changed) await sql`UPDATE imports SET status = 'processing' WHERE id = ${c.import_id}`;
    return changed;
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Sync failed";
    await sql`UPDATE connections SET last_error = ${msg.slice(0, 300)}, status = ${/reconnect/i.test(msg) ? "needs_reconnect" : "active"} WHERE id = ${c.id}`;
    throw e;
  }
}

export async function disconnectCalendar(userId: string, deleteData: boolean) {
  const sql = await db();
  const [c] = await sql<{ id: string; refresh_token_enc: string | null; access_token_enc: string | null; import_id: string | null }[]>`
    SELECT id, refresh_token_enc, access_token_enc, import_id FROM connections WHERE user_id = ${userId} AND provider = ${GCAL_PROVIDER}`;
  if (!c) return;
  const tok = c.refresh_token_enc ?? c.access_token_enc;
  if (tok) {
    try {
      await fetch("https://oauth2.googleapis.com/revoke", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ token: decrypt(tok) }) });
    } catch {}
  }
  await sql`DELETE FROM connections WHERE id = ${c.id}`;
  if (deleteData && c.import_id) await sql`DELETE FROM imports WHERE id = ${c.import_id} AND user_id = ${userId}`;
  else if (c.import_id) await sql`UPDATE imports SET filename = 'Google Calendar (disconnected)' WHERE id = ${c.import_id}`;
}
