"use client";
// Suggest and vote (screens 26, 27, 28): the pitch counter, Tilly's marked picks, a search to pitch
// a spot, and the Huddle vote by list or by a simple swipe. Three votes: In, Maybe, Pass (founder
// decision #17); totals follow the one rule, with a plain note that small plans are not anonymous (#4).
import { useMemo, useState } from "react";
import Link from "next/link";
import type { ResponseOf } from "@tonightly/contracts";
import { allGoneText, ApiCallError, cardChecked, cardPrice, TABLE_STATUS_TEXT, voteTotalsVisible } from "@tonightly/contracts";
import { Button, GroupedList, Tag, Text } from "@tonightly/ui-web/v2";
import { shownVote, tallyText, VOTE_TOTALS_NOTE, type StoredVote } from "../lib/votes";
import { artFor, artVariant, eventHref, joinMeta, kindLabel, money, placeHref, whenLabel } from "../lib/format";
import { pitchedThingPrice } from "../lib/things";
import { errorText, useSession } from "../session/SessionProvider";
import { ActionButton, Card, Empty, Heading, HuddleVote, Notice, PitchCounter, RoundVoteButtons, SegmentedControl, Sheet, SwipeCard, TextField, Thumb, type Vote } from "./kit";
import type { Pitch, PlanData } from "./usePlan";
import { isDecided, isOpen, type Plan } from "./words";

type VoteValue = StoredVote;
type PlaceHit = ResponseOf<"searchPlaces">["places"][number];
type SearchMsg = { tone: "success" | "warning" | "error"; text: string };
export type PitchesInitial = { mode?: "list" | "swipe"; searchOpen?: boolean; hits?: PlaceHit[]; msg?: SearchMsg };

export function pitchMeta(p: Pitch): string {
  const t = p.target;
  if (!t) return "No longer listed";
  // Only a thing to do sends the top of its price.
  const price = t.priceMaxMinor !== undefined
    ? pitchedThingPrice(t.pricePerHeadMinor, t.priceMaxMinor, t.currency)
    : cardPrice(t.pricePerHeadMinor, money(t.pricePerHeadMinor, t.currency), !!t.startsAt);
  return joinMeta([t.startsAt ? whenLabel(t.startsAt) : kindLabel(t.category, null), price, cardChecked(t.checkedAt, new Date())]);
}

/** A place, event or thing to do that was hidden or taken down. The API refuses votes on it, so none are offered. */
const pitchGone = (p: Pitch): boolean => !p.target;

function tally(totals: PlanData["totals"], pitchId: string): string | null {
  return tallyText(totals?.pitches.find((x) => x.pitchId === pitchId));
}

