import { ArrowLeft, GraduationCap } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

export function LegalPage({ title, updated, children }: { title: string; updated: string; children: ReactNode }) {
  const contact = process.env.GRADEPACE_CONTACT_EMAIL;
  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-16 sm:px-6">
      <header className="flex items-center justify-between gap-4 py-5">
        <Link href="/" className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-xl bg-accent text-on-accent">
            <GraduationCap className="size-5" />
          </span>
          <span className="font-serif text-2xl font-semibold tracking-tight">GradePace</span>
        </Link>
        <Link href="/" className="flex items-center gap-1.5 text-sm text-ink-soft hover:text-ink">
          <ArrowLeft className="size-4" /> Back to the app
        </Link>
      </header>
      <article className="legal rounded-2xl border border-line bg-card p-6 sm:p-8">
        <h1 className="font-serif text-3xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-1 text-sm text-ink-faint">Last updated {updated}</p>
        <div className="mt-6 space-y-4 text-[15px] leading-relaxed">{children}</div>
        <p className="mt-8 border-t border-line-soft pt-4 text-sm text-ink-soft">
          {contact ? (
            <>Questions? Email <a className="font-medium text-accent hover:underline" href={`mailto:${contact}`}>{contact}</a>.</>
          ) : (
            <>Questions about your data? You can download or delete everything from the account menu at any time.</>
          )}
        </p>
      </article>
      <nav className="mt-4 flex gap-4 text-sm text-ink-faint">
        <Link href="/privacy" className="hover:text-ink">Privacy</Link>
        <Link href="/terms" className="hover:text-ink">Terms</Link>
      </nav>
    </div>
  );
}
