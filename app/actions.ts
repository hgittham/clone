"use server";

import { after } from "next/server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db, vec } from "@/lib/db";
import { audit, createSession, currentUser, destroySession, hashPassword, requireUser, verifyPassword } from "@/lib/auth";
import { processEntry } from "@/lib/extract";
import { embedText } from "@/lib/ai";
import { MEMORY_KINDS, normalizeDate } from "@/lib/memory-utils";

export type FormState = { error?: string; ok?: string } | undefined;

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const isEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);

// ---------- Accounts ----------

export async function signup(_: FormState, form: FormData): Promise<FormState> {
  const name = str(form, "name");
  const email = str(form, "email").toLowerCase();
  const password = String(form.get("password") ?? "");
  if (!name) return { error: "Please tell us your name." };
  if (!isEmail(email)) return { error: "Please enter a valid email." };
  if (password.length < 10) return { error: "Use at least 10 characters for your password." };
  if (form.get("consent") !== "on") return { error: "Please accept the privacy terms to continue." };
  const sql = await db();
  const [exists] = await sql`SELECT 1 FROM users WHERE email = ${email}`;
  if (exists) return { error: "An account with that email already exists. Try signing in." };
  const [u] = await sql<{ id: string }[]>`
    INSERT INTO users (email, password_hash, display_name) VALUES (${email}, ${await hashPassword(password)}, ${name}) RETURNING id`;
  await audit(u.id, "signup");
  await createSession(u.id);
  redirect("/onboarding");
}

export async function login(_: FormState, form: FormData): Promise<FormState> {
  const email = str(form, "email").toLowerCase();
  const password = String(form.get("password") ?? "");
  const sql = await db();
  const [u] = await sql<{ id: string; password_hash: string; onboarded: boolean }[]>`
    SELECT id, password_hash, onboarded FROM users WHERE email = ${email}`;
  if (!u || !(await verifyPassword(password, u.password_hash))) {
    return { error: "That email and password don't match." };
  }
  await audit(u.id, "login");
  await createSession(u.id);
  redirect(u.onboarded ? "/home" : "/onboarding");
}

export async function logout() {
  await destroySession();
  redirect("/");
}

export async function saveProfile(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const sql = await db();
  const birth = normalizeDate(str(form, "birth_date") || null);
  await sql`UPDATE users SET
      display_name = ${str(form, "display_name") || user.display_name},
      pronouns = ${str(form, "pronouns") || null},
      birth_date = ${birth},
      hometown = ${str(form, "hometown") || null},
      bio = ${str(form, "bio") || null},
      communication_style = ${str(form, "communication_style") || null},
      onboarded = true
    WHERE id = ${user.id}`;
  revalidatePath("/", "layout");
  if (form.get("from") === "onboarding") redirect("/journal/new?welcome=1");
  return { ok: "Saved." };
}

export async function setTrainingOptIn(form: FormData) {
  const user = await requireUser();
  const on = form.get("training_opt_in") === "on";
  const sql = await db();
  await sql`UPDATE users SET training_opt_in = ${on} WHERE id = ${user.id}`;
  await audit(user.id, "consent.training", { opt_in: on });
  revalidatePath("/settings");
}

export async function deleteAccount(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  if (str(form, "confirm") !== "DELETE") return { error: 'Type DELETE to confirm.' };
  const sql = await db();
  await sql`DELETE FROM users WHERE id = ${user.id}`; // cascades to every table
  await destroySession();
  redirect("/?deleted=1");
}

// ---------- Journal ----------

export async function createEntry(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const content = str(form, "content");
  if (content.length < 3) return { error: "Write a little more first." };
  let followups: { question: string; answer: string }[] = [];
  try {
    const parsed = JSON.parse(String(form.get("followups") || "[]"));
    if (Array.isArray(parsed)) {
      followups = parsed
        .filter((f) => f && typeof f.question === "string")
        .map((f) => ({ question: String(f.question).slice(0, 500), answer: String(f.answer ?? "").slice(0, 4000) }))
        .slice(0, 6);
    }
  } catch {}
  const entryDate = normalizeDate(str(form, "entry_date")) ?? new Date().toISOString().slice(0, 10);
  const sql = await db();
  const [e] = await sql<{ id: string }[]>`
    INSERT INTO journal_entries (user_id, title, content, followups, entry_date, source)
    VALUES (${user.id}, ${str(form, "title") || null}, ${content}, ${sql.json(followups as never)}, ${entryDate},
            ${followups.some((f) => f.answer.trim()) ? "conversation" : "text"})
    RETURNING id`;
  after(() => processEntry(e.id, user.id));
  revalidatePath("/home");
  redirect(`/journal/${e.id}`);
}

