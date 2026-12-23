"use client";

import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Button, Countdown, ErrorState, Notice, Text } from "@tonightly/ui-web";
import { call } from "../../_lib/api";
import { clearSession, readSession } from "../../_lib/store";
import { errorCode, errorText } from "../../_lib/errors";
import { formatWhen, people, planTitle } from "../../_lib/format";
import { isDecided, isOpen, type Availability, type Needs, type Pitch, type Plan, type Result, type Totals, type VoteValue } from "../../_lib/types";
import { Hero, Shell } from "../Shell";
import { HeroSkeleton, PlanCardSkeleton } from "../Skeleton";
import { AvailabilityCard } from "./AvailabilityCard";
import { NeedsCard } from "./NeedsCard";
import { PitchCard } from "./PitchCard";
import { VoteCard } from "./VoteCard";
import { FlowCard } from "./FlowCard";
import { inJoinAndPitch } from "../../_lib/flow";
import { ItsOn } from "./ItsOn";

// Someone who joined from the link never saw the sign-up tick, so it is asked here (loaded on demand).
const AgeAsk = lazy(() => import("@/src/consumer/session/AgeAsk").catch(() => ({ default: () => null })));

export type PlanData = {
  plan: Plan;
  pitches: Pitch[];
  votes: Record<string, VoteValue>;
  totals: Totals | null;
  needs: Needs | null;
  availability: Availability | null;
  result: Result | null;
  /** The decision could not be loaded (network). Not the same as "nothing could win". */
  resultFailed: boolean;
};

const POLL_MS = 15_000;

/** A side read that failed: keep what the screen already shows for it. */
const KEEP = Symbol("keep");
type Maybe<T> = T | typeof KEEP;

async function loadAll(planId: string, userId: string) {
  const params = { planId };
  const { plan } = await call("getPlan", { params });
  const decided = isDecided(plan.status);
  const keep = () => KEEP;
  const [pitches, votes, totals, needs, availability, result] = await Promise.all([
    call("listPitches", { params }),
    call("myVotes", { params }),
    call("planTotals", { params }).then((r) => r.totals, keep),
    call("getNeeds", { params }).then((r) => r.needs, keep),
    call("listAvailability", { params }).then((r) => r.answers.find((a) => a.userId === userId) ?? null, keep),
    decided ? call("getResult", { params }).then((r) => r.result, () => "failed" as const) : Promise.resolve(null),
  ]);
  return {
    plan,
    // Spots that cannot win (a hard limit) go to the bottom, as docs/product/04 step 5 says.
    pitches: pitches.pitches.filter((p) => p.status === "active").sort((a, b) => Number(a.flags.length > 0) - Number(b.flags.length > 0)),
    votes: Object.fromEntries(votes.votes.map((v) => [v.pitchId, v.value])) as Record<string, VoteValue>,
    totals: totals as Maybe<Totals>,
    needs: needs as Maybe<Needs | null>,
    availability: availability as Maybe<Availability | null>,
    result: result === "failed" ? null : result,
    resultFailed: result === "failed",
  };
}

/** Merges a fresh load into what is on screen; side reads that failed keep their last good value. */
function merge(prev: PlanData | null, d: Awaited<ReturnType<typeof loadAll>>): PlanData {
  const pick = <T,>(v: Maybe<T>, old: T): T => (v === KEEP ? old : v);
  // One failed result read keeps the winner on screen instead of flashing "can't load".
  const keepResult = d.resultFailed && !!prev?.result;
  return {
    ...d,
    result: keepResult ? prev!.result : d.result,
    resultFailed: keepResult ? false : d.resultFailed,
    totals: pick(d.totals, prev?.totals ?? null),
    needs: pick(d.needs, prev?.needs ?? null),
    availability: pick(d.availability, prev?.availability ?? null),
  };
}

/**
 * Runs one write (vote, answer, pitch, needs) so that polling cannot undo it on screen: while a write
 * is out, poll results are dropped, and one fresh load follows when the last write settles.
 */
export type Track = <T>(p: Promise<T>) => Promise<T>;

