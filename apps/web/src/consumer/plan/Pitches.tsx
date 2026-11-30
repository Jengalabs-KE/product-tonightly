"use client";
// Suggest and vote (screens 26, 27, 28): the pitch counter, Tilly's marked picks, a search to pitch
// a spot, and the Huddle vote by list or by a simple swipe. One Love per plan.
import { useMemo, useState } from "react";
import Link from "next/link";
import type { ResponseOf } from "@tonightly/contracts";
import { ApiCallError } from "@tonightly/contracts";
import { Badge, Button, Chip, EmptyState, HuddleVote, Illustration, Notice, PitchCounter, RoundVoteButtons, SegmentedControl, Sheet, SwipeCard, Text, TextField, type Vote } from "@tonightly/ui-web";
import { artFor, artVariant, eventHref, joinMeta, kindLabel, money, placeHref, whenLabel } from "../lib/format";
import { errorText, useSession } from "../session/SessionProvider";
import { Card } from "./PlanSections";
import type { Pitch, PlanData } from "./usePlan";
import { isOpen, type Plan } from "./words";

type VoteValue = "love" | "in" | "maybe" | "pass";

function pitchMeta(p: Pitch): string {
  const t = p.target;
  if (!t) return "No longer listed";
  return joinMeta([t.startsAt ? whenLabel(t.startsAt) : kindLabel(t.category, null), money(t.pricePerHeadMinor, t.currency) ? `${money(t.pricePerHeadMinor, t.currency)} a head` : null]);
}

function tally(totals: PlanData["totals"], pitchId: string): string | null {
  const t = totals?.pitches.find((x) => x.pitchId === pitchId);
  if (!t || !t.total) return null;
  const parts = [t.love ? `${t.love} love` : null, t.in ? `${t.in} in` : null, t.maybe ? `${t.maybe} maybe` : null, t.pass ? `${t.pass} pass` : null].filter(Boolean);
  return parts.join(" · ");
}

