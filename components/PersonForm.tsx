"use client";
import { useActionState } from "react";
import { updatePerson } from "@/app/actions";
import { FormMessage, SubmitButton } from "./SubmitButton";

export function PersonForm({ p }: { p: { id: string; name: string; relationship: string | null; notes: string | null } }) {
  const [state, action] = useActionState(updatePerson, undefined);
  return (
    <form action={action} className="card space-y-3 p-5">
      <input type="hidden" name="id" value={p.id} />
      <div><label className="label text-xs">Name</label><input name="name" defaultValue={p.name} className="input" required /></div>
      <div><label className="label text-xs">Relationship to you</label><input name="relationship" defaultValue={p.relationship ?? ""} placeholder="sister, best friend, manager…" className="input" /></div>
      <div><label className="label text-xs">Notes</label><textarea name="notes" defaultValue={p.notes ?? ""} className="input min-h-20" /></div>
      <FormMessage state={state} />
      <SubmitButton pendingText="Saving…">Save</SubmitButton>
    </form>
  );
}
