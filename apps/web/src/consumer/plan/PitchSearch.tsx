"use client";
// The "Pitch a spot" sheet (screen 27): search places by name and put one on the list.
import { useState } from "react";
import type { ResponseOf } from "@tonightly/contracts";
import { GroupedList, Tag, Text } from "@tonightly/ui-web/v2";
import { joinMeta, kindLabel, money } from "../lib/format";
import { errorText, useSession } from "../session/SessionProvider";
import { ActionButton, Notice, Sheet, TextField } from "./kit";
import type { Plan } from "./words";

export type PlaceHit = ResponseOf<"searchPlaces">["places"][number];
export type SearchMsg = { tone: "success" | "warning" | "error"; text: string };

export function PitchSearch({ plan, pitched, open, onClose, onPitched, initial }: { plan: Plan; pitched: Set<string>; open: boolean; onClose: () => void; onPitched: () => void; initial?: { hits?: PlaceHit[]; msg?: SearchMsg } }) {
  const { api } = useSession();
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<PlaceHit[] | null>(initial?.hits ?? null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<SearchMsg | null>(initial?.msg ?? null);
  const [note, setNote] = useState("");

  const search = async () => {
    if (q.trim().length < 2) return;
    setBusy("search");
    setMsg(null);
    try {
      const r = await api.call("searchPlaces", { query: { q: q.trim(), limit: 12 } });
      setHits(r.places.filter((p) => p.status === "open" || p.status === "unverified"));
    } catch (e) {
      setMsg({ tone: "error", text: errorText(e) });
    } finally {
      setBusy(null);
    }
  };
  const pitch = async (p: PlaceHit) => {
    setBusy(p.id);
    setMsg(null);
    try {
      const r = await api.call("createPitch", { params: { planId: plan.id }, body: { placeId: p.id, source: "search", note: note.trim() || undefined } });
      const replaced = !r.replacedPitchId ? "" : plan.loop ? " It took another spot's place, because the list was full." : " It replaced your oldest pitch, because the list was full.";
      setMsg(r.warning ? { tone: "warning", text: `Pitched.${replaced} Heads up (only you see this): ${r.warning}` } : { tone: "success", text: `Pitched ${p.name}. ${r.allowance.left} left.${replaced}` });
      setNote("");
      onPitched();
    } catch (e) {
      setMsg({ tone: "error", text: errorText(e) });
    } finally {
      setBusy(null);
    }
  };
  const list = hits ?? [];
  return (
    <Sheet open={open} title="Pitch a spot" onClose={onClose} detent="large" grouped>
      <form className="plw-formrow" role="search" onSubmit={(e) => { e.preventDefault(); void search(); }}>
        <TextField label="Search places" hideLabel icon="magnifying-glass" placeholder="Search places by name" value={q} onChange={(e) => setQ(e.target.value)} maxLength={80} />
        <ActionButton type="submit" loading={busy === "search"}>Search</ActionButton>
      </form>
      <TextField label="Add a note (optional)" placeholder="Great for groups, live band on Fridays" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} />
      {msg ? <Notice tone={msg.tone}>{msg.text}</Notice> : null}
      {hits && !list.length ? <Text variant="body" color="muted" as="p">Nothing by that name. Try another spelling.</Text> : null}
      {list.length ? (
        <div className="plw-hits">
          <GroupedList inset={16}>
            {list.map((p) => (
              <div key={p.id} className="li plw-wrap">
                <span className="grow">
                  <span className="t-label plw-block">{p.name}</span>
                  <span className="t-footnote c-muted">{joinMeta([kindLabel(p.category, p.subcategory), money(p.pricePerHeadMinor, p.currency)])}</span>
                </span>
                {pitched.has(p.id) ? <Tag>Already pitched</Tag> : <ActionButton kind="tinted" size="sm" onClick={() => void pitch(p)} loading={busy === p.id} disabled={plan.pitchAllowance.left <= 0}>Pitch</ActionButton>}
              </div>
            ))}
          </GroupedList>
        </div>
      ) : null}
    </Sheet>
  );
}
