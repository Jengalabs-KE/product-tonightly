"use client";
// Suggest and vote (screens 26, 27, 28): the pitch counter, Tilly's marked picks, a search to pitch
// a spot, and the Huddle vote by list or by a simple swipe. Three votes: In, Maybe, Pass (founder
// decision #17); totals follow the one rule, with a plain note that small plans are not anonymous (#4).
// "Simply decide" (plan mode "simple") has no vote: each person picks the one place that works for
// them, in the words the guest page uses. The server refuses anything else there.
import { useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { ageLabel, ApiCallError, cardChecked, cardPrice, voteTotalsVisible } from "@tonightly/contracts";
import { Button, LoadingState, Tag, Text } from "@tonightly/ui-web/v2";
import { shownVote, tallyText, VOTE_TOTALS_NOTE, type StoredVote } from "../lib/votes";
import { eventHref, joinMeta, kindLabel, money, placeHref, whenLabel } from "../lib/format";
import { pitchedThingPrice } from "../lib/things";
import { errorText, useSession } from "../session/SessionProvider";
import { ActionButton, Card, Chip, Empty, Heading, HuddleVote, Notice, PitchCounter, SegmentedControl, Thumb } from "./kit";
import { allGoneText, TABLE_STATUS_TEXT } from "./lightContract";
import { later } from "./later";
import type { PlaceHit, SearchMsg } from "./PitchSearch";
import type { Pitch, PlanData } from "./usePlan";
import { isDecided, isOpen } from "./words";

const PitchSearch = later(() => import("./PitchSearch").then((m) => m.PitchSearch));
const SwipeView = later(() => import("./SwipeView").then((m) => m.SwipeView), <LoadingState label="Loading the cards" />);
export const preloadPitchParts = () => Promise.all([PitchSearch.preload(), SwipeView.preload()]);

type VoteValue = StoredVote;
/** "opening hours not confirmed" as a line of its own. */
const asLine = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export type PitchesInitial = { mode?: "list" | "swipe"; searchOpen?: boolean; hits?: PlaceHit[]; msg?: SearchMsg };

export function pitchMeta(p: Pitch): string {
  const t = p.target;
  if (!t) return "No longer listed";
  // Only a thing to do sends the top of its price.
  const price = t.priceMaxMinor !== undefined
    ? pitchedThingPrice(t.pricePerHeadMinor, t.priceMaxMinor, t.currency)
    : cardPrice(t.pricePerHeadMinor, money(t.pricePerHeadMinor, t.currency), !!t.startsAt);
  return joinMeta([t.startsAt ? whenLabel(t.startsAt) : kindLabel(t.category, null), price, ageLabel(t.ageLimit), cardChecked(t.checkedAt, new Date())]);
}

/** A place, event or thing to do that was hidden or taken down. The API refuses votes on it, so none are offered. */
const pitchGone = (p: Pitch): boolean => !p.target;

function tally(totals: PlanData["totals"], pitchId: string): string | null {
  return tallyText(totals?.pitches.find((x) => x.pitchId === pitchId));
}

/** `initial` starts the view in a given state (tests and the screenshot script); pages never pass it. */
/** `main`: "Pitch a spot" is the one filled button of the page (mainButton.ts). */
export function Pitches({ data, main, onChange, patch, initial }: { data: PlanData; main?: boolean; onChange: () => void; patch: (fn: (d: PlanData) => PlanData) => void; initial?: PitchesInitial }) {
  const { api } = useSession();
  const { plan, pitches, votes, totals } = data;
  const [mode, setMode] = useState<"list" | "swipe">(initial?.mode ?? "list");
  const [searchOpen, setSearchOpen] = useState(initial?.searchOpen ?? false);
  const [error, setError] = useState<string | null>(null);
  // "Swipe" tapped, or chosen with Enter or Space: the keyboard goes to the card when it is there (SwipeView.tsx).
  // Not with the arrow keys, which stay on the two tabs: on the card the same keys vote.
  const toCardRef = useRef<Element | null>(null);
  const open = isOpen(plan.status) && plan.myState !== "out";
  // With every option gone there is nothing to vote on or lock: say so, and pitching is the way on.
  const allGone = allGoneText(plan, pitches);
  const simple = plan.loop?.mode === "simple";
  // A one-place plan takes no pick (the server refuses it), so none is offered in Simply decide.
  const onePlace = plan.loop?.shape === "rsvp" || plan.loop?.shape === "pick_time";
  const picking = simple && open && !onePlace;

  // Picks and take-backs are sent one after another, so the server ends on the last tap.
  const sending = useRef(Promise.resolve());
  const taps = useRef(0);
  const pick = (pitchId: string, on: boolean) => {
    setError(null);
    const was = new Map(votes);
    const tap = ++taps.current;
    patch((d) => ({ ...d, votes: new Map(on ? [[pitchId, "in" as const]] : []) }));
    sending.current = sending.current.then(async () => {
      try {
        if (on) await api.call("castVote", { params: { planId: plan.id, pitchId }, body: { value: "in", via: "list" } });
        else await api.call("clearVote", { params: { planId: plan.id, pitchId } });
        if (tap === taps.current) {
          // An earlier tap may have failed since this one was made: its error is out of date now.
          setError(null);
          onChange();
        }
      } catch (e) {
        if (tap === taps.current) patch((d) => ({ ...d, votes: was }));
        setError(errorText(e));
        onChange();
      }
    });
  };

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

  // "You're in" is about the person's answer, not the pick: someone in line, or on Maybe, can pick too.
  const amIn = plan.myState === "in";
  // Someone who may add none (a friend in Simply decide) sees no counter and no button to add.
  const { limit, left } = plan.pitchAllowance;
  const how = !simple
    ? "Vote In, Maybe or Pass on each."
    : onePlace || !pitches.length
      ? null
      : votes.size
        ? `${amIn ? "You're in. " : ""}Tap another place to change your pick. Tap your pick again to take it back${amIn ? "; you stay in" : ""}.`
        : amIn ? "One tap. You're in, and that's your pick." : "One tap, and that's your pick.";

  return (
    <Card id="pitches" title={!open ? "The pitches" : onePlace ? "The place" : "Which works for you?"} note={open && !allGone ? [how, totalsNote].filter(Boolean).join(" ") : totalsNote}>
      <div className="plw-stack" onClick={(e) => { const tab = (e.target as Element).closest('[role="tab"][aria-selected="false"]'); if (tab) toCardRef.current = tab.textContent === "Swipe" ? tab : null; }}>
        {pitches.length > 1 && open && !allGone && !simple ? (
          <SegmentedControl label="How to vote" value={mode} onChange={(v) => { if (v === "list") toCardRef.current = null; setMode(v as "list" | "swipe"); }} options={[{ value: "list", label: "List" }, { value: "swipe", label: "Swipe" }]} />
        ) : null}
        {error ? <Notice tone="error">{error}</Notice> : null}
        {allGone ? <Notice>{allGone}</Notice> : null}

        {!pitches.length ? (
          <Empty kind="blank-huddle" onAction={open && left > 0 && main ? () => setSearchOpen(true) : undefined} body={limit > 0 ? undefined : "No places yet. The organiser adds them."} />
        ) : mode === "swipe" && open && !allGone && !simple ? (
          <SwipeView toCardRef={toCardRef} top={top} left={unvoted.length} onVote={(id, v) => void vote(id, v)} />
        ) : (
          <>
          {totals?.hidden ? <Text variant="footnote" color="muted" as="p">Votes are hidden until the vote closes.</Text> : null}
          <NamedGroup name={picking ? "Which works for you?" : null}>
            <ul className="plw-pitches">
              {pitches.map((p) => (
                <PitchRow key={p.id} pitch={p} value={votes.get(p.id) ?? null} tally={showTotals ? tally(totals, p.id) : null} open={open} simple={simple} onVote={(v) => void vote(p.id, v)} onPick={onePlace ? undefined : (on) => pick(p.id, on)} onWithdraw={() => void withdraw(p.id)} />
              ))}
            </ul>
          </NamedGroup>
          </>
        )}
        {/* Under the places: first the vote, then adding to it. No button when there is nothing left to add. */}
        {open && limit > 0 ? (
          <div className="plw-between">
            <PitchCounter used={plan.pitchAllowance.used} total={limit} note={simple ? `You can add up to ${limit}.` : undefined} />
            {left > 0 && (pitches.length || !main) ? <ActionButton size="sm" icon="plus" kind={main ? "filled" : "tinted"} onClick={() => setSearchOpen(true)}>Pitch a spot</ActionButton> : null}
          </div>
        ) : null}
      </div>
      <PitchSearch plan={plan} pitched={new Set(pitches.map((p) => p.placeId ?? ""))} open={searchOpen} onClose={() => setSearchOpen(false)} onPitched={onChange} initial={initial} />
    </Card>
  );
}

/** A named group round the choices in "Simply decide"; nothing at all round the full vote's list. */
const NamedGroup = ({ name, children }: { name: string | null; children: ReactNode }) => (name ? <div role="group" aria-label={name}>{children}</div> : <>{children}</>);

const TRUST_WORD ={ verified: "Verified", found: "Found", unconfirmed: "Unconfirmed" } as const;

function PitchRow({ pitch, value, tally, open, simple, onVote, onPick, onWithdraw }: { pitch: Pitch; value: VoteValue | null; tally: string | null; open: boolean; simple: boolean; onVote: (v: VoteValue) => void; onPick?: (on: boolean) => void; onWithdraw: () => void }) {
  const name = pitch.target?.name ?? "No longer listed";
  const href = pitch.placeId ? placeHref({ id: pitch.placeId, name }) : pitch.eventId ? eventHref({ id: pitch.eventId, title: name }) : pitch.activityId && pitch.target ? `/activities/${pitch.activityId}` : null;
  const label = pitch.target?.label;
  const picked = shownVote(value) === "in";
  const votes = open && !pitchGone(pitch) && (!simple || !!onPick);
  const back = <Button kind="plain" size="sm" onClick={onWithdraw}>Take my pitch back</Button>;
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
        {pitch.flags.map((f) => <p key={f} className="t-footnote plw-warn">{asLine(f)}</p>)}
        {pitch.tableStatus ? <Text variant="footnote" color="muted" as="p">{TABLE_STATUS_TEXT[pitch.tableStatus]}</Text> : null}
        {tally ? <p className="plw-tally t-footnote">{tally}</p> : null}
        {pitch.mine && open && !votes ? back : null}
      </div>
      {votes ? (
        <div className={simple ? "plw-pitch-vote plw-pitch-pick" : "plw-pitch-vote"}>
          {simple ? (
            <Chip vote="in" selected={picked} aria-label={picked ? `Your pick: ${name}` : `I'm in, ${name}`} onClick={() => onPick?.(!picked)}>
              {picked ? "Picked" : "I'm in"}
            </Chip>
          ) : (
            <HuddleVote placeName={name} value={shownVote(value)} onChange={(v) => onVote(v)} />
          )}
          {pitch.mine ? back : null}
        </div>
      ) : null}
    </li>
  );
}