/** `initial` starts the view in a given state (tests and the screenshot script); pages never pass it. */
export function Pitches({ data, onChange, patch, initial }: { data: PlanData; onChange: () => void; patch: (fn: (d: PlanData) => PlanData) => void; initial?: PitchesInitial }) {
  const { api } = useSession();
  const { plan, pitches, votes, totals } = data;
  const [mode, setMode] = useState<"list" | "swipe">(initial?.mode ?? "list");
  const [searchOpen, setSearchOpen] = useState(initial?.searchOpen ?? false);
  const [error, setError] = useState<string | null>(null);
  const open = isOpen(plan.status) && plan.myState !== "out";
  // One filled button on the page. With pitches in, an organiser's is "Lock it now" (LockPanel);
  // with none, the empty state's own "Pitch a spot" is. Otherwise it is this one.
  // With every option gone there is nothing to vote on or lock: say so, and pitching is the way on.
  const allGone = allGoneText(plan, pitches);
  const pitchIsMain = pitches.length > 0 && (plan.myRole !== "organiser" || allGone !== null);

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

  const showTotals = voteTotalsVisible({ voted: votes.size > 0, decided: isDecided(plan.status), hidden: !!totals?.hidden });
  // "Once you've voted" is true only while the plan is undecided and the votes are not hidden.
  const totalsNote = totals?.hidden || isDecided(plan.status) ? undefined : VOTE_TOTALS_NOTE;
  const unvoted = pitches.filter((p) => !votes.has(p.id) && !pitchGone(p));
  const top = unvoted[0];

  return (
    <Card id="pitches" title={open ? "Pitch and vote" : "The pitches"} note={open && !allGone ? ["Vote In, Maybe or Pass on each.", totalsNote].filter(Boolean).join(" ") : totalsNote}>
      <div className="plw-stack">
        {open ? (
          <div className="plw-between">
            <PitchCounter used={plan.pitchAllowance.used} total={plan.pitchAllowance.limit} />
            <ActionButton size="sm" icon="plus" kind={pitchIsMain ? "filled" : "tinted"} onClick={() => setSearchOpen(true)} disabled={plan.pitchAllowance.left <= 0}>Pitch a spot</ActionButton>
          </div>
        ) : null}
        {pitches.length > 1 && open && !allGone ? (
          <SegmentedControl label="How to vote" value={mode} onChange={(v) => setMode(v as "list" | "swipe")} options={[{ value: "list", label: "List" }, { value: "swipe", label: "Swipe" }]} />
        ) : null}
        {error ? <Notice tone="error">{error}</Notice> : null}
        {allGone ? <Notice>{allGone}</Notice> : null}

        {!pitches.length ? (
          <Empty kind="blank-huddle" onAction={open ? () => setSearchOpen(true) : undefined} />
        ) : mode === "swipe" && open && !allGone ? (
          top ? (
            <div className="plw-swipe">
              <SwipeCard
                key={top.id}
                name={top.target?.name ?? "A pitch"}
                meta={pitchMeta(top)}
                art={artFor(top.target?.category ?? "food")}
                artVariant={artVariant(top.placeId ?? top.eventId ?? top.id)}
                badge={top.byTilly ? <Tag kind="tilly" icon="sparkle">Tilly&apos;s pick</Tag> : undefined}
                reasons={[
                  ...(top.reason ? [{ icon: "check-circle" as const, text: top.reason }] : []),
                  ...top.flags.map((f) => ({ icon: "warning" as const, text: f, tone: "warning" as const })),
                  ...(top.tableStatus ? [{ icon: "clock" as const, text: TABLE_STATUS_TEXT[top.tableStatus] }] : []),
                ]}
                onVote={(v: Vote) => void vote(top.id, v)}
              />
              <RoundVoteButtons placeName={top.target?.name ?? "this pitch"} onVote={(v) => void vote(top.id, v)} />
              <Text variant="footnote" color="muted" as="p">{unvoted.length} left to vote on</Text>
            </div>
          ) : (
            <Notice tone="success">You&apos;ve voted on every pitch. Switch to List to change a vote.</Notice>
          )
        ) : (
          <>
          {totals?.hidden ? <Text variant="footnote" color="muted" as="p">Votes are hidden until the vote closes.</Text> : null}
          <ul className="plw-pitches">
            {pitches.map((p) => (
              <PitchRow key={p.id} pitch={p} value={votes.get(p.id) ?? null} tally={showTotals ? tally(totals, p.id) : null} open={open} onVote={(v) => void vote(p.id, v)} onWithdraw={() => void withdraw(p.id)} />
            ))}
          </ul>
          </>
        )}
      </div>
      <PitchSearch plan={plan} pitched={new Set(pitches.map((p) => p.placeId ?? ""))} open={searchOpen} onClose={() => setSearchOpen(false)} onPitched={onChange} initial={initial} />
    </Card>
  );
}

const TRUST_WORD = { verified: "Verified", found: "Found", unconfirmed: "Unconfirmed" } as const;

function PitchRow({ pitch, value, tally, open, onVote, onWithdraw }: { pitch: Pitch; value: VoteValue | null; tally: string | null; open: boolean; onVote: (v: VoteValue) => void; onWithdraw: () => void }) {
  const name = pitch.target?.name ?? "No longer listed";
  const href = pitch.placeId ? placeHref({ id: pitch.placeId, name }) : pitch.eventId ? eventHref({ id: pitch.eventId, title: name }) : pitch.activityId && pitch.target ? `/activities/${pitch.activityId}` : null;
  const label = pitch.target?.label;
  return (
    <li className="c-pitch">
      <Thumb category={pitch.target?.category ?? "food"} />
      <div className="plw-grow">
        {pitch.byTilly || pitch.mine || label ? (
          <div className="plw-row">
            {pitch.byTilly ? <Tag kind="tilly" icon="sparkle">Tilly&apos;s pick</Tag> : null}
            {pitch.mine ? <Tag kind="new">Your pitch</Tag> : null}
            {label ? <Tag icon={label === "verified" ? "seal-check" : undefined}>{TRUST_WORD[label]}</Tag> : null}
          </div>
        ) : null}
        <Heading level={3} variant="headline">{href ? <Link href={href} className="plw-titlelink">{name}</Link> : name}</Heading>
        <Text variant="footnote" color="muted" as="p">{pitchMeta(pitch)}</Text>
        {pitch.note ? <Text variant="footnote" as="p">“{pitch.note}”</Text> : null}
        {pitch.flags.map((f) => <p key={f} className="t-footnote plw-warn">{f}</p>)}
        {pitch.tableStatus ? <Text variant="footnote" color="muted" as="p">{TABLE_STATUS_TEXT[pitch.tableStatus]}</Text> : null}
        {tally ? <p className="plw-tally t-footnote">{tally}</p> : null}
        {pitch.mine && open ? <Button kind="plain" onClick={onWithdraw}>Take my pitch back</Button> : null}
      </div>
      {open && !pitchGone(pitch) ? (
        <div className="plw-pitch-vote">
          <HuddleVote placeName={name} value={shownVote(value)} onChange={(v) => onVote(v)} />
        </div>
      ) : null}
    </li>
  );
}

function PitchSearch({ plan, pitched, open, onClose, onPitched, initial }: { plan: Plan; pitched: Set<string>; open: boolean; onClose: () => void; onPitched: () => void; initial?: PitchesInitial }) {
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
  const list = useMemo(() => hits ?? [], [hits]);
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
