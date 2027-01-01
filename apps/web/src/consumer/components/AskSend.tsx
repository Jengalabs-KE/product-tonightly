"use client";
// The form around the Ask field, and nothing more: every page loads this file, so the button and the icons stay out of it.
// The question is held in this tab (lib/askHold.ts) and never put in the address. Sent before the page's scripts have
// run, it waits for them: React keeps a form like this one and hands it over then. Where scripts never run, a line says so.
// React empties the field once the Ask page is there. What was typed since the question was sent is kept.
import { useRef, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { holdQuestion, typed } from "../lib/askHold";

export function AskSend({ label, className, children }: { label: string; className: string; children: ReactNode }) {
  const router = useRouter();
  const sent = useRef("");
  const send = (form: FormData) => {
    typed.field = null;
    router.push(holdQuestion(sent.current = String(form.get("q"))));
  };
  return (
    <form action={send} role="search" aria-label={label} className={className}
      onInput={(e) => { typed.field = e.target as HTMLInputElement; }}
      onReset={(e) => { if ((e.currentTarget.elements.namedItem("q") as HTMLInputElement).value !== sent.current) e.preventDefault(); }}>
      {children}<noscript className="c-ask-off">Tilly needs JavaScript to answer. Turn it on and try again.</noscript>
    </form>
  );
}
