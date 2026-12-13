import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { APP_NAME, LEGAL_UPDATED, SUPPORT_EMAIL, SUPPORT_PHONE, SUPPORT_PHONE_HREF } from "@/lib/legal";

/** Phone (and email once set) for the public pages. */
export function ContactLines() {
  return (
    <ul className="space-y-1">
      <li>
        Phone: <a className="font-medium text-primary underline-offset-4 hover:underline" href={SUPPORT_PHONE_HREF}>{SUPPORT_PHONE}</a>
      </li>
      {SUPPORT_EMAIL && (
        <li>
          Email: <a className="font-medium text-primary underline-offset-4 hover:underline" href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>
        </li>
      )}
    </ul>
  );
}

export function LegalSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="text-lg font-semibold text-foreground">{title}</h2>
      {children}
    </section>
  );
}

/** Shared frame for the public support, privacy, terms and account-deletion pages. */
export function LegalPage({ title, dated = true, children }: { title: string; dated?: boolean; children: ReactNode }) {
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-3">
          <Link to="/" className="flex min-h-11 items-center gap-2 font-semibold">
            <span aria-hidden className="flex h-8 w-8 items-center justify-center rounded-md bg-primary text-xs font-extrabold text-primary-foreground">EU</span>
            {APP_NAME}
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-8">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
        {dated && <p className="mt-1 text-sm text-muted-foreground">Last updated {LEGAL_UPDATED}</p>}
        <div className="mt-6 space-y-6 text-[15px] leading-relaxed text-muted-foreground [&_li]:ml-5 [&_ul]:list-disc [&_ul]:space-y-1">
          {children}
        </div>
        <nav aria-label="Legal" className="mt-10 flex flex-wrap gap-x-4 border-t pt-4 text-sm">
          <Link to="/support" className="inline-flex min-h-11 items-center text-primary underline-offset-4 hover:underline">Support</Link>
          <Link to="/privacy" className="inline-flex min-h-11 items-center text-primary underline-offset-4 hover:underline">Privacy</Link>
          <Link to="/terms" className="inline-flex min-h-11 items-center text-primary underline-offset-4 hover:underline">Terms</Link>
          <Link to="/delete-account" className="inline-flex min-h-11 items-center text-primary underline-offset-4 hover:underline">Delete account</Link>
        </nav>
      </main>
    </div>
  );
}
