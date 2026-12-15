"use client";
import { useActionState } from "react";
import Link from "next/link";
import { login, signup } from "@/app/actions";
import { FormMessage, SubmitButton } from "./SubmitButton";

export function SignupForm() {
  const [state, action] = useActionState(signup, undefined);
  return (
    <form action={action} className="space-y-4">
      <div>
        <label className="label" htmlFor="name">Your name</label>
        <input className="input" id="name" name="name" autoComplete="name" required />
      </div>
      <div>
        <label className="label" htmlFor="email">Email</label>
        <input className="input" id="email" name="email" type="email" autoComplete="email" required />
      </div>
      <div>
        <label className="label" htmlFor="password">Password</label>
        <input className="input" id="password" name="password" type="password" autoComplete="new-password" minLength={10} required />
        <p className="mt-1 text-xs text-muted">At least 10 characters.</p>
      </div>
      <label className="flex items-start gap-2.5 text-sm text-muted">
        <input type="checkbox" name="consent" className="mt-1 accent-[var(--accent)]" required />
        <span>I understand my journal is private by default, AI processes my entries to build my memories, and nothing is used to train models unless I opt in.</span>
      </label>
      <FormMessage state={state} />
      <SubmitButton className="btn-primary w-full py-2.5" pendingText="Creating your space…">Create my private space</SubmitButton>
      <p className="text-center text-sm text-muted">Already have an account? <Link className="text-ink underline" href="/login">Sign in</Link></p>
    </form>
  );
}

export function LoginForm() {
  const [state, action] = useActionState(login, undefined);
  return (
    <form action={action} className="space-y-4">
      <div>
        <label className="label" htmlFor="email">Email</label>
        <input className="input" id="email" name="email" type="email" autoComplete="email" required />
      </div>
      <div>
        <label className="label" htmlFor="password">Password</label>
        <input className="input" id="password" name="password" type="password" autoComplete="current-password" required />
      </div>
      <FormMessage state={state} />
      <SubmitButton className="btn-primary w-full py-2.5" pendingText="Signing in…">Sign in</SubmitButton>
      <p className="text-center text-sm text-muted">New here? <Link className="text-ink underline" href="/signup">Create an account</Link></p>
    </form>
  );
}
