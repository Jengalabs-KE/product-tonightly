"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type ReactNode } from "react";
import type { AdminActionName } from "../contract/admin.ts";
import { savedHours } from "../lib/hours.ts";
import { FIELD_NAME, inWords } from "../lib/words.ts";
import { runAdminAction } from "../server/actions.ts";

interface ConfirmWhen { field: string; is: string; ask: string }

/** The question to ask before this input is sent, or null. */
export const needsYes = (w: ConfirmWhen | undefined, input: Record<string, unknown>): string | null =>
  w && w.field.split(".").reduce<unknown>((at, k) => (at as Record<string, unknown> | undefined)?.[k], input) === w.is ? w.ask : null;

/**
 * A form that runs one contract action. Field names become input keys ("changes.phone" →
 * { changes: { phone } }). Empty fields are left out. `data-type` on a field turns its text into
 * a number, yes/no, JSON or a Nairobi-time date ("datetime").
 */
export function ActionForm(props: {
  action: AdminActionName;
  fixed?: Record<string, unknown>;
  children?: ReactNode;
  submit: string;
  variant?: "primary" | "danger" | "plain";
  confirm?: string;
  /** Asks only when this field has this value. */
  confirmWhen?: ConfirmWhen;
  goTo?: string;
  onDone?: () => void;
  inline?: boolean;
  testId?: string;
}) {
  const router = useRouter();
  const ref = useRef<HTMLFormElement>(null);
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (props.confirm && !window.confirm(props.confirm)) return;
    let input: Record<string, unknown>;
    try {
      input = readForm(e.currentTarget, props.fixed ?? {});
    } catch (err) {
      setMsg({ ok: false, text: (err as Error).message });
      return;
    }
    const ask = needsYes(props.confirmWhen, input);
    if (ask && !window.confirm(ask)) return;
    start(async () => {
      const r = await runAdminAction(props.action, input);
      if (r.ok) {
        setMsg({ ok: true, text: "Done." });
        ref.current?.reset();
        props.onDone?.();
        if (props.goTo) router.push(props.goTo);
        else router.refresh();
      } else {
        setMsg({ ok: false, text: r.error.message });
      }
    });
  }

  return (
    <form ref={ref} onSubmit={onSubmit} className={props.inline ? "inline-form" : undefined} data-testid={props.testId}>
      {props.children}
      <button type="submit" className={props.variant === "plain" ? undefined : (props.variant ?? "primary")} disabled={pending}>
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

export function readForm(form: HTMLFormElement, fixed: Record<string, unknown>): Record<string, unknown> {
  const input: Record<string, unknown> = structuredClone(fixed);
  for (const el of Array.from(form.elements)) {
    const f = el as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
    if (!f.name || f.disabled) continue;
    if (f instanceof HTMLInputElement && f.type === "checkbox") {
      setPath(input, f.name, f.checked);
      continue;
    }
    const raw = f.value.trim();
    if (raw === "") continue;
    setPath(input, f.name, f.dataset.type === "hours" ? savedHours(raw, f.dataset.now ? JSON.parse(f.dataset.now) : null) : convert(raw, f.dataset.type, f.name));
  }
  return input;
}

export function convert(raw: string, type: string | undefined, name: string): unknown {
  const words = inWords(FIELD_NAME, name.slice(name.lastIndexOf(".") + 1));
  const label = words.charAt(0).toUpperCase() + words.slice(1);
  switch (type) {
    case "number": {
      const n = Number(raw.replace(/[, ]/g, ""));
      if (!Number.isFinite(n)) throw new Error(`${label}: give a number.`);
      return n;
    }
    case "bool":
      return raw === "true" || raw === "yes" || raw === "on";
    case "json":
      try {
        return JSON.parse(raw);
      } catch {
        throw new Error(`${label}: this could not be read. Choose again.`);
      }
    case "datetime": {
      // Typed in Nairobi time (UTC+3 all year).
      const local = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(raw) ? `${raw}:00+03:00` : /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(raw) ? `${raw}+03:00` : raw;
      const d = new Date(local);
      if (Number.isNaN(d.getTime())) throw new Error(`${label}: give a date and a time.`);
      return d.toISOString();
    }
    case "usd": {
      // Dollars typed by a person → micro-dollars (how costs are stored).
      const n = Number(raw.replace(/[$, ]/g, ""));
      if (!Number.isFinite(n)) throw new Error("Enter an amount in dollars, such as 15.");
      return Math.round(n * 1_000_000);
    }
    case "minor": {
      // Shillings typed by a person → minor units.
      const n = Number(raw.replace(/[, ]/g, ""));
      if (!Number.isFinite(n)) throw new Error(`${label}: give an amount, such as 1500.`);
      return Math.round(n * 100);
    }
    default:
      return raw;
  }
}

function setPath(target: Record<string, unknown>, path: string, value: unknown) {
  const parts = path.split(".");
  let at: Record<string, unknown> = target;
  for (const p of parts.slice(0, -1)) {
    if (p === "__proto__" || p === "constructor" || p === "prototype") return;
    const next = at[p];
    if (!next || typeof next !== "object") at[p] = {};
    at = at[p] as Record<string, unknown>;
  }
  const last = parts[parts.length - 1]!;
  if (last === "__proto__" || last === "constructor" || last === "prototype") return;
  at[last] = value;
}
