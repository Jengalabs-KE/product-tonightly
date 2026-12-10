"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { runAdminAction } from "../server/actions.ts";
import type { EditorialActionName } from "./contract.ts";

/**
 * A button (with optional fields) that runs one editorial action through the console's one door.
 * Every named text field is sent as it is; the database's refusal is shown in full, in words.
 */
export function EditorialForm(props: {
  action: EditorialActionName;
  fixed?: Record<string, unknown>;
  children?: ReactNode;
  submit: string;
  variant?: "primary" | "danger" | "plain";
  confirm?: string;
  inline?: boolean;
  disabled?: boolean;
  testId?: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (props.confirm && !window.confirm(props.confirm)) return;
    const input: Record<string, unknown> = { ...(props.fixed ?? {}) };
    for (const el of Array.from(e.currentTarget.elements)) {
      const f = el as HTMLInputElement;
      if (!f.name || f.disabled) continue;
      input[f.name] = f.value;
    }
    start(async () => {
      const r = await runAdminAction(props.action, input);
      if (r.ok) {
        const res = r.result as { below_minimum?: boolean } | null;
        setMsg({ ok: true, text: res?.below_minimum ? "Removed. This month is live below 10 picks: add a replacement soon." : "Done." });
        router.refresh();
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
