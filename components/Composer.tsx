"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { createEntry } from "@/app/actions";
import { FormMessage, SubmitButton } from "./SubmitButton";

type Followup = { question: string; answer: string };

// Minimal typing for the Web Speech API (not in lib.dom for all browsers).
type SR = { start(): void; stop(): void; continuous: boolean; interimResults: boolean; lang: string; onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null };

function useDictation(onText: (t: string) => void) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const ref = useRef<SR | null>(null);
  useEffect(() => {
    const w = window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR };
    setSupported(!!(w.SpeechRecognition || w.webkitSpeechRecognition));
  }, []);
  const toggle = () => {
    if (listening) { ref.current?.stop(); return; }
    const w = window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR };
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) return;
    const rec = new Ctor();
    rec.continuous = true; rec.interimResults = false; rec.lang = navigator.language || "en-US";
    rec.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) onText(e.results[i][0].transcript.trim());
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    ref.current = rec; rec.start(); setListening(true);
  };
  return { supported, listening, toggle };
}

export function Composer({ placeholder = "What's on your mind? Tell me about something that happened, a thought, a person, a story…", autoFocus = false }: { placeholder?: string; autoFocus?: boolean }) {
  const [state, action] = useActionState(createEntry, undefined);
  const [content, setContent] = useState("");
  const [followups, setFollowups] = useState<Followup[]>([]);
  const [asking, setAsking] = useState(false);
  const [askError, setAskError] = useState<string | null>(null);
  const [showMeta, setShowMeta] = useState(false);
  const today = new Date().toLocaleDateString("en-CA");
  const dict = useDictation((t) => setContent((c) => (c ? `${c.trimEnd()} ${t}` : t)));

  async function reflect() {
    setAsking(true); setAskError(null);
    try {
      const res = await fetch("/api/journal/followups", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ draft: content }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Something went wrong");
      const existing = new Set(followups.map((f) => f.question));
      setFollowups((f) => [...f, ...(data.questions as string[]).filter((q) => !existing.has(q)).map((q) => ({ question: q, answer: "" }))]);
      if (!data.questions?.length) setAskError("Write a little more and I'll ask a few questions.");
    } catch (e) {
      setAskError(e instanceof Error ? e.message : "Couldn't reach the journaling assistant.");
    } finally { setAsking(false); }
  }

  return (
    <form action={action} className="card overflow-hidden">
      <input type="hidden" name="followups" value={JSON.stringify(followups)} />
      <textarea name="content" value={content} onChange={(e) => setContent(e.target.value)} autoFocus={autoFocus}
        placeholder={placeholder} required
        className="block min-h-44 w-full resize-y bg-transparent px-5 pt-5 pb-3 text-[17px] leading-relaxed outline-none placeholder:text-muted/70 sm:px-6" />

      {showMeta && (
        <div className="grid gap-3 border-t border-line px-5 py-4 sm:grid-cols-2 sm:px-6">
          <div><label className="label text-xs" htmlFor="title">Title (optional; AI suggests one)</label><input id="title" name="title" className="input" /></div>
          <div><label className="label text-xs" htmlFor="entry_date">When was this?</label><input id="entry_date" name="entry_date" type="date" defaultValue={today} className="input" /></div>
        </div>
      )}
      {!showMeta && <input type="hidden" name="entry_date" value={today} />}

      {followups.length > 0 && (
        <div className="space-y-4 border-t border-line bg-paper/60 px-5 py-5 sm:px-6">
          <p className="text-xs uppercase tracking-widest text-muted">A few questions, answer any or skip</p>
          {followups.map((f, i) => (
            <div key={f.question} className="fade-up">
              <p className="mb-1.5 font-serif text-[17px]">{f.question}</p>
              <textarea value={f.answer} rows={2} placeholder="Your answer (optional)"
                onChange={(e) => setFollowups((all) => all.map((x, j) => (j === i ? { ...x, answer: e.target.value } : x)))}
                className="input resize-y" />
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3 sm:px-5">
        <div className="flex items-center gap-1">
          {dict.supported && (
            <button type="button" onClick={dict.toggle} className={`btn-ghost ${dict.listening ? "text-warn" : ""}`} title="Dictate">
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={1.8}><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
              {dict.listening ? "Listening… tap to stop" : "Speak"}
            </button>
          )}
          <button type="button" onClick={() => setShowMeta((s) => !s)} className="btn-ghost">{showMeta ? "Hide details" : "Date & title"}</button>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={reflect} disabled={asking || content.trim().length < 15} className="btn-outline">
            {asking ? <span className="flex gap-1"><span className="dot">●</span><span className="dot [animation-delay:.2s]">●</span><span className="dot [animation-delay:.4s]">●</span></span> : followups.length ? "Ask me more" : "Reflect with me"}
          </button>
          <SubmitButton pendingText="Saving…">Save entry</SubmitButton>
        </div>
      </div>
      {(askError || state?.error) && <div className="px-5 pb-4 sm:px-6"><FormMessage state={{ error: askError ?? state?.error }} /></div>}
    </form>
  );
}
