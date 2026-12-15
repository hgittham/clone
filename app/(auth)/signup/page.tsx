import { SignupForm } from "@/components/AuthForms";
export const metadata = { title: "Create your account" };
export default function Page() {
  return (
    <>
      <h1 className="h-display mb-1 text-3xl">Start your story</h1>
      <p className="mb-6 text-muted">A private space to capture your life and talk with your digital twin.</p>
      <SignupForm />
    </>
  );
}
