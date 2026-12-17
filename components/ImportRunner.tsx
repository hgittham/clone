"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { ImportProgress } from "@/lib/imports";

/** Drives background processing of an import while the page is open, two batches at a time. */
export function ImportRunner({ id, initial }: { id: string | null; initial: ImportProgress }) {
  const router = useRouter();
  const [p, setP] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const lastReview = useRef(initial.review);

  useEffect(() => {
    if (initial.pending === 0) return;
    let alive = true;
    const worker = async () => {
      let failures = 0;
      while (alive) {
        try {
          const r = await fetch(id ? `/api/imports/${id}/process` : `/api/imports/process`, { method: "POST" });
          if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `Error ${r.status}`);
          const next: ImportProgress = await r.json();
          failures = 0;
          if (!alive) return;
          setP(next);
          if (next.review - lastReview.current >= 10 || next.pending === 0) { lastReview.current = next.review; router.refresh(); }
          if (next.pending === 0) return;
        } catch (e) {
          if (++failures >= 3) { setError(e instanceof Error ? e.message : "Processing stopped."); return; }
          await new Promise((res) => setTimeout(res, 3000));
        }
      }
    };
    worker();
    const t = setTimeout(worker, 1500);
    return () => { alive = false; clearTimeout(t); };
  }, [id, initial.pending, router]);

  const pct = p.total ? Math.round(((p.done + p.failed) / p.total) * 100) : 100;
  if (p.pending === 0 && !error) {
    return p.failed > 0 ? <p className="text-sm text-warn">{p.failed} item{p.failed === 1 ? "" : "s"} couldn&apos;t be processed.</p> : null;
  }
  return (
    <div className="card p-5">
      <div className="flex items-center justify-between text-sm">
        <span>Reading {p.total.toLocaleString()} items and finding memories about you…</span>
        <span className="text-muted">{pct}%</span>
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-accent transition-all" style={{ width: `${pct}%` }} /></div>
      <p className="mt-2 text-xs text-muted">Keep this page open while it works. If you leave, it picks up where it stopped next time you open this import.</p>
      {error && <p className="mt-2 text-sm text-warn">{error} <button className="underline" onClick={() => location.reload()}>Retry</button></p>}
    </div>
  );
}
