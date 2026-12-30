"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { decideTrending, type TrendingQueueRow } from "../server/trending.ts";
import { TRENDING_STATE, inWords } from "@/src/lib/words.ts";

const WHY: Record<TrendingQueueRow["why"], string> = {
  new_event: "New event",
  entered: "New on the list",
  rising: "Rising",
};

/**
 * Trending now: new and rising items, one row each, with the real counts behind them. Publish is one
 * tap; reject and take-down ask for a reason (it goes in the audit log). Nothing reaches the app
 * until someone publishes it here.
 */
export function TrendingQueue({ entries, status }: { entries: TrendingQueueRow[]; status: TrendingQueueRow["status"] }) {
  if (entries.length === 0) {
    return (
      <p className="muted" data-testid="trending-empty">
        {status === "waiting" ? "Nothing new is trending. The list fills from real activity only." : "Nothing here."}
      </p>
    );
  }
  return (
    <table data-testid="trending-queue">
      <thead>
        <tr>
          <th>#</th>
          <th>Item</th>
          <th>Why</th>
          <th>Counts</th>
          <th />
        </tr>
      </thead>
      <tbody>
        {entries.map((e) => (
          <TrendingRow key={e.id} entry={e} />
        ))}
      </tbody>
    </table>
  );
}

function TrendingRow({ entry }: { entry: TrendingQueueRow }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  function decide(decision: "publish" | "reject" | "withdraw") {
    let reason: string | undefined;
    if (decision !== "publish") {
      const typed = window.prompt(decision === "reject" ? "Why not? (goes in the log)" : "Why take it down? (goes in the log)");
      if (typed === null) return;
      reason = typed.trim();
    }
    start(async () => {
      const r = await decideTrending({ entryId: entry.id, decision, reason });
      setMsg(r.ok ? { ok: true, text: decision === "publish" ? "Published." : "Done." } : { ok: false, text: r.error.message });
      if (r.ok) router.refresh();
    });
  }

  const href = entry.kind === "place" ? `/places/${entry.itemId}` : `/events/${entry.itemId}`;
  return (
    <tr data-testid={`trending-${entry.id}`}>
      <td>{entry.rank}</td>
      <td>
        <a href={href}>{entry.title ?? entry.itemId}</a> <span className="muted small">{entry.kind === "place" ? "Place" : "Event"}</span>
        {!entry.onList ? <span className="badge warn"> off the list</span> : null}
      </td>
      <td>{WHY[entry.why]}</td>
      <td className="small">{entry.reasonText}</td>
      <td>
        {entry.status === "waiting" ? (
          <>
            <button type="button" className="primary" disabled={pending} onClick={() => decide("publish")} data-testid="trending-publish">
              {pending ? "Working…" : "Publish"}
            </button>{" "}
            <button type="button" disabled={pending} onClick={() => decide("reject")}>
              Reject
            </button>
          </>
        ) : entry.status === "published" ? (
          <button type="button" className="danger" disabled={pending} onClick={() => decide("withdraw")}>
            Take down
          </button>
        ) : (
          <span className="muted small">{inWords(TRENDING_STATE, entry.status)}</span>
        )}
        {msg ? (
          <div className={`msg ${msg.ok ? "ok" : "bad"}`} role={msg.ok ? "status" : "alert"}>
            {msg.text}
          </div>
        ) : null}
      </td>
    </tr>
  );
}
