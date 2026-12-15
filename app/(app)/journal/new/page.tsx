import { requireUser } from "@/lib/auth";
import { Composer } from "@/components/Composer";

export const metadata = { title: "New entry" };

export default async function NewEntry({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const user = await requireUser();
  const { welcome } = await searchParams;
  return (
    <div className="mx-auto max-w-3xl">
      {welcome ? (
        <>
          <p className="chip mb-4">Step 2 of 2 · Your first entry</p>
          <h1 className="h-display text-4xl">Tell me something about you, {user.display_name.split(" ")[0]}.</h1>
          <p className="mt-2 mb-8 text-muted">It could be what happened today, a story from childhood, someone who shaped you, or an opinion you hold strongly. Tap <b>Reflect with me</b> and I&apos;ll ask a few follow-up questions.</p>
        </>
      ) : (
        <>
          <h1 className="h-display text-4xl">New entry</h1>
          <p className="mt-2 mb-8 text-muted">Write freely. Organizing is my job.</p>
        </>
      )}
      <Composer autoFocus />
    </div>
  );
}
