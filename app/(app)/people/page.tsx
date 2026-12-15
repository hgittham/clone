import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";

export const metadata = { title: "People" };

export default async function People() {
  const user = await requireUser();
  const sql = await db();
  const people = await sql<{ id: string; name: string; relationship: string | null; n: number; last: string | null }[]>`
    SELECT p.id, p.name, p.relationship, count(m.id)::int AS n, to_char(max(COALESCE(m.occurred_on, m.created_at::date)), 'YYYY-MM-DD') AS last
    FROM people p LEFT JOIN memory_people mp ON mp.person_id = p.id LEFT JOIN memories m ON m.id = mp.memory_id AND m.status = 'active'
    WHERE p.user_id = ${user.id} GROUP BY p.id ORDER BY n DESC, p.name`;
  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="h-display text-4xl">People</h1>
      <p className="mt-1 mb-8 text-muted">The people in your story, gathered from your entries. Only you can see this.</p>
      {people.length === 0 ? (
        <div className="card p-10 text-center text-muted">People you mention in your journal will show up here.</div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {people.map((p) => (
            <Link key={p.id} href={`/people/${p.id}`} className="card flex items-center gap-4 p-4 transition hover:shadow-md">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent-soft font-serif text-lg text-accent">{p.name.slice(0, 1)}</span>
              <div className="min-w-0">
                <p className="truncate font-medium">{p.name}</p>
                <p className="truncate text-sm text-muted">{p.relationship ?? "Relationship not set"} · {p.n} {p.n === 1 ? "memory" : "memories"}</p>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
