"use client";
import { useActionState, useState } from "react";
import { addMemory } from "@/app/actions";
import { KIND_LABELS, MEMORY_KINDS } from "@/lib/memory-utils";
import { FormMessage, SubmitButton } from "./SubmitButton";

export function AddMemory() {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState(addMemory, undefined);
  if (!open) return <button className="btn-outline" onClick={() => setOpen(true)}>+ Add a memory</button>;
  return (
    <form action={action} className="card w-full space-y-3 p-4">
      <textarea name="content" className="input min-h-20" placeholder="e.g. I grew up in Toronto and moved to Lisbon in 2024." required />
      <div className="flex flex-wrap gap-3">
        <select name="kind" defaultValue="fact" className="input w-auto">
          {MEMORY_KINDS.map((k) => <option key={k} value={k}>{KIND_LABELS[k]}</option>)}
        </select>
        <input type="date" name="occurred_on" className="input w-auto" />
      </div>
      <FormMessage state={state} />
      <div className="flex gap-2"><SubmitButton pendingText="Adding…">Add memory</SubmitButton><button type="button" className="btn-ghost" onClick={() => setOpen(false)}>Close</button></div>
    </form>
  );
}
