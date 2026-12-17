"use client";
import { useState } from "react";
import { TwinChat } from "./TwinChat";

const FEELINGS = ["hurt", "angry", "frustrated", "disappointed", "misunderstood", "anxious", "guilty", "sad", "confused"];

export function HeartStart({ name, people, memoryCount, presetPersonId }: {
  name: string; people: { id: string; name: string; relationship: string | null }[]; memoryCount: number; presetPersonId?: string;
}) {
  const [personId, setPersonId] = useState(presetPersonId && people.some((p) => p.id === presetPersonId) ? presetPersonId : people[0]?.id ?? "other");
  const [otherName, setOtherName] = useState("");
  const [what, setWhat] = useState("");
  const [feelings, setFeelings] = useState<string[]>([]);
  const [want, setWant] = useState("");
  const [started, setStarted] = useState<{ message: string; personId: string | null; who: string } | null>(null);

  const person = people.find((p) => p.id === personId);
  const who = person ? person.name : otherName.trim();

  if (started) {
    return (
      <TwinChat name={name} conversationId={null} initialMode="heart" lockedMode="heart" initialMessages={[]} memoryCount={memoryCount}
        initialAsk={started.message} autoSend personId={started.personId} title={`Heart to Heart · ${started.who}`} basePath="/heart" />
    );
  }

  return (
    <form
      className="card space-y-6 p-6 sm:p-8"
      onSubmit={(e) => {
        e.preventDefault();
        const msg = [
          `This is about ${who}${person?.relationship ? ` (my ${person.relationship})` : ""}.`,
          `What happened: ${what.trim()}`,
          feelings.length ? `I feel ${feelings.join(", ")}.` : "",
          want.trim() ? `What I'd like: ${want.trim()}` : "",
        ].filter(Boolean).join("\n\n");
        setStarted({ message: msg, personId: person ? person.id : null, who });
      }}>
      <div>
        <label className="label" htmlFor="who">Who is this about?</label>
        <select id="who" className="input" value={personId} onChange={(e) => setPersonId(e.target.value)}>
          {people.map((p) => <option key={p.id} value={p.id}>{p.name}{p.relationship ? ` · ${p.relationship}` : ""}</option>)}
          <option value="other">Someone else…</option>
        </select>
        {personId === "other" && <input className="input mt-2" placeholder="Their name" value={otherName} onChange={(e) => setOtherName(e.target.value)} required />}
        {person && <p className="mt-1 text-xs text-muted">I&apos;ll use what you&apos;ve documented about {person.name} to help you see their side.</p>}
      </div>
      <div>
        <label className="label" htmlFor="what">What happened?</label>
        <textarea id="what" className="input min-h-32" value={what} onChange={(e) => setWhat(e.target.value)} required minLength={10}
          placeholder="Say it however it comes out. This stays private." />
      </div>
      <div>
        <p className="label">How are you feeling?</p>
        <div className="flex flex-wrap gap-1.5">
          {FEELINGS.map((f) => {
            const on = feelings.includes(f);
            return (
              <button type="button" key={f} onClick={() => setFeelings((all) => (on ? all.filter((x) => x !== f) : [...all, f]))}
                className={`chip px-3 py-1 text-sm ${on ? "border-accent bg-accent-soft text-accent" : "hover:text-ink"}`}>{f}</button>
            );
          })}
        </div>
      </div>
      <div>
        <label className="label" htmlFor="want">What would you like to happen? <span className="font-normal text-muted">(optional)</span></label>
        <input id="want" className="input" value={want} onChange={(e) => setWant(e.target.value)} placeholder="An apology, to be heard, to stop arguing about money, to understand them…" />
      </div>
      <button className="btn-accent px-6 py-2.5" disabled={!what.trim() || !who}>Start Heart to Heart</button>
    </form>
  );
}
