import Link from "next/link";
import { redirect } from "next/navigation";
import { Logo } from "@/components/Logo";
import { currentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

const loop = [
  { t: "Capture", d: "Write what happened today. Clone asks a few gentle follow-up questions so nothing important slips away." },
  { t: "Understand", d: "Your entries become organized memories: people, events, opinions, goals, each traceable to what you wrote." },
  { t: "Remember", d: "Search years of your life in plain language. Old perspectives are kept, never overwritten." },
  { t: "Interact", d: "Talk with an AI version of yourself, or ask it to explain your patterns, values, and how you've changed." },
];

export default async function Landing({ searchParams }: { searchParams: Promise<{ deleted?: string }> }) {
  let user = null;
  try { user = await currentUser(); } catch { /* database not configured yet */ }
  if (user) redirect("/home");
  const { deleted } = await searchParams;

  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5 sm:px-8">
        <Logo />
        <nav className="flex items-center gap-2">
          <Link href="/login" className="btn-ghost">Sign in</Link>
          <Link href="/signup" className="btn-primary">Get started</Link>
        </nav>
      </header>

      {deleted && (
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          <p className="card px-4 py-3 text-sm text-muted">Your account and all of its data were permanently deleted.</p>
        </div>
      )}

      <main>
        <section className="mx-auto max-w-6xl px-5 pb-20 pt-16 sm:px-8 sm:pt-24">
          <p className="chip mb-6 fade-up">Private by default · Evidence-backed AI</p>
          <h1 className="h-display max-w-3xl text-5xl leading-[1.05] sm:text-7xl fade-up">
            Your life, remembered.<br />
            <span className="text-muted">Your self, understood.</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg text-muted fade-up">
            Clone turns your journal into a living memory of who you are, and lets you talk with a digital twin that
            only says what your own words can back up.
          </p>
          <div className="mt-9 flex flex-wrap gap-3 fade-up">
            <Link href="/signup" className="btn-primary px-6 py-3 text-base">Create your private space</Link>
            <a href="#how" className="btn-outline px-6 py-3 text-base">How it works</a>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 sm:px-8">
          <div className="card grid gap-6 p-6 sm:grid-cols-2 sm:p-10">
            <div>
              <p className="text-xs uppercase tracking-widest text-muted">Talk as Me</p>
              <div className="mt-4 space-y-3 text-[15px]">
                <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-ink px-4 py-2.5 text-paper">What do you love about your job?</p>
                <p className="w-fit max-w-[90%] rounded-2xl rounded-bl-sm bg-paper px-4 py-2.5">Honestly, it&apos;s the moment a messy problem finally clicks for the team <span className="text-accent">[M3]</span>. I wrote last spring that mentoring Priya was the best part of my year <span className="text-accent">[M7]</span>.</p>
                <p className="text-xs text-muted">AI representation · based on 2 documented memories</p>
              </div>
            </div>
            <div>
              <p className="text-xs uppercase tracking-widest text-muted">Understand Me</p>
              <div className="mt-4 space-y-3 text-[15px]">
                <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-ink px-4 py-2.5 text-paper">How has my view on moving abroad changed?</p>
                <p className="w-fit max-w-[90%] rounded-2xl rounded-bl-sm bg-paper px-4 py-2.5"><b>Documented:</b> in 2023 you called it &ldquo;a fantasy&rdquo; <span className="text-accent">[M2]</span>; this October you started researching Lisbon <span className="text-accent">[M9]</span>. <b>Inference:</b> the shift followed your promotion <span className="text-accent">[M5]</span>.</p>
              </div>
            </div>
          </div>
        </section>

        <section id="how" className="mx-auto max-w-6xl px-5 py-24 sm:px-8">
          <h2 className="h-display text-3xl sm:text-4xl">Capture is the input. Understanding is the engine.</h2>
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {loop.map((s, i) => (
              <div key={s.t} className="card p-6">
                <p className="text-sm text-muted">0{i + 1}</p>
                <h3 className="h-display mt-2 text-2xl">{s.t}</h3>
                <p className="mt-2 text-[15px] text-muted">{s.d}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 pb-24 sm:px-8">
          <div className="card grid gap-8 p-8 sm:grid-cols-3 sm:p-10">
            {[
              ["Never invented", "Your twin only uses what you've documented, cites it, and says so when it doesn't know."],
              ["Yours to control", "Review, edit, hide, or delete any memory. Export everything. Delete your account permanently."],
              ["Private by default", "Nothing is shared. Your journal is never used to train models unless you opt in."],
            ].map(([t, d]) => (
              <div key={t}>
                <h3 className="h-display text-xl">{t}</h3>
                <p className="mt-2 text-[15px] text-muted">{d}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="mx-auto max-w-6xl px-5 pb-10 text-sm text-muted sm:px-8">
        © {new Date().getFullYear()} Clone · An early preview. AI can make mistakes; every answer links to its sources.
      </footer>
    </div>
  );
}
