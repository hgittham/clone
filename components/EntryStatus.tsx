"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Polls an entry's processing status and refreshes the page once memories are ready. */
export function EntryStatusPoller({ id, status }: { id: string; status: string }) {
  const router = useRouter();
  useEffect(() => {
    if (status !== "pending" && status !== "processing") return;
    let alive = true;
    let tries = 0;
    const tick = async () => {
      if (!alive || tries++ > 60) return;
      try {
        const r = await fetch(`/api/journal/${id}/status`, { cache: "no-store" });
        const { status: s } = await r.json();
        if (s !== "pending" && s !== "processing") { router.refresh(); return; }
      } catch {}
      setTimeout(tick, 2000);
    };
    const t = setTimeout(tick, 1500);
    return () => { alive = false; clearTimeout(t); };
  }, [id, status, router]);
  if (status !== "pending" && status !== "processing") return null;
  return (
    <div className="card flex items-center gap-3 p-4 text-sm text-muted">
      <span className="flex gap-1 text-accent"><span className="dot">●</span><span className="dot [animation-delay:.2s]">●</span><span className="dot [animation-delay:.4s]">●</span></span>
      Reading your entry and organizing it into memories…
    </div>
  );
}
