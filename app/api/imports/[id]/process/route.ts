import { NextResponse } from "next/server";
import { apiUser } from "@/lib/auth";
import { importProgress, processImportBatch } from "@/lib/imports";

export const maxDuration = 120;

export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await apiUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await ctx.params;
  if (!(await importProgress(user.id, id))) return NextResponse.json({ error: "Not found" }, { status: 404 });
  await processImportBatch(user.id, id);
  return NextResponse.json(await importProgress(user.id, id));
}

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await apiUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await ctx.params;
  const p = await importProgress(user.id, id);
  return p ? NextResponse.json(p) : NextResponse.json({ error: "Not found" }, { status: 404 });
}