export function Pitches({ data, onChange, patch }: { data: PlanData; onChange: () => void; patch: (fn: (d: PlanData) => PlanData) => void }) {
  const { api } = useSession();
  const { plan, pitches, votes, totals } = data;
  const [mode, setMode] = useState<"list" | "swipe">("list");
  const [searchOpen, setSearchOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const open = isOpen(plan.status) && plan.myState !== "out";

  const vote = async (pitchId: string, value: VoteValue) => {
    setError(null);
    const was = votes.get(pitchId);
    const oldLove = value === "love" ? [...votes].find(([, v]) => v === "love")?.[0] : undefined;
    patch((d) => {
      const next = new Map(d.votes);
      if (value === "love") for (const [k, v] of next) if (v === "love") next.set(k, "in");
      next.set(pitchId, value);
      return { ...d, votes: next };
    });
    try {
      await api.call("castVote", { params: { planId: plan.id, pitchId }, body: { value, via: mode === "swipe" ? "swipe" : "list" } });
      onChange();
    } catch (e) {
      // Put back only what this vote changed, so a later vote that did land is kept.
      patch((d) => {
        const next = new Map(d.votes);
        if (was) next.set(pitchId, was);
        else next.delete(pitchId);
        if (oldLove && oldLove !== pitchId) next.set(oldLove, "love");
        return { ...d, votes: next };
      });
      setError(errorText(e));
      if (e instanceof ApiCallError && (e.code === "plan_closed" || e.code === "not_found")) onChange();
    }
  };

  const withdraw = async (pitchId: string) => {
    setError(null);
    try {
      await api.call("withdrawPitch", { params: { planId: plan.id, pitchId } });
      onChange();
    } catch (e) {
      setError(errorText(e));
    }
  };

  const unvoted = pitches.filter((p) => !votes.has(p.id));
  const top = unvoted[0];

  return (
    <Card id="pitches" title={open ? "Pitch and vote" : "The pitches"} note={open ? "Vote In, Maybe or Pass on each. One Love for your favourite." : undefined}>
      <div className="c-stack">
        {open ? (
          <div className="c-row-between">
            <PitchCounter used={plan.pitchAllowance.used} total={plan.pitchAllowance.limit} />
            <Button size="sm" icon="plus" onClick={() => setSearchOpen(true)} disabled={plan.pitchAllowance.left <= 0}>Pitch a spot</Button>
          </div>
        ) : null}
        {pitches.length > 1 && open ? (
          <SegmentedControl label="How to vote" value={mode} onChange={(v) => setMode(v as "list" | "swipe")} options={[{ value: "list", label: "List" }, { value: "swipe", label: "Swipe" }]} />
        ) : null}
        {error ? <Notice tone="error">{error}</Notice> : null}

        {!pitches.length ? (
          <EmptyState kind="blank-huddle" onAction={open ? () => setSearchOpen(true) : undefined} />
        ) : mode === "swipe" && open ? (
          top ? (
            <div className="c-swipe-wrap c-stack">
              <SwipeCard
                key={top.id}
                name={top.target?.name ?? "A pitch"}
                meta={pitchMeta(top)}
                art={artFor(top.target?.category ?? "food")}
                artVariant={artVariant(top.placeId ?? top.eventId ?? top.id)}
                badge={top.byTilly ? <Badge tone="glow" icon="sparkle">Tilly&apos;s pick</Badge> : undefined}
                reasons={[
                  ...(top.reason ? [{ icon: "check-circle" as const, text: top.reason }] : []),
                  ...top.flags.map((f) => ({ icon: "warning" as const, text: f, tone: "warning" as const })),
                ]}
                onVote={(v: Vote) => void vote(top.id, v)}
              />
              <RoundVoteButtons placeName={top.target?.name ?? "this pitch"} onVote={(v) => void vote(top.id, v)} />
              <Text variant="caption" color="muted" as="p" className="c-center">{unvoted.length} left to vote on</Text>
            </div>
          ) : (
            <Notice tone="success">You&apos;ve voted on every pitch. Switch to List to change a vote.</Notice>
          )
        ) : (
          <ul className="c-stack" style={{ listStyle: "none", padding: 0, margin: 0 }}>
            {pitches.map((p) => (
              <PitchRow key={p.id} pitch={p} value={votes.get(p.id) ?? null} tally={tally(totals, p.id)} open={open} onVote={(v) => void vote(p.id, v)} onWithdraw={() => void withdraw(p.id)} />
            ))}
          </ul>
        )}
      </div>
      <PitchSearch plan={plan} pitched={new Set(pitches.map((p) => p.placeId ?? ""))} open={searchOpen} onClose={() => setSearchOpen(false)} onPitched={onChange} />
    </Card>
  );
}

function PitchRow({ pitch, value, tally, open, onVote, onWithdraw }: { pitch: Pitch; value: VoteValue | null; tally: string | null; open: boolean; onVote: (v: VoteValue) => void; onWithdraw: () => void }) {
  const name = pitch.target?.name ?? "No longer listed";
  const href = pitch.placeId ? placeHref({ id: pitch.placeId, name }) : pitch.eventId ? eventHref({ id: pitch.eventId, title: name }) : null;
  return (
    <li className="c-pitch">
      <Illustration kind={artFor(pitch.target?.category ?? "food")} variant={artVariant(pitch.placeId ?? pitch.eventId ?? pitch.id)} />
      <div style={{ minWidth: 0 }}>
        <div className="c-wrap-row" style={{ gap: 6 }}>
          {pitch.byTilly ? <Badge tone="glow" icon="sparkle">Tilly&apos;s pick</Badge> : null}
          {pitch.mine ? <Badge tone="dusk">Your pitch</Badge> : null}
          {pitch.target?.label ? <Badge tone={pitch.target.label === "verified" ? "success" : pitch.target.label === "unconfirmed" ? "warning" : "dusk"}>{pitch.target.label === "verified" ? "Verified" : pitch.target.label === "found" ? "Found" : "Unconfirmed"}</Badge> : null}
        </div>
        <Text variant="title-3" as="h3" style={{ marginTop: 4 }}>{href ? <Link href={href} className="c-title-link">{name}</Link> : name}</Text>
        <Text variant="caption" color="muted" as="p">{pitchMeta(pitch)}</Text>
        {pitch.note ? <Text variant="caption" as="p" style={{ marginTop: 2 }}>“{pitch.note}”</Text> : null}
        {pitch.flags.map((f) => <Text key={f} variant="caption" color="warning" as="p">{f}</Text>)}
        {tally ? <p className="c-tally" style={{ margin: "4px 0 0" }}>{tally}</p> : null}
        {pitch.mine && open ? <button type="button" className="c-link-btn" style={{ minHeight: 32, padding: 0 }} onClick={onWithdraw}>Take my pitch back</button> : null}
      </div>
      {open ? (
        <div className="c-pitch-vote c-stack" style={{ gap: 6 }}>
          <HuddleVote placeName={name} value={value === "love" ? "in" : value} onChange={(v) => onVote(v)} />
          <Chip size="sm" icon="heart" selected={value === "love"} aria-label={value === "love" ? `${name} is your favourite. Make it In` : `Love ${name}`} onClick={() => onVote(value === "love" ? "in" : "love")}>{value === "love" ? "Your favourite" : "Love it"}</Chip>
        </div>
      ) : null}
    </li>
  );
}

type PlaceHit = ResponseOf<"searchPlaces">["places"][number];

function PitchSearch({ plan, pitched, open, onClose, onPitched }: { plan: Plan; pitched: Set<string>; open: boolean; onClose: () => void; onPitched: () => void }) {
  const { api } = useSession();
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<PlaceHit[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tone: "success" | "warning" | "error"; text: string } | null>(null);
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
      const replaced = r.replacedPitchId ? " It replaced your oldest pitch, because the list was full." : "";
      setMsg(r.warning ? { tone: "warning", text: `Pitched.${replaced} Heads up (only you see this): ${r.warning}` } : { tone: "success", text: `Pitched ${p.name}. ${r.allowance.left} left.${replaced}` });
      setNote("");
      onPitched();
    } catch (e) {
      setMsg({ tone: "error", text: errorText(e) });
    } finally {
      setBusy(null);
    }
  };
  const list = useMemo(() => hits ?? [], [hits]);
  return (
    <Sheet open={open} title="Pitch a spot" onClose={onClose}>
      <form className="c-searchrow" role="search" onSubmit={(e) => { e.preventDefault(); void search(); }}>
        <TextField label="Search places" hideLabel icon="magnifying-glass" placeholder="Search places by name" value={q} onChange={(e) => setQ(e.target.value)} maxLength={80} autoFocus />
        <Button type="submit" size="sm" style={{ minHeight: 52 }} loading={busy === "search"}>Search</Button>
      </form>
      <div style={{ marginTop: "0.75rem" }}>
        <TextField label="Add a note (optional)" placeholder="Great for groups, live band on Fridays" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} />
      </div>
      {msg ? <div style={{ marginTop: "0.75rem" }}><Notice tone={msg.tone}>{msg.text}</Notice></div> : null}
      <ul className="c-stack" style={{ listStyle: "none", padding: 0, margin: "0.75rem 0 0", gap: "0.5rem", maxHeight: "45vh", overflowY: "auto" }}>
        {hits && !list.length ? <li><Text variant="body" color="muted">Nothing by that name. Try another spelling.</Text></li> : null}
        {list.map((p) => (
          <li key={p.id} className="c-row-between c-soft" style={{ padding: "0.625rem 0.875rem" }}>
            <span style={{ minWidth: 0 }}>
              <Text variant="label" as="span" style={{ display: "block" }}>{p.name}</Text>
              <Text variant="caption" color="muted" as="span">{joinMeta([kindLabel(p.category, p.subcategory), money(p.pricePerHeadMinor, p.currency)])}</Text>
            </span>
            {pitched.has(p.id) ? <Badge tone="success" icon="check">Already pitched</Badge> : <Button size="xs" onClick={() => pitch(p)} loading={busy === p.id} disabled={plan.pitchAllowance.left <= 0}>Pitch</Button>}
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
