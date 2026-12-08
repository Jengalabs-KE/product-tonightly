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
export function TargetPicker(props: { requestId: string; links: string[]; current: Pick[]; found: Pick[]; closed: boolean }) {
  const router = useRouter();
  const [chosen, setChosen] = useState<Pick[]>(props.current);
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const has = (p: Pick) => chosen.some((c) => c.table === p.table && c.id === p.id);
  const toggle = (p: Pick) => setChosen((x) => (has(p) ? x.filter((c) => !(c.table === p.table && c.id === p.id)) : [...x, p]));

  function save() {
    start(async () => {
      const r = await runAdminAction("takedown.targets", {
        requestId: props.requestId,
        targets: [...props.links, ...chosen.map((c) => ({ table: c.table, id: c.id }))],
      });
      setMsg(r.ok ? { ok: true, text: "Listings saved." } : { ok: false, text: r.error.message });
      if (r.ok) router.refresh();
    });
  }

  const all = [...props.current, ...props.found.filter((f) => !props.current.some((c) => c.id === f.id))];
  return (
    <div data-testid="target-picker">
      {all.length === 0 ? <p className="muted small">Search for the listing this request means, then tick it.</p> : null}
      {all.map((p) => (
        <label key={`${p.table}:${p.id}`} className="row" style={{ color: "inherit", fontSize: 14 }}>
          <input type="checkbox" checked={has(p)} onChange={() => toggle(p)} disabled={props.closed} aria-label={`Covers ${p.label}`} />
          <span>
            {p.label} <span className="badge">{p.table === "places" ? "place" : p.table === "events" ? "event" : p.table === "plan_album_photos" ? "album photo" : "thing to do"}</span>
          </span>
        </label>
      ))}
      {!props.closed ? (
        <button onClick={save} disabled={pending} style={{ marginTop: 8 }} data-testid="save-targets">
          {pending ? "Saving…" : "Save the listings this covers"}
        </button>
      ) : null}
      {msg ? <div className={`msg ${msg.ok ? "ok" : "bad"}`}>{msg.text}</div> : null}
    </div>
  );
}
