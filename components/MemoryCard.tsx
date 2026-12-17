"use client";
import Link from "next/link";
import { useActionState, useState } from "react";
import { deleteMemory, setMemoryStatus, updateMemory } from "@/app/actions";
import { KIND_LABELS, MEMORY_KINDS, PROVENANCE_LABELS } from "@/lib/memory-utils";
import { FormMessage, SubmitButton } from "./SubmitButton";

export type MemoryView = {
  id: string; kind: string; content: string; provenance: string; confidence: number;
  occurred_on: string | null; occurred_text: string | null; status: string; user_edited: boolean;
  entry_id: string | null; entry_title: string | null; people: { id: string; name: string }[]; topics: string[];
  links?: { relation: string; other: string }[];
};

function fmt(d: string | null) {
  if (!d) return null;
  return new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

export function MemoryCard({ m, showSource = true }: { m: MemoryView; showSource?: boolean }) {
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [state, action] = useActionState(async (prev: Parameters<typeof updateMemory>[0], fd: FormData) => {
    const r = await updateMemory(prev, fd);
    if (r?.ok) setEditing(false);
    return r;
  }, undefined);
  const hidden = m.status === "hidden";
  const inferred = m.provenance === "inferred";

  if (editing) {
    return (
      <form action={action} className="card space-y-3 p-4">
        <input type="hidden" name="id" value={m.id} />
        <textarea name="content" defaultValue={m.content} className="input min-h-20" required />
        <div className="flex flex-wrap gap-3">
          <select name="kind" defaultValue={m.kind} className="input w-auto">
            {MEMORY_KINDS.map((k) => <option key={k} value={k}>{KIND_LABELS[k]}</option>)}
          </select>
          <input type="date" name="occurred_on" defaultValue={m.occurred_on ?? ""} className="input w-auto" />
        </div>
        <p className="text-xs text-muted">Edited memories are marked as stated by you and kept if the entry is reprocessed. The previous version is saved in history.</p>
        <FormMessage state={state} />
        <div className="flex gap-2"><SubmitButton pendingText="Saving…">Save</SubmitButton><button type="button" className="btn-ghost" onClick={() => setEditing(false)}>Cancel</button></div>
      </form>
    );
  }

  return (
    <div className={`card group p-4 transition ${hidden ? "opacity-55" : ""}`}>
      <p className={`text-[15px] leading-relaxed ${inferred ? "italic" : ""}`}>{m.content}</p>
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <span className="chip">{KIND_LABELS[m.kind as keyof typeof KIND_LABELS] ?? m.kind}</span>
        <span className={`chip ${inferred ? "border-dashed text-warn" : ""}`} title={`Confidence ${(m.confidence * 100).toFixed(0)}%`}>
          {m.user_edited ? "Edited by you" : PROVENANCE_LABELS[m.provenance] ?? m.provenance}{inferred && ` · ${(m.confidence * 100).toFixed(0)}%`}
        </span>
        {(m.occurred_text || m.occurred_on) && <span className="chip">{m.occurred_text || fmt(m.occurred_on)}</span>}
        {m.people.map((p) => <Link key={p.id} href={`/people/${p.id}`} className="chip hover:text-ink">{p.name}</Link>)}
        {hidden && <span className="chip">Hidden from twin</span>}
        {m.status === "review" && <Link href="/imports" className="chip border-accent text-accent">Waiting for your review</Link>}
      </div>
      {m.links && m.links.length > 0 && (
        <div className="mt-2 space-y-1">
          {m.links.map((l, i) => (
            <p key={i} className="text-xs text-muted"><span className="text-warn">{l.relation === "contradicts" ? "Changed view:" : l.relation === "updates" ? "Updates:" : `${l.relation}:`}</span> &ldquo;{l.other}&rdquo;</p>
          ))}
        </div>
      )}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2.5">
        {showSource && m.entry_id ? (
          <Link href={`/journal/${m.entry_id}`} className="text-xs text-muted hover:text-ink">Source: {m.entry_title || "journal entry"} →</Link>
        ) : (
          <span className="text-xs text-muted">{m.entry_id ? "" : "Added manually"}</span>
        )}
        <div className="flex items-center gap-0.5 text-xs">
          <button onClick={() => setEditing(true)} className="btn-ghost px-2.5 py-1 text-xs">Edit</button>
          <form action={setMemoryStatus}>
            <input type="hidden" name="id" value={m.id} /><input type="hidden" name="status" value={hidden ? "active" : "hidden"} />
            <button className="btn-ghost px-2.5 py-1 text-xs">{hidden ? "Unhide" : "Hide"}</button>
          </form>
          {confirmDelete ? (
            <form action={deleteMemory} className="flex items-center gap-1">
              <input type="hidden" name="id" value={m.id} />
              <button className="btn px-2.5 py-1 text-xs text-warn">Delete permanently</button>
              <button type="button" className="btn-ghost px-2 py-1 text-xs" onClick={() => setConfirmDelete(false)}>Keep</button>
            </form>
          ) : (
            <button onClick={() => setConfirmDelete(true)} className="btn-ghost px-2.5 py-1 text-xs">Delete</button>
          )}
        </div>
      </div>
    </div>
  );
}
