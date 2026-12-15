import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const sql = await db();
    await sql`SELECT 1`;
    return NextResponse.json({ ok: true, database: "ok" });
  } catch (e) {
    return NextResponse.json({ ok: false, database: e instanceof Error ? e.message.split("\n")[0] : "error" }, { status: 503 });
  }
}
