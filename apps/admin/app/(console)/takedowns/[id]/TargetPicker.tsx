"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { runAdminAction } from "@/src/server/actions.ts";

export interface Pick {
  table: "places" | "events" | "activities" | "plan_album_photos";
  id: string;
  label: string;
}

/** Choose the listings a request covers: keep or drop the current ones, add from the search. */
export function TargetPicker(props: { requestId: string; links: string[]; current: Pick[]; found: Pick[]; merges?: [string, string][]; hidden?: boolean; closed: boolean }) {
  const router = useRouter();
  const [chosen, setChosen] = useState<Pick[]>(props.current);
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  // Records merged into one are one listing: they go on and off together.
  const same = sameListing(props.merges ?? []);
  // Ticks do nothing until they are saved, and the decision beside them acts on what was saved. Listings
  // are compared, not records: one tick is saved as every record of its listing.
  const within = (a: Pick[], b: Pick[]) => a.every((x) => b.some((y) => y.table === x.table && same(x.id, y.id)));
  const unsaved = !within(chosen, props.current) || !within(props.current, chosen);
  // A box is ticked when any record of its listing is: a saved listing is stored as each of its records.
  const ticked = (p: Pick) => chosen.some((c) => c.table === p.table && same(c.id, p.id));
  const toggle = (p: Pick) => {
    setMsg(null); // the last save's words are about ticks that are no longer these
    const together = props.current.filter((c) => c.table === p.table && c.id !== p.id && same(c.id, p.id));
    const group = [p, ...together];
    const off = ticked(p);
    setChosen((x) => {
      const rest = x.filter((c) => !(c.table === p.table && same(c.id, p.id)));
      return off ? rest : [...rest, ...group];
    });
  };

  function save() {
    start(async () => {
      const r = await runAdminAction("takedown.targets", {
        requestId: props.requestId,
        targets: [...props.links, ...chosen.map((c) => ({ table: c.table, id: c.id }))],
      });
      setMsg(r.ok ? { ok: true, text: savedText(r.result) } : { ok: false, text: r.error.message });
      if (r.ok) router.refresh();
    });
  }

  const all = [...props.current, ...props.found.filter((f) => !props.current.some((c) => c.id === f.id))];
  return (
    <div data-testid="target-picker">
      {all.length === 0 ? <p className="muted small">Search for the listing this request means, then tick it.</p> : null}
      {all.map((p) => (
        <label key={`${p.table}:${p.id}`} className="row" style={{ color: "inherit", fontSize: 14, flexWrap: "nowrap", alignItems: "flex-start" }}>
          <input type="checkbox" checked={ticked(p)} onChange={() => toggle(p)} disabled={props.closed} aria-label={`Covers ${p.label}`} />
          <span>
            {p.label} <span className="badge">{p.table === "places" ? "place" : p.table === "events" ? "event" : p.table === "plan_album_photos" ? "album photo" : "thing to do"}</span>
          </span>
        </label>
      ))}
      {props.hidden && !props.closed ? (
        props.current.length === 0 ? <p className="small">This request hides nothing now. Tick the right listing and save: it is hidden at once.</p> :
        <p className="small muted">Wrong listing? Untick it, tick the right one and save. The wrong one is shown again, the right one is hidden, and the request stays open.</p>
      ) : null}
      {unsaved && !props.closed ? (
        <p className="small" role="status" data-testid="unsaved-ticks">
          Not saved yet. Press “Save the listings this covers” before you act: a decision takes only what is saved.
        </p>
      ) : null}
      {!props.closed ? (
        <button onClick={save} disabled={pending} style={{ marginTop: 8 }} data-testid="save-targets">
          {pending ? "Saving…" : "Save the listings this covers"}
        </button>
      ) : null}
      {msg ? <div className={`msg ${msg.ok ? "ok" : "bad"}`}>{msg.text}</div> : null}
    </div>
  );
}

/** Are these two records one listing, by the merges between them? */
function sameListing(merges: [string, string][]): (a: string, b: string) => boolean {
  const root = new Map<string, string>();
  const find = (x: string): string => {
    let at = x;
    while (root.has(at)) at = root.get(at)!;
    return at;
  };
  for (const [kept, merged] of merges) if (find(kept) !== find(merged)) root.set(find(merged), find(kept));
  return (a, b) => find(a) === find(b);
}

/** What saving did, in words. */
export function savedText(result: unknown): string {
  const r = (result ?? {}) as { shown_again?: number; still_hidden?: number };
  const out = ["Listings saved."];
  if (r.shown_again) out.push(r.shown_again === 1 ? "The one you took off is shown again." : `${r.shown_again} you took off are shown again.`);
  if (r.still_hidden) out.push(`${r.still_hidden} you took off ${r.still_hidden === 1 ? "stays" : "stay"} hidden: hidden before this request, merged into another record, or covered by another open request.`);
  return out.join(" ");
}