export async function updateEntry(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const id = str(form, "id");
  const content = str(form, "content");
  if (content.length < 3) return { error: "Entry can't be empty." };
  const sql = await db();
  const res = await sql`UPDATE journal_entries SET content = ${content}, title = ${str(form, "title") || null},
                          entry_date = ${normalizeDate(str(form, "entry_date")) ?? sql`entry_date`}, updated_at = now(), status = 'pending'
                        WHERE id = ${id} AND user_id = ${user.id}`;
  if (res.count === 0) return { error: "Entry not found." };
  after(() => processEntry(id, user.id));
  revalidatePath(`/journal/${id}`);
  redirect(`/journal/${id}`);
}

export async function reprocessEntry(form: FormData) {
  const user = await requireUser();
  const id = str(form, "id");
  const sql = await db();
  await sql`UPDATE journal_entries SET status = 'pending' WHERE id = ${id} AND user_id = ${user.id}`;
  after(() => processEntry(id, user.id));
  revalidatePath(`/journal/${id}`);
}

export async function deleteEntry(form: FormData) {
  const user = await requireUser();
  const id = str(form, "id");
  const sql = await db();
  await sql`DELETE FROM journal_entries WHERE id = ${id} AND user_id = ${user.id}`;
  await audit(user.id, "entry.delete", { id });
  revalidatePath("/journal");
  redirect("/journal");
}

// ---------- Memories ----------

export async function updateMemory(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const id = str(form, "id");
  const content = str(form, "content");
  const kind = str(form, "kind");
  if (!content) return { error: "A memory can't be empty." };
  if (!(MEMORY_KINDS as readonly string[]).includes(kind)) return { error: "Unknown memory type." };
  const sql = await db();
  const [old] = await sql<{ content: string; kind: string }[]>`SELECT content, kind FROM memories WHERE id = ${id} AND user_id = ${user.id}`;
  if (!old) return { error: "Memory not found." };
  if (old.content !== content || old.kind !== kind) {
    const emb = await embedText(content).catch(() => null);
    await sql.begin(async (tx) => {
      await tx`INSERT INTO memory_history (memory_id, previous_content, previous_kind) VALUES (${id}, ${old.content}, ${old.kind})`;
      await tx`UPDATE memories SET content = ${content}, kind = ${kind}, user_edited = true, provenance = 'explicit', confidence = 1,
                 occurred_on = ${normalizeDate(str(form, "occurred_on"))}, updated_at = now(),
                 embedding = COALESCE(${vec(emb)}::vector, embedding)
               WHERE id = ${id} AND user_id = ${user.id}`;
    });
  } else {
    await sql`UPDATE memories SET occurred_on = ${normalizeDate(str(form, "occurred_on"))}, user_edited = true, updated_at = now()
              WHERE id = ${id} AND user_id = ${user.id}`;
  }
  revalidatePath("/memories");
  return { ok: "Saved" };
}

export async function setMemoryStatus(form: FormData) {
  const user = await requireUser();
  const status = str(form, "status") === "hidden" ? "hidden" : "active";
  const sql = await db();
  await sql`UPDATE memories SET status = ${status}, updated_at = now() WHERE id = ${str(form, "id")} AND user_id = ${user.id}`;
  revalidatePath("/memories");
  revalidatePath("/journal/[id]", "page");
}

export async function deleteMemory(form: FormData) {
  const user = await requireUser();
  const sql = await db();
  await sql`DELETE FROM memories WHERE id = ${str(form, "id")} AND user_id = ${user.id}`;
  await audit(user.id, "memory.delete");
  revalidatePath("/memories");
  revalidatePath("/journal/[id]", "page");
}

