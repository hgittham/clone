import { NextResponse, after } from "next/server";
import { cookies } from "next/headers";
import { apiUser, audit } from "@/lib/auth";
import { exchangeCode, saveConnection, syncCalendar } from "@/lib/google";

export const maxDuration = 300;

export async function GET(req: Request) {
  const url = new URL(req.url);
  const origin = url.origin;
  const user = await apiUser();
  if (!user) return NextResponse.redirect(`${origin}/login`);
  const jar = await cookies();
  const expected = jar.get("gcal_oauth_state")?.value;
  jar.delete("gcal_oauth_state");
  if (url.searchParams.get("error")) return NextResponse.redirect(`${origin}/imports?connect_error=denied`);
  const code = url.searchParams.get("code");
  if (!code || !expected || url.searchParams.get("state") !== expected) {
    return NextResponse.redirect(`${origin}/imports?connect_error=state`);
  }
  try {
    const t = await exchangeCode(code, `${origin}/api/connectors/google-calendar/callback`);
    if (!t.scope?.includes("calendar.readonly")) return NextResponse.redirect(`${origin}/imports?connect_error=scope`);
    await saveConnection(user.id, t);
    await audit(user.id, "connection.add", { provider: "google_calendar" });
  } catch (e) {
    console.error("gcal connect failed", e instanceof Error ? e.message : e);
    return NextResponse.redirect(`${origin}/imports?connect_error=exchange`);
  }
  after(async () => {
    try {
      await syncCalendar(user.id);
      const { processImportBatch } = await import("@/lib/imports");
      const sql = await (await import("@/lib/db")).db();
      const [c] = await sql<{ import_id: string }[]>`SELECT import_id FROM connections WHERE user_id = ${user.id} AND provider = 'google_calendar'`;
      for (let i = 0; i < 25 && c?.import_id; i++) await processImportBatch(user.id, c.import_id, 4);
    } catch {}
  });
  return NextResponse.redirect(`${origin}/imports?connected=google_calendar`);
}