/** W3: the light plan home for a web guest. */
export function PlanHome({ planId, onSignedOut, invite }: { planId: string; onSignedOut: () => void; /** The link's own card, kept on screen while the plan loads. */ invite?: ReactNode }) {
  const [data, setData] = useState<PlanData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [stateBusy, setStateBusy] = useState(false);
  const [stateError, setStateError] = useState<string | null>(null);
  const [removed, setRemoved] = useState(false);
  const loading = useRef(false);
  const again = useRef(false);
  const writes = useRef({ pending: 0, seq: 0 });
  const heading = useRef<HTMLDivElement>(null);
  const outNote = useRef<HTMLDivElement>(null);
  const leaveButton = useRef<HTMLButtonElement>(null);
  const [moveFocus, setMoveFocus] = useState<"out" | "in" | null>(null);
  const [announce, setAnnounce] = useState("");
  const userId = readSession()?.userId ?? "";

  const refresh = useCallback(async () => {
    if (loading.current) {
      again.current = true; // run once more when this load ends, so a change is never missed
      return;
    }
    loading.current = true;
    try {
      do {
        again.current = false;
        const seqAtStart = writes.current.seq;
        try {
          const d = await loadAll(planId, userId);
          // A write started while this load was out: its answer may be older than the screen.
          if (writes.current.pending === 0 && writes.current.seq === seqAtStart) {
            setData((prev) => merge(prev, d));
            setLoadError(null);
          } else again.current = true;
        } catch (e) {
          const c = errorCode(e);
          if (c === "unauthorised" || c === "session_ended") {
            clearSession();
            onSignedOut();
            return;
          }
          // The organiser took this person off the Plan, or it is gone: stop showing the old one.
          if (c === "not_found") {
            setRemoved(true);
            return;
          }
          setLoadError(errorText(e));
          // A write that settled meanwhile asked for one more load: still run it.
          if (!again.current) return;
        }
      } while (again.current && writes.current.pending === 0);
    } finally {
      loading.current = false;
    }
  }, [planId, userId, onSignedOut]);

  const track: Track = useCallback(
    async (p) => {
      writes.current.pending++;
      writes.current.seq++;
      try {
        return await p;
      } finally {
        writes.current.pending--;
        if (writes.current.pending === 0) void refresh();
      }
    },
    [refresh],
  );

  useEffect(() => {
    void refresh();
    const tick = () => {
      if (document.visibilityState === "visible" && writes.current.pending === 0) void refresh();
    };
    const t = setInterval(tick, POLL_MS);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("online", tick);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("online", tick);
    };
  }, [refresh]);

  // After sign-in the form is gone: move focus to the plan's title so screen readers start there.
  const loaded = data !== null;
  useEffect(() => {
    if (loaded) heading.current?.focus();
  }, [loaded]);

  // The button pressed is gone after "I can't make it" or "I'm in again": move focus to what replaced it.
  useEffect(() => {
    if (!moveFocus) return;
    if (moveFocus === "out") outNote.current?.focus();
    if (moveFocus === "in") leaveButton.current?.focus();
    // Once only: later changes (a refresh, the time card) must not pull focus here again.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- clears a one-shot request after the DOM has caught up
    setMoveFocus(null);
  }, [moveFocus]);

  const update = useCallback((fn: (d: PlanData) => PlanData) => setData((d) => (d ? fn(d) : d)), []);

  if (removed) {
    return (
      <Shell>
        <section className="g-card" role="status">
          <Text variant="title-3" as="h2">This plan isn&apos;t open to you any more</Text>
          <Text as="p" color="text-2" className="g-gap-xs">The organiser may have taken you off it. Ask them if you think that&apos;s a mistake.</Text>
        </section>
      </Shell>
    );
  }

  if (!data) {
    return (
      <Shell>
        {loadError ? (
          <ErrorState kind="network" actions={["Try again"]} onAction={() => void refresh()} />
        ) : (
          <>
            {invite ?? <HeroSkeleton />}
            <PlanCardSkeleton label="Opening the plan…" />
          </>
        )}
      </Shell>
    );
  }

  const { plan } = data;
  const organiser = plan.members.find((m) => m.role === "organiser")?.firstName ?? "Your organiser";
  const open = isOpen(plan.status);
  const decided = isDecided(plan.status);
  const win = plan.agreedWindow ?? plan.proposedWindow;
  const inMembers = plan.members.filter((m) => m.joinApproved && m.state !== "out");
  const out = plan.myState === "out";
  // "Can't make it" is on every plan screen until the night has happened (DESIGN-NOTES rule 5).
  const canLeave = open || (decided && plan.status !== "happened");

  async function setMyState(state: "in" | "out") {
    setStateBusy(true);
    setStateError(null);
    try {
      await track(call("setMyState", { params: { planId }, body: { state } }));
      update((d) => ({ ...d, plan: { ...d.plan, myState: state } }));
      setMoveFocus(state);
      setAnnounce(state === "in" ? "You're in again." : "You said you can't make it.");
    } catch (e) {
      setStateError(errorText(e));
    } finally {
      setStateBusy(false);
    }
  }

  return (
    <Shell arrive>
      <div ref={heading} tabIndex={-1} className="g-focus-target">
        <Hero
          overline={plan.myRole === "organiser" ? "Your plan" : `${organiser} invited you to`}
          organiser={organiser}
          title={planTitle(plan.title, plan.occasion)}
          when={formatWhen(plan.planDate, win)}
          count={people(inMembers.length)}
          people={inMembers.map((m) => ({ name: m.firstName ?? "Guest", voted: m.answered }))}
          plain={decided}
        >
          {open && plan.deadline ? (
            <div className="g-hero-badges"><Countdown to={Date.parse(plan.deadline)} prefix="Votes close in" /></div>
          ) : null}
        </Hero>
      </div>

      <p className="tn-sr" role="status">{announce}</p>
      {loadError ? <Notice tone="warning" icon="wifi-slash">{loadError} We&apos;ll keep trying.</Notice> : null}

      {canLeave && out ? (
        <div ref={outNote} tabIndex={-1} role="status" className="g-focus-target">
        <Notice tone="plain" icon="calendar-x">
          {decided ? "You said you can't make it." : "You said you can't make it, so your pitches and votes don't count."}{" "}
          <button type="button" className="g-link" onClick={() => void setMyState("in")} disabled={stateBusy}>I&apos;m in again</button>
        </Notice>
        </div>
      ) : null}
      {stateError ? <p className="g-error" role="alert">{stateError}</p> : null}

      {open && !out && userId ? <Suspense fallback={null}><AgeAsk userId={userId} call={call} /></Suspense> : null}
      {open && plan.loop?.ageLine ? <div data-testid="age-line"><Notice tone="plain">{plan.loop.ageLine}</Notice></div> : null}
      {plan.status === "cancelled" || plan.status === "expired" ? (
        <section className="g-card" role="status">
          <Text variant="title-3" as="h2">{plan.status === "cancelled" ? `${organiser} called this plan off` : "This plan closed"}</Text>
          <Text as="p" color="text-2" className="g-gap-xs">
            {plan.status === "cancelled" ? plan.myRole === "organiser" ? "This plan is off. If you booked a table, cancel it with the venue." : "This plan is off." : "Nobody picked a place before the deadline, so it closed. Nothing was booked."}
          </Text>
        </section>
      ) : decided ? (
        <ItsOn data={data} planId={planId} />
      ) : (
        <>
          <AvailabilityCard planId={planId} plan={plan} mine={data.availability} track={track}
            onSaved={(a) => update((d) => ({ ...d, availability: a, plan: { ...d.plan, myState: a.answer === "cant" ? "out" : d.plan.myState === "out" ? "in" : d.plan.myState } }))} />
          <FlowCard data={data} track={track} />
          {inJoinAndPitch(plan) ? null : <VoteCard planId={planId} data={data} disabled={out} track={track} onVotes={(fn) => update((d) => ({ ...d, votes: fn(d.votes) }))} />}
          <NeedsCard planId={planId} needs={data.needs} track={track} onSaved={(needs) => update((d) => ({ ...d, needs }))} />
          <PitchCard planId={planId} data={data} disabled={out} track={track} />
        </>
      )}
      {canLeave && !out ? (
        <div className="g-sticky">
          <button ref={leaveButton} type="button" className="g-link g-link-muted" onClick={() => void setMyState("out")} disabled={stateBusy}>
            I can&apos;t make it
          </button>
          {open ? <VotedLine data={data} /> : null}
        </div>
      ) : null}
      <footer className="g-foot">
        <Text variant="caption" color="muted" as="p">
          Signed in as {readSession()?.firstName ?? "a guest"}.{" "}
          <Button variant="ghost" size="xs" onClick={() => { void call("signOut").catch(() => undefined).finally(() => { clearSession(); onSignedOut(); }); }}>
            Sign out
          </Button>
        </Text>
      </footer>
    </Shell>
  );
}

function VotedLine({ data }: { data: PlanData }) {
  // A pitch that has gone takes no vote, so it is not counted.
  const votable = data.pitches.filter((p) => p.target);
  const total = votable.length;
  const mine = votable.filter((p) => data.votes[p.id]).length;
  if (total === 0) return <Text variant="label" color="muted">{data.pitches.length ? "No spots to vote on" : "No spots to vote on yet"}</Text>;
  return (
    <Text variant="label" color={mine === total ? "success" : "text-2"} as="span" className="g-voted" aria-live="polite">
      {mine === total ? "All voted. Saved." : `${mine} of ${total} voted · saved as you go`}
    </Text>
  );
}
