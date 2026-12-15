"use client";
import { useActionState } from "react";
import { saveProfile } from "@/app/actions";
import { FormMessage, SubmitButton } from "./SubmitButton";

type P = { display_name: string; pronouns: string | null; birth_date: string | null; hometown: string | null; bio: string | null; communication_style: string | null };

export function ProfileForm({ user, onboarding = false }: { user: P; onboarding?: boolean }) {
  const [state, action] = useActionState(saveProfile, undefined);
  return (
    <form action={action} className="space-y-5">
      {onboarding && <input type="hidden" name="from" value="onboarding" />}
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="display_name">Name</label>
          <input className="input" id="display_name" name="display_name" defaultValue={user.display_name} required />
        </div>
        <div>
          <label className="label" htmlFor="pronouns">Pronouns <span className="font-normal text-muted">(optional)</span></label>
          <input className="input" id="pronouns" name="pronouns" defaultValue={user.pronouns ?? ""} placeholder="she/her, he/him, they/them…" />
        </div>
        <div>
          <label className="label" htmlFor="birth_date">Birthday <span className="font-normal text-muted">(optional)</span></label>
          <input className="input" id="birth_date" name="birth_date" type="date" defaultValue={user.birth_date ?? ""} />
        </div>
        <div>
          <label className="label" htmlFor="hometown">Where you grew up <span className="font-normal text-muted">(optional)</span></label>
          <input className="input" id="hometown" name="hometown" defaultValue={user.hometown ?? ""} />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="bio">Describe yourself in a few sentences</label>
        <textarea className="input min-h-28" id="bio" name="bio" defaultValue={user.bio ?? ""}
          placeholder="What you do, what you care about, what people would say about you…" />
      </div>
      <div>
        <label className="label" htmlFor="communication_style">How do you usually talk or write?</label>
        <textarea className="input min-h-20" id="communication_style" name="communication_style" defaultValue={user.communication_style ?? ""}
          placeholder="e.g. Direct and a bit sarcastic, short sentences, lots of questions, I swear when I'm excited…" />
        <p className="mt-1 text-xs text-muted">Your digital twin uses this, plus your own writing, to sound like you.</p>
      </div>
      <FormMessage state={state} />
      <SubmitButton pendingText="Saving…">{onboarding ? "Continue to your first entry →" : "Save profile"}</SubmitButton>
    </form>
  );
}
