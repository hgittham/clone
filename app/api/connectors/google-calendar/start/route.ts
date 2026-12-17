import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { apiUser } from "@/lib/auth";
import { authUrl, googleConfigured } from "@/lib/google";

export async function GET(req: Request) {
  const user = await apiUser();
  const origin = new URL(req.url).origin;
  if (!user) return NextResponse.redirect(`${origin}/login`);
  if (!googleConfigured()) return NextResponse.redirect(`${origin}/imports?connect_error=not_configured`);
  const state = randomBytes(24).toString("base64url");
  const res = NextResponse.redirect(authUrl(`${origin}/api/connectors/google-calendar/callback`, state));
  res.cookies.set("gcal_oauth_state", state, { httpOnly: true, secure: origin.startsWith("https"), sameSite: "lax", path: "/", maxAge: 600 });
  return res;
}
