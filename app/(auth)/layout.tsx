import { redirect } from "next/navigation";
import { Logo } from "@/components/Logo";
import { currentUser } from "@/lib/auth";

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  if (await currentUser()) redirect("/home");
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-5 py-12">
      <div className="mb-8"><Logo /></div>
      <div className="card w-full max-w-md p-7 sm:p-9 fade-up">{children}</div>
    </div>
  );
}
