"use client";
// The form around the Ask field, and nothing more: every page loads this file, so the button and the icons stay out of it.
// The question is held in this tab (lib/askHold.ts) and never put in the address. Sent before the page's scripts have
// run, it waits for them: React keeps a form like this one and hands it over then. Where scripts never run, a line says so.
import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import { holdQuestion } from "../lib/askHold";

export function AskSend({ label, className, children }: { label: string; className: string; children: ReactNode }) {
  const router = useRouter();
  return <form action={(sent: FormData) => router.push(holdQuestion(String(sent.get("q"))))} role="search" aria-label={label} className={className}>{children}<noscript className="c-ask-off">Tilly needs JavaScript to answer. Turn it on and try again.</noscript></form>;
}
