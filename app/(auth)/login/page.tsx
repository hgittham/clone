import { LoginForm } from "@/components/AuthForms";
export const metadata = { title: "Sign in" };
export default function Page() {
  return (
    <>
      <h1 className="h-display mb-1 text-3xl">Welcome back</h1>
      <p className="mb-6 text-muted">Pick up where your story left off.</p>
      <LoginForm />
    </>
  );
}
