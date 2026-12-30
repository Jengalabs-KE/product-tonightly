"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { runCollectionForm } from "./actions.ts";
import { pageAfter } from "./after.ts";
import type { CollectionActionName } from "./contract.ts";

/**
 * A button (with optional fields) that runs one collection action through the collections door.
 * A text field named `reason` is sent as the reason; checkboxes named `confirmed` are sent as the
 * list of rules the curator ticked. Whatever the database refuses is shown in full, in words.
 */
export function CollectionForm(props: {
  action: CollectionActionName;
  fixed?: Record<string, unknown>;
  children?: ReactNode;
  submit: string;
  variant?: "primary" | "danger" | "plain";
  confirm?: string;
  goTo?: string;
  /** Where to go instead when the action took a live collection offline: the page that says so. */
  offlineTo?: string;
  inline?: boolean;
  disabled?: boolean;
  testId?: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const missing = unticked(e.currentTarget);
    if (missing) {
      setMsg({ ok: false, text: missing });
      return;
    }
    if (props.confirm && !window.confirm(props.confirm)) return;
    const input: Record<string, unknown> = { ...(props.fixed ?? {}) };
    const confirmed: string[] = [];
    for (const el of Array.from(e.currentTarget.elements)) {
      const f = el as HTMLInputElement;
      if (!f.name || f.disabled) continue;
      if (f.type === "checkbox") {
        if (f.name === "confirmed" && f.checked) confirmed.push(f.value);
        continue;
      }
      const raw = f.value.trim();
      if (raw !== "") input[f.name] = raw;
    }
    if (e.currentTarget.querySelector('input[name="confirmed"]')) input.confirmed = confirmed;
    start(async () => {
      const r = await runCollectionForm(props.action, input);
      if (r.ok) {
        setMsg({ ok: true, text: "Done." });
        const next = pageAfter(r.result, props);
        if (next) router.push(next);
        else router.refresh();
      } else {
        setMsg({ ok: false, text: r.error.message });
      }
    });
  }

  return (
    <form onSubmit={onSubmit} className={props.inline ? "inline-form" : undefined} data-testid={props.testId}>
      {props.children}
      <button type="submit" className={props.variant === "plain" ? undefined : (props.variant ?? "primary")} disabled={pending || props.disabled}>
        {pending ? "Working…" : props.submit}
      </button>
      {msg ? (
        <div className={`msg ${msg.ok ? "ok" : "bad"}`} role={msg.ok ? "status" : "alert"}>
          {msg.text}
        </div>
      ) : null}
    </form>
  );
}

/** Which by-hand rule still wants its tick, in the words beside the box; null when none does. */
export function unticked(form: { elements: Iterable<unknown> | ArrayLike<unknown> }): string | null {
  const left = Array.from(form.elements as ArrayLike<HTMLInputElement>)
    .filter((f) => f.type === "checkbox" && f.name === "confirmed" && !f.checked)
    .map((f) => f.closest("label")?.textContent?.trim() ?? "");
  return left.length ? `Not added yet: confirm each rule you checked by hand. Still to tick: ${left.join("; ")}.` : null;
}
