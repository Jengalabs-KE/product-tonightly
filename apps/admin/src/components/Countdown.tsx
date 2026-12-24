"use client";

import { useEffect, useState } from "react";
import { takedownClock, type TakedownRule } from "../lib/countdown.ts";

/** The visible 24-hour clock on a takedown (flow F-11, step 4). Ticks every 30 seconds. */
export function Countdown(props: { receivedAt: string; dueAt: string; state: string; rule?: TakedownRule }) {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    // The first tick right after mount (the server render cannot know the viewer's clock), then every 30 s.
    const first = setTimeout(() => setNow(new Date()), 0);
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, []);
  const c = takedownClock({ received_at: props.receivedAt, due_at: props.dueAt, state: props.state }, now ?? new Date(props.receivedAt), props.rule);
  if (!now) return <span className="clock">…</span>;
  // The app sends no takedown alert, so the clock says what to do, never that somebody was told.
  const note = c.level === "founder" ? " · tell the founder now" : c.level === "alert" ? " · act now" : "";
  return (
    <span className={`clock ${c.level}`} data-testid="takedown-clock" title={`Due ${new Date(props.dueAt).toLocaleString("en-KE", { timeZone: "Africa/Nairobi" })}`}>
      {c.label}
      {note}
    </span>
  );
}
