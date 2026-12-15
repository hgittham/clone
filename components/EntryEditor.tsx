"use client";
import { useActionState } from "react";
import Link from "next/link";
import { updateEntry } from "@/app/actions";
import { FormMessage, SubmitButton } from "./SubmitButton";

export function EntryEditor({ id, title, content, entryDate }: { id: string; title: string | null; content: string; entryDate: string }) {
  const [state, action] = useActionState(updateEntry, undefined);
  return (
    <form action={action} className="card space-y-4 p-5 sm:p-6">
      <input type="hidden" name="id" value={id} />
      <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
        <input name="title" defaultValue={title ?? ""} placeholder="Title" className="input" />
        <input name="entry_date" type="date" defaultValue={entryDate} className="input" />
      </div>
      <textarea name="content" defaultValue={content} className="input min-h-72 text-[16px] leading-relaxed" required />
      <p className="text-xs text-muted">Saving re-organizes this entry&apos;s memories. Memories you edited yourself are kept.</p>
      <FormMessage state={state} />
      <div className="flex gap-2"><SubmitButton pendingText="Saving…">Save changes</SubmitButton><Link href={`/journal/${id}`} className="btn-ghost">Cancel</Link></div>
    </form>
  );
}
