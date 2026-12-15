import Link from "next/link";
export default function NotFound() {
  return (
    <div className="flex min-h-[60dvh] flex-col items-center justify-center text-center">
      <p className="h-display text-4xl">Not found</p>
      <p className="mt-2 text-muted">That page doesn&apos;t exist, or it isn&apos;t yours.</p>
      <Link href="/" className="btn-primary mt-6">Go home</Link>
    </div>
  );
}
