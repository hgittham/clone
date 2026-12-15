import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { db } from "./db";

const COOKIE = "clone_session";
const SESSION_DAYS = 30;

export type User = {
  id: string;
  email: string;
  display_name: string;
  pronouns: string | null;
  birth_date: string | null;
  hometown: string | null;
  bio: string | null;
  communication_style: string | null;
  onboarded: boolean;
  training_opt_in: boolean;
  created_at: Date;
};

const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");

export async function hashPassword(pw: string) {
  return bcrypt.hash(pw, 11);
}
export async function verifyPassword(pw: string, hash: string) {
  return bcrypt.compare(pw, hash);
}

export async function createSession(userId: string) {
  const sql = await db();
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + SESSION_DAYS * 864e5);
  await sql`INSERT INTO sessions (id, user_id, expires_at) VALUES (${hashToken(token)}, ${userId}, ${expires})`;
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires,
  });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) {
    const sql = await db();
    await sql`DELETE FROM sessions WHERE id = ${hashToken(token)}`;
  }
  jar.delete(COOKIE);
}

export async function currentUser(): Promise<User | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const sql = await db();
  const rows = await sql<User[]>`
    SELECT u.id, u.email, u.display_name, u.pronouns, to_char(u.birth_date, 'YYYY-MM-DD') AS birth_date,
           u.hometown, u.bio, u.communication_style, u.onboarded, u.training_opt_in, u.created_at
    FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.id = ${hashToken(token)} AND s.expires_at > now()`;
  return rows[0] ?? null;
}

/** For pages: redirects to /login when signed out. */
export async function requireUser(): Promise<User> {
  const u = await currentUser();
  if (!u) redirect("/login");
  return u;
}

/** For route handlers: returns null instead of redirecting. */
export async function apiUser(): Promise<User | null> {
  return currentUser();
}

export async function audit(userId: string | null, action: string, detail: Record<string, unknown> = {}) {
  const sql = await db();
  await sql`INSERT INTO audit_logs (user_id, action, detail) VALUES (${userId}, ${action}, ${sql.json(detail as never)})`;
}
