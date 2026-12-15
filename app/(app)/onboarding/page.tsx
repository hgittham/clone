import { requireUser } from "@/lib/auth";
import { ProfileForm } from "@/components/ProfileForm";

export const metadata = { title: "Welcome" };

export default async function Onboarding() {
  const user = await requireUser();
  return (
    <div className="mx-auto max-w-2xl fade-up">
      <p className="chip mb-4">Step 1 of 2 · Your profile</p>
      <h1 className="h-display text-4xl">Welcome, {user.display_name.split(" ")[0]}.</h1>
      <p className="mt-2 text-muted">
        A few basics help your digital twin understand who you are. Everything is optional except your name, and you can change it any time.
      </p>
      <div className="card mt-8 p-6 sm:p-8"><ProfileForm user={user} onboarding /></div>
    </div>
  );
}
