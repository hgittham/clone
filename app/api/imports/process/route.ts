import { NextResponse } from "next/server";
import { apiUser } from "@/lib/auth";
import { allImportsProgress, processImportBatch } from "@/lib/imports";

export const maxDuration = 120;

/** Processes pending items across all of the user's imports. */
export async function POST() {
  const user = await apiUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  await processImportBatch(user.id, null);
  return NextResponse.json(await allImportsProgress(user.id));
}
