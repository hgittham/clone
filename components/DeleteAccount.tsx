"use client";
import { useActionState } from "react";
import { deleteAccount } from "@/app/actions";
import { FormMessage, SubmitButton } from "./SubmitButton";

export function DeleteAccount() {
  const [state, action] = useActionState(deleteAccount, undefined);
  return (
    <form action={action} className="space-y-3">
      <p className="text-sm text-muted">This permanently deletes your account, every journal entry, memory, person, and conversation. It cannot be undone. Export your data first if you want a copy.</p>
      <input name="confirm" placeholder="Type DELETE to confirm" className="input max-w-xs" autoComplete="off" />
      <FormMessage state={state} />
      <SubmitButton className="btn border border-warn text-warn hover:bg-warn hover:text-white" pendingText="Deleting…">Permanently delete my account</SubmitButton>
    </form>
  );
}
