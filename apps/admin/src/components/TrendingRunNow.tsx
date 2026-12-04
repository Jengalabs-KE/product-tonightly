"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { refreshTrending } from "../server/trending.ts";

/** What a finished run says, in plain words. A run that gave way to a newer hour says so. */
export function runSummary(result: unknown): string {
  const r = (result ?? {}) as { items?: number; queued?: number; published?: number; ended?: number; skipped?: string };
  if (r.skipped) return `Nothing to do: ${r.skipped}.`;
  const n = (v: number | undefined) => (typeof v === "number" ? v : 0);
  return `Done. ${n(r.items)} on the list, ${n(r.queued)} new in the queue, ${n(r.ended)} ended.`;
}

/**
 * "Run now" for ops and the founder: runs this hour's Trending job at once. The worker runs it every
 * hour anyway; running it twice in an hour is safe and queues nothing twice.
 */
export function TrendingRunNow() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  function run() {
    start(async () => {
      const r = await refreshTrending();
      setMsg(r.ok ? { ok: true, text: runSummary(r.result) } : { ok: false, text: r.error.message });
      if (r.ok) router.refresh();
    });
  }

  return (
    <div className="row">
      {msg ? (
        <span className={`msg ${msg.ok ? "ok" : "bad"}`} role={msg.ok ? "status" : "alert"}>
          {msg.text}
        </span>
      ) : null}
      <button type="button" disabled={pending} onClick={run} data-testid="trending-run-now">
        {pending ? "Running…" : "Run now"}
      </button>
    </div>
  );
}
