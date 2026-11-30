"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button, ErrorState, Notice, Text } from "@tonightly/ui-web";
import { call } from "../../_lib/api";
import { clearSession, readSession } from "../../_lib/store";
import { errorCode, errorText } from "../../_lib/errors";
import { formatDeadline, formatWhen, people, planTitle } from "../../_lib/format";
import { isDecided, isOpen, type Availability, type Needs, type Pitch, type Plan, type Result, type Totals, type VoteValue } from "../../_lib/types";
import { Hero, Shell } from "../Shell";
import { AvailabilityCard } from "./AvailabilityCard";
import { NeedsCard } from "./NeedsCard";
import { PitchCard } from "./PitchCard";
import { VoteCard } from "./VoteCard";
import { ItsOn } from "./ItsOn";

export type PlanData = {
  plan: Plan;
  pitches: Pitch[];
  votes: Record<string, VoteValue>;
  totals: Totals | null;
  needs: Needs | null;
  availability: Availability | null;
  result: Result | null;
};

const POLL_MS = 15_000;

async function loadAll(planId: string, userId: string): Promise<PlanData> {
  const params = { planId };
  const { plan } = await call("getPlan", { params });
  const decided = isDecided(plan.status);
  const [pitches, votes, totals, needs, availability, result] = await Promise.all([
    call("listPitches", { params }),
    call("myVotes", { params }),
    call("planTotals", { params }).catch(() => null),
    call("getNeeds", { params }).catch(() => ({ needs: null })),
    call("listAvailability", { params }).catch(() => null),
    decided ? call("getResult", { params }).catch(() => null) : Promise.resolve(null),
  ]);
  return {
    plan,
    pitches: pitches.pitches.filter((p) => p.status === "active"),
    votes: Object.fromEntries(votes.votes.map((v) => [v.pitchId, v.value])),
    totals: totals?.totals ?? null,
    needs: needs.needs,
    availability: availability?.answers.find((a) => a.userId === userId) ?? null,
    result: result?.result ?? null,
  };
}

/** W3: the light plan home for a web guest. */
export function PlanHome({ planId, onSignedOut }: { planId: string; onSignedOut: () => void }) {
  const [data, setData] = useState<PlanData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [stateBusy, setStateBusy] = useState(false);
  const [stateError, setStateError] = useState<string | null>(null);
  const loading = useRef(false);
  const userId = readSession()?.userId ?? "";

  const refresh = useCallback(async () => {
    if (loading.current) return;
    loading.current = true;
    try {
      const d = await loadAll(planId, userId);
      setData(d);
      setLoadError(null);
    } catch (e) {
      const c = errorCode(e);
      if (c === "unauthorised" || c === "session_ended") {
        clearSession();
        onSignedOut();
        return;
      }
      setLoadError(errorText(e));
    } finally {
      loading.current = false;
    }
  }, [planId, userId, onSignedOut]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads from the API, the external system this effect keeps in step with
    void refresh();
    const tick = () => {
      if (document.visibilityState === "visible") void refresh();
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

  const patch = useCallback((p: Partial<PlanData>) => setData((d) => (d ? { ...d, ...p } : d)), []);

  if (!data) {
    return (
      <Shell>
        {loadError ? (
          <ErrorState kind="network" actions={["Try again"]} onAction={() => void refresh()} />
        ) : (
          <section className="g-card g-center" aria-live="polite">
            <span className="tn-spinner tn-spinner-primary" aria-hidden />
            <Text variant="label" as="p">Opening the plan…</Text>
          </section>
        )}
      </Shell>
    );
  }

  const { plan } = data;
  const organiser = plan.members.find((m) => m.role === "organiser")?.firstName ?? "Your organiser";
  const open = isOpen(plan.status);
  const win = plan.agreedWindow ?? plan.proposedWindow;
  const inMembers = plan.members.filter((m) => m.joinApproved && m.state !== "out");
  const out = plan.myState === "out";

  async function setMyState(state: "in" | "out") {
    setStateBusy(true);
    setStateError(null);
    try {
      await call("setMyState", { params: { planId }, body: { state } });
      patch({ plan: { ...plan, myState: state } });
      void refresh();
    } catch (e) {
      setStateError(errorText(e));
    } finally {
      setStateBusy(false);
    }
  }

  return (
    <Shell>
      <Hero
        overline={plan.myRole === "organiser" ? "Your plan" : `${organiser} invited you to`}
        organiser={organiser}
        title={planTitle(plan.title, plan.occasion)}
        when={formatWhen(plan.planDate, win)}
        count={people(inMembers.length)}
        closes={open && plan.deadline ? `Votes close ${formatDeadline(plan.deadline)}` : null}
        people={inMembers.map((m) => ({ name: m.firstName ?? "Guest", voted: m.answered }))}
      />

      {loadError ? <Notice tone="warning" icon="wifi-slash">{loadError} We&apos;ll keep trying.</Notice> : null}

      {plan.status === "cancelled" || plan.status === "expired" ? (
        <section className="g-card" role="status">
          <Text variant="title-3" as="h2">{plan.status === "cancelled" ? `${organiser} called this plan off` : "This plan closed"}</Text>
          <Text as="p" color="text-2" className="g-gap-xs">
            {plan.status === "cancelled" ? "Nothing is booked, and nobody pays anything." : "Nobody picked a place before the deadline, so it closed. Nothing was booked."}
          </Text>
        </section>
      ) : isDecided(plan.status) ? (
        <ItsOn data={data} planId={planId} />
      ) : (
        <>
          {out ? (
            <Notice tone="plain" icon="calendar-x">
              You said you can&apos;t make it, so your pitches and votes don&apos;t count.{" "}
              <button type="button" className="g-link" onClick={() => void setMyState("in")} disabled={stateBusy}>I&apos;m in again</button>
            </Notice>
          ) : null}
          {stateError ? <p className="g-error" role="alert">{stateError}</p> : null}
          <AvailabilityCard planId={planId} plan={plan} mine={data.availability} onSaved={(a) => patch({ availability: a })} onOut={() => void setMyState("out")} />
          <VoteCard planId={planId} data={data} disabled={out} onVotes={(votes) => patch({ votes })} onChanged={() => void refresh()} />
          <PitchCard planId={planId} data={data} disabled={out} onPitched={() => void refresh()} />
          <NeedsCard planId={planId} needs={data.needs} onSaved={(needs) => patch({ needs })} />
          {!out ? (
            <div className="g-sticky">
              <button type="button" className="g-link g-link-muted" onClick={() => void setMyState("out")} disabled={stateBusy}>
                I can&apos;t make it
              </button>
              <VotedLine data={data} />
            </div>
          ) : null}
        </>
      )}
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
  const total = data.pitches.length;
  const mine = data.pitches.filter((p) => data.votes[p.id]).length;
  if (total === 0) return <Text variant="label" color="muted">No spots to vote on yet</Text>;
  return (
    <Text variant="label" color={mine === total ? "success" : "text-2"} as="span" className="g-voted" aria-live="polite">
      {mine === total ? "All voted. Saved." : `${mine} of ${total} voted · saved as you go`}
    </Text>
  );
}
