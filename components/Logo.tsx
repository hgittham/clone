import Link from "next/link";

export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="group inline-flex items-center gap-2">
      <span className="relative inline-block h-6 w-6">
        <span className="absolute inset-0 rounded-full border-2 border-ink" />
        <span className="absolute inset-0 translate-x-1.5 rounded-full border-2 border-accent transition group-hover:translate-x-2" />
      </span>
      <span className="h-display text-xl">Clone</span>
    </Link>
  );
}
