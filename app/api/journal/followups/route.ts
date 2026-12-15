import { NextResponse } from "next/server";
import { apiUser } from "@/lib/auth";
import { followupQuestions } from "@/lib/journal";
import { retrieveMemories } from "@/lib/retrieve";

export async function POST(req: Request) {
  const user = await apiUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { draft } = (await req.json().catch(() => ({}))) as { draft?: string };
  if (!draft || draft.trim().length < 15) {
    return NextResponse.json({ questions: [] });
  }
  try {
    const related = await retrieveMemories(user.id, draft.slice(0, 2000), 5).catch(() => []);
    const questions = await followupQuestions(draft, user.display_name, related.map((m) => m.content));
    return NextResponse.json({ questions });
  } catch (e) {
    console.error("followups failed", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "Couldn't think of follow-up questions right now." }, { status: 502 });
  }
}
