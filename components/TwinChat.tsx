"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { parseCitations } from "@/lib/memory-utils";

type Evidence = { n: number; id: string; kind: string; content: string; provenance: string; date: string | null; entry_id: string | null };
type Msg = { role: "user" | "assistant"; content: string; evidence?: Evidence[] };
type Mode = "talk" | "understand" | "heart";

const SUGGESTIONS: Record<Mode, string[]> = {
  heart: [],
  talk: ["What do you care about most right now?", "Tell me about a moment you were proud of.", "What would you tell your younger self?", "How was your week?"],
  understand: ["What do I value in relationships?", "Who has influenced me most?", "How have my opinions changed over time?", "What patterns do you see in my decisions?"],
};

function renderWithCitations(text: string, evidence: Evidence[] | undefined, onCite: (n: number) => void) {
  const parts = text.split(/(\[M\d+(?:\s*,\s*M?\d+)*\])/g);
  return parts.map((p, i) => {
    if (/^\[M\d+/.test(p)) {
      const nums = [...p.matchAll(/\d+/g)].map((m) => Number(m[0]));
      return (
        <span key={i} className="whitespace-nowrap">
          {nums.map((n) => (
            <button key={n} type="button" onClick={() => onCite(n)} disabled={!evidence?.[n - 1]}
              className="mx-0.5 rounded-md bg-accent-soft px-1.5 py-0.5 align-baseline text-[11px] font-medium text-accent hover:opacity-80">{n}</button>
          ))}
        </span>
      );
    }
    return <span key={i}>{p}</span>;
  });
}

export function TwinChat({ name, conversationId: initialId, initialMode, initialMessages, initialAsk, memoryCount, lockedMode, personId, title, autoSend, basePath = "/twin" }: {
  name: string; conversationId: string | null; initialMode: Mode; initialMessages: Msg[]; initialAsk?: string; memoryCount: number;
  lockedMode?: Mode; personId?: string | null; title?: string; autoSend?: boolean; basePath?: string;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [messages, setMessages] = useState<Msg[]>(initialMessages);
  const [input, setInput] = useState(initialAsk ?? "");
  const [busy, setBusy] = useState(false);
  const [convId, setConvId] = useState<string | null>(initialId);
  const [focus, setFocus] = useState<Evidence | null>(null);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [messages]);
  const autoSent = useRef(false);
  useEffect(() => {
    if (autoSend && initialAsk && !autoSent.current) { autoSent.current = true; send(initialAsk); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function send(text: string) {
    const q = text.trim();
    if (!q || busy) return;
    setError(null); setBusy(true); setInput("");
    setMessages((m) => [...m, { role: "user", content: q }, { role: "assistant", content: "" }]);
    try {
      const res = await fetch("/api/twin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ conversationId: convId, mode: lockedMode ?? mode, message: q, personId }) });
      if (!res.ok || !res.body) throw new Error((await res.json().catch(() => ({}))).error || "The twin couldn't answer right now.");
      const id = res.headers.get("X-Conversation-Id");
      let evidence: Evidence[] = [];
      try {
        const raw = res.headers.get("X-Evidence");
        if (raw) evidence = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(raw.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0))));
      } catch {}
      if (id && id !== convId) { setConvId(id); window.history.replaceState(null, "", `${basePath}?c=${id}`); }
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let acc = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        acc += dec.decode(value, { stream: true });
        setMessages((m) => [...m.slice(0, -1), { role: "assistant", content: acc, evidence }]);
      }
      if (!acc.trim()) throw new Error("The twin returned an empty answer. Please try again.");
      router.refresh();
    } catch (e) {
      setMessages((m) => m.slice(0, -1));
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally { setBusy(false); }
  }

  return (
    <div className="flex h-[calc(100dvh-180px)] min-h-[520px] flex-col lg:h-[calc(100dvh-120px)]">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
        {lockedMode ? <p className="h-display text-2xl">{title}</p> : <div className="inline-flex rounded-full border border-line bg-card p-1 text-sm">
          {(["talk", "understand"] as const).map((m) => (
            <button key={m} onClick={() => setMode(m)} className={`rounded-full px-4 py-1.5 transition ${mode === m ? "bg-ink text-paper" : "text-muted hover:text-ink"}`}>
              {m === "talk" ? "Talk as Me" : "Understand Me"}
            </button>
          ))}
        </div>}
        <p className="text-xs text-muted">{lockedMode === "heart" ? "A private AI mediator. Nothing here is shared with anyone." : mode === "talk" ? `An AI representation of ${name}, not the real person.` : "An analytical assistant grounded in your memories."}</p>
      </div>

      <div className="card flex min-h-0 flex-1 flex-col overflow-hidden">
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-6 sm:px-6">
          {messages.length === 0 && (
            <div className="mx-auto max-w-lg py-8 text-center">
              <p className="h-display text-3xl">{mode === "talk" ? `Talk with AI ${name.split(" ")[0]}` : "Understand yourself"}</p>
              <p className="mt-2 text-sm text-muted">
                {mode === "talk"
                  ? "Responds the way you would, using only what you've documented. It will tell you when it doesn't know."
                  : "Ask about your history, values, relationships and how your views have changed. Facts, inferences and unknowns are kept separate."}
              </p>
              {memoryCount < 5 && <p className="mt-3 text-sm text-warn">You have {memoryCount} memories so far. Answers get much better after a few more entries.</p>}
              <div className="mt-6 flex flex-wrap justify-center gap-2">
                {SUGGESTIONS[mode].map((s) => <button key={s} onClick={() => send(s)} className="chip px-3 py-1.5 text-sm hover:text-ink">{s}</button>)}
              </div>
            </div>
          )}
          {messages.map((m, i) => (
            <div key={i} className={`fade-up flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[88%] ${m.role === "user" ? "rounded-2xl rounded-br-sm bg-ink px-4 py-2.5 text-paper" : ""}`}>
                {m.role === "assistant" ? (
                  <>
                    <div className="whitespace-pre-wrap text-[15.5px] leading-relaxed">
                      {m.content ? renderWithCitations(m.content, m.evidence, (n) => setFocus(m.evidence?.[n - 1] ?? null)) : (
                        <span className="flex gap-1 text-muted"><span className="dot">●</span><span className="dot [animation-delay:.2s]">●</span><span className="dot [animation-delay:.4s]">●</span></span>
                      )}
                    </div>
                    {m.content && /(^|\n)\**Draft:?\**/i.test(m.content) && !busy && (
                      <button type="button" className="btn-outline mt-2 px-3 py-1 text-xs"
                        onClick={() => navigator.clipboard.writeText(m.content.split(/(?:^|\n)\**Draft:?\**/i).slice(1).join("\n").replace(/\[M\d+(?:\s*,\s*M?\d+)*\]/g, "").trim())}>
                        Copy draft message
                      </button>
                    )}
                    {m.content && (
                      <p className="mt-1.5 text-[11px] text-muted">
                        AI-generated · {(() => { const c = parseCitations(m.content).length; return c ? `based on ${c} documented ${c === 1 ? "memory" : "memories"}` : "no documented memories cited"; })()}
                      </p>
                    )}
                  </>
                ) : <p className="whitespace-pre-wrap text-[15px]">{m.content}</p>}
              </div>
            </div>
          ))}
          <div ref={endRef} />
        </div>

        {focus && (
          <div className="border-t border-line bg-paper/70 px-4 py-3 text-sm sm:px-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs text-muted">Memory {focus.n} · {focus.kind} · {focus.provenance}{focus.date ? ` · ${focus.date}` : ""}</p>
                <p className="mt-0.5">{focus.content}</p>
                {focus.entry_id && <Link href={`/journal/${focus.entry_id}`} className="mt-1 inline-block text-xs text-accent">Open source entry →</Link>}
              </div>
              <button onClick={() => setFocus(null)} className="btn-ghost px-2 py-1 text-xs">Close</button>
            </div>
          </div>
        )}

        <form onSubmit={(e) => { e.preventDefault(); send(input); }} className="flex items-end gap-2 border-t border-line p-3">
          <textarea value={input} onChange={(e) => setInput(e.target.value)} rows={1}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(input); } }}
            placeholder={lockedMode === "heart" ? "Tell me more, or ask for a draft message…" : mode === "talk" ? `Say something to AI ${name.split(" ")[0]}…` : "Ask anything about yourself…"}
            className="max-h-40 min-h-11 flex-1 resize-none rounded-xl bg-paper px-3.5 py-2.5 text-[15px] outline-none" />
          <button disabled={busy || !input.trim()} className="btn-primary h-11 px-5">Send</button>
        </form>
      </div>
      {error && <p className="mt-2 text-sm text-warn">{error}</p>}
    </div>
  );
}
