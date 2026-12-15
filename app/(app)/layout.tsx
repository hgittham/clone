import Link from "next/link";
import { Logo } from "@/components/Logo";
import { BottomNav, SideNav } from "@/components/Nav";
import { requireUser } from "@/lib/auth";
import { logout } from "@/app/actions";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <div className="mx-auto flex min-h-dvh max-w-[1400px]">
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col justify-between border-r border-line px-4 py-6 lg:flex">
        <div>
          <div className="mb-8 px-3"><Logo href="/home" /></div>
          <SideNav />
          <Link href="/journal/new" className="btn-primary mt-6 w-full py-2.5">+ New entry</Link>
        </div>
        <div className="space-y-1 px-1">
          <div className="flex items-center gap-2 px-2 py-2 text-xs text-muted">
            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2}><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
            Private · only you can see this
          </div>
          <Link href="/settings" className="flex items-center justify-between rounded-xl px-2 py-2 hover:bg-card">
            <span className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-accent-soft text-sm font-medium text-accent">{user.display_name.slice(0, 1).toUpperCase()}</span>
              <span className="text-sm">{user.display_name}</span>
            </span>
            <span className="text-xs text-muted">Settings</span>
          </Link>
          <form action={logout}><button className="btn-ghost w-full justify-start px-2 text-xs">Sign out</button></form>
        </div>
      </aside>
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-line bg-paper/90 px-5 py-3 backdrop-blur lg:hidden">
          <Logo href="/home" />
          <div className="flex items-center gap-1">
            <Link href="/journal/new" className="btn-primary px-3 py-1.5">+ Entry</Link>
            <Link href="/settings" className="flex h-8 w-8 items-center justify-center rounded-full bg-accent-soft text-sm font-medium text-accent">{user.display_name.slice(0, 1).toUpperCase()}</Link>
          </div>
        </header>
        <main className="px-5 pb-28 pt-6 sm:px-8 lg:px-12 lg:pb-16 lg:pt-10">{children}</main>
      </div>
      <BottomNav />
    </div>
  );
}