export async function addMemory(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const content = str(form, "content");
  const kind = str(form, "kind") || "fact";
  if (!content) return { error: "Write the memory first." };
  if (!(MEMORY_KINDS as readonly string[]).includes(kind)) return { error: "Unknown memory type." };
  const sql = await db();
  const emb = await embedText(content).catch(() => null);
  await sql`INSERT INTO memories (user_id, kind, content, provenance, confidence, occurred_on, user_edited, embedding)
            VALUES (${user.id}, ${kind}, ${content}, 'explicit', 1, ${normalizeDate(str(form, "occurred_on"))}, true, ${vec(emb)}::vector)`;
  revalidatePath("/memories");
  return { ok: "Added" };
}

// ---------- People ----------

export async function updatePerson(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const name = str(form, "name");
  if (!name) return { error: "Name is required." };
  const sql = await db();
  try {
    await sql`UPDATE people SET name = ${name}, relationship = ${str(form, "relationship") || null}, notes = ${str(form, "notes") || null}
              WHERE id = ${str(form, "id")} AND user_id = ${user.id}`;
  } catch {
    return { error: "You already have someone with that name." };
  }
  revalidatePath("/people");
  return { ok: "Saved" };
}

export async function deletePerson(form: FormData) {
  const user = await requireUser();
  const sql = await db();
  await sql`DELETE FROM people WHERE id = ${str(form, "id")} AND user_id = ${user.id}`;
  revalidatePath("/people");
  redirect("/people");
}

// ---------- Twin ----------

export async function deleteConversation(form: FormData) {
  const user = await requireUser();
  const sql = await db();
  await sql`DELETE FROM conversations WHERE id = ${str(form, "id")} AND user_id = ${user.id}`;
  revalidatePath("/twin");
  redirect("/twin");
}

export async function getSessionUserName() {
  return (await currentUser())?.display_name ?? null;
}

// ---------- Imports ----------

export async function approveImportMemories(form: FormData) {
  const user = await requireUser();
  const sql = await db();
  const importId = str(form, "import_id");
  await sql`UPDATE memories m SET status = 'active', updated_at = now()
            FROM journal_entries e
            WHERE e.id = m.entry_id AND e.import_id = ${importId} AND m.user_id = ${user.id} AND m.status = 'review'`;
  await audit(user.id, "import.approve_all", { importId });
  revalidatePath(`/imports/${importId}`);
}

export async function reviewMemory(form: FormData) {
  const user = await requireUser();
  const sql = await db();
  const id = str(form, "id");
  if (str(form, "decision") === "approve") {
    await sql`UPDATE memories SET status = 'active', updated_at = now() WHERE id = ${id} AND user_id = ${user.id} AND status = 'review'`;
  } else {
    await sql`DELETE FROM memories WHERE id = ${id} AND user_id = ${user.id} AND status = 'review'`;
  }
  revalidatePath("/imports/[id]", "page");
}

export async function deleteImport(form: FormData) {
  const user = await requireUser();
  const sql = await db();
  const id = str(form, "id");
  await sql`DELETE FROM imports WHERE id = ${id} AND user_id = ${user.id}`; // cascades to its entries and memories
  await audit(user.id, "import.delete", { id });
  revalidatePath("/imports");
  redirect("/imports");
}

// ---------- Connections ----------

export async function syncCalendarNow(): Promise<FormState> {
  const user = await requireUser();
  const { syncCalendar } = await import("@/lib/google");
  try {
    const n = await syncCalendar(user.id);
    revalidatePath("/imports");
    return { ok: n ? `Synced ${n} day${n === 1 ? "" : "s"}. Memories will appear for review shortly.` : "Up to date." };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Sync failed" };
  }
}

export async function disconnectCalendar(form: FormData) {
  const user = await requireUser();
  const { disconnectCalendar: disconnect } = await import("@/lib/google");
  await disconnect(user.id, form.get("delete_data") === "on");
  await audit(user.id, "connection.remove", { provider: "google_calendar", deleted_data: form.get("delete_data") === "on" });
  revalidatePath("/imports");
}

export async function setAutoApprove(form: FormData) {
  const user = await requireUser();
  const sql = await db();
  const on = form.get("auto_approve") === "on";
  await sql`UPDATE imports SET auto_approve = ${on} WHERE id = ${str(form, "import_id")} AND user_id = ${user.id}`;
  await audit(user.id, "connection.auto_approve", { on });
  revalidatePath("/imports");
}
