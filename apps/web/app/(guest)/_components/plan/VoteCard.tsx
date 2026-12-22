"use client";

import { useRef, useState } from "react";
import { allGoneText, voteTotalsVisible } from "@tonightly/contracts";
import { Badge, EmptyState, HuddleVote, Illustration, Notice, RoundVoteButtons, SegmentedControl, SwipeCard, Text, TrustLabel, type Vote } from "@tonightly/ui-web";
import { call } from "../../_lib/api";
import { errorText } from "../../_lib/errors";
import { artForPlace, pitchMeta } from "../../_lib/places";
import type { Pitch, VoteValue } from "../../_lib/types";
import { shown, totalsLine, TOTALS_NOTE } from "../../_lib/vote";
import { isDecided } from "../../_lib/types";
import type { PlanData, Track } from "./PlanHome";

/** D11 and D12: vote on every spot, as a list or one card at a time. Votes save on each tap. */
/** The same scene for a spot here and on "It's on". */
export const art = (p: Pitch) => artForPlace(p.target?.category, p.placeId ?? p.eventId ?? p.id);

export function VoteCard({
  planId,
  data,
  disabled,
  track,
  onVotes,
}: {
  planId: string;
  data: PlanData;
  disabled: boolean;
  track: Track;
  /** Updates the votes from the latest ones on screen, never from an old copy. */
  onVotes: (fn: (v: Record<string, VoteValue>) => Record<string, VoteValue>) => void;
}) {
  const [mode, setMode] = useState<"list" | "swipe">("list");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState<ReadonlySet<string>>(new Set());
  // One vote per spot on the wire at a time; a tap made meanwhile waits and only the newest is sent.
  const sending = useRef(new Set<string>());
  const next = useRef(new Map<string, { v: Vote; via: "list" | "swipe" }>());
  const { pitches, votes, totals } = data;
  const nameOf = (userId: string | null) => (userId ? data.plan.members.find((m) => m.userId === userId)?.firstName ?? null : null);

  function vote(p: Pitch, v: Vote, via: "list" | "swipe") {
    if (disabled) return;
    if (shown(votes[p.id]) === v) return; // Tapping In on a Love keeps the Love.
    setError(null);
    onVotes((cur) => ({ ...cur, [p.id]: v }));
    if (sending.current.has(p.id)) {
      next.current.set(p.id, { v, via });
      return;
    }
    void send(p, v, via, votes[p.id]);
  }

  async function send(p: Pitch, v: Vote, via: "list" | "swipe", before: VoteValue | undefined) {
    sending.current.add(p.id);
    setSaving(new Set(sending.current));
    let saved: VoteValue | undefined = before;
    try {
      const r = await track(call("castVote", { params: { planId, pitchId: p.id }, body: { value: v, via } }));
      saved = v;
      // A newer Love turns the older one into In.
      const down = r.downgradedPitchId;
      if (down) onVotes((cur) => (cur[down] === "love" ? { ...cur, [down]: "in" } : cur));
    } catch (e) {
      setError(`Your vote for ${p.target?.name ?? "that spot"} didn't save. ${errorText(e)}`);
    } finally {
      sending.current.delete(p.id);
      setSaving(new Set(sending.current));
    }
    const queued = next.current.get(p.id);
    next.current.delete(p.id);
    if (queued && queued.v !== saved) {
      void send(p, queued.v, queued.via, saved);
      return;
    }
    if (saved !== v && !queued) {
      // Nothing newer was asked for: put back what the server has.
      onVotes((cur) => {
        if (cur[p.id] !== v) return cur;
        const back = { ...cur };
        if (saved) back[p.id] = saved;
        else delete back[p.id];
        return back;
      });
    }
  }

  const showTotals = voteTotalsVisible({ voted: Object.keys(votes).length > 0, decided: isDecided(data.plan.status), hidden: !!totals?.hidden });
  // A pitch whose place or event has gone comes with no target. The API refuses votes on it.
  const unvoted = pitches.filter((p) => p.target && !votes[p.id]);
  const top = unvoted[0];
  const allGone = allGoneText(data.plan, pitches);

  return (
    <section className="g-card" aria-labelledby="g-vote-title">
      <div className="g-row-between">
        <div>
          <Text variant="overline" color="primary" as="p">Huddle</Text>
          <Text variant="title-3" as="h2" id="g-vote-title">Vote on the spots</Text>
        </div>
        {pitches.length > 1 && !allGone ? (
          <SegmentedControl label="How to vote" value={mode} onChange={(v) => setMode(v as "list" | "swipe")}
            options={[{ value: "list", label: "List" }, { value: "swipe", label: "Swipe" }]} />
        ) : null}
      </div>
      {disabled && !allGone ? <Text variant="caption" color="muted" as="p" className="g-gap-xs">Say you&apos;re in again to vote.</Text> : null}
      {pitches.length > 0 && !allGone && !totals?.hidden && !isDecided(data.plan.status) ? <Text variant="caption" color="muted" as="p" className="g-gap-xs" data-testid="g-totals-note">{TOTALS_NOTE}</Text> : null}
      {allGone ? <div className="g-gap-sm"><Notice tone="plain">{allGone}</Notice></div> : null}

      {pitches.length === 0 ? (
        <EmptyState kind="blank-huddle" onAction={disabled ? undefined : () => document.getElementById("g-pitch-search")?.focus()} />
      ) : mode === "swipe" && disabled && !allGone ? (
        <Text variant="caption" color="muted" as="p" className="g-gap-sm">Swiping is off while you&apos;re out.</Text>
      ) : mode === "swipe" && !allGone ? (
        top ? (
          <div className="g-swipe">
            <SwipeCard
              name={top.target!.name}
              meta={pitchMeta(top.target!)}
              art={art(top).kind}
              artVariant={art(top).variant}
              badge={top.byTilly ? <Badge tone="glow" icon="sparkle" iconWeight="fill">Tilly&apos;s pick</Badge> : undefined}
              reasons={[
                ...(top.reason ? [{ icon: "sparkle" as const, text: top.reason, tone: "primary" as const }] : []),
                ...top.flags.map((f) => ({ icon: "warning" as const, text: f, tone: "warning" as const })),
              ]}
              onVote={(v) => vote(top, v, "swipe")}
            />
            <RoundVoteButtons placeName={top.target!.name} onVote={(v) => vote(top, v, "swipe")} />
            <Text variant="caption" color="muted" as="p" className="g-center-text">{unvoted.length} left to vote on</Text>
          </div>
        ) : (
          <div className="g-empty">
            <Text variant="label" as="p">You&apos;ve voted on every spot.</Text>
            <Text variant="caption" color="muted" as="p">Switch to List to change a vote.</Text>
          </div>
        )
      ) : (
        <ul className="g-pitches">
          {pitches.map((p) => {
            const t = totals?.pitches.find((x) => x.pitchId === p.id);
            const line = showTotals ? totalsLine(t) : null;
            const name = p.target?.name ?? "No longer listed";
            return (
              <li key={p.id} className="g-pitch" aria-busy={saving.has(p.id) || undefined}>
                <Illustration {...art(p)} className="g-pitch-art" />
                <div className="g-pitch-body">
                  <div className="g-pitch-head">
                    <Text variant="title-3" as="h3">{name}</Text>
                    <div className="g-badges">
                      {p.byTilly ? <Badge tone="glow" icon="sparkle" iconWeight="fill">Tilly&apos;s pick</Badge> : null}
                      {p.target?.label ? <TrustLabel kind={p.target.label} /> : null}
                      {p.mine ? <Badge tone="dusk">Your pitch</Badge> : nameOf(p.pitchedBy) ? <Badge tone="dusk">Pitched by {nameOf(p.pitchedBy)}</Badge> : null}
                    </div>
                  </div>
                  <Text variant="caption" color="muted" as="p">{p.target ? pitchMeta(p.target) : "This place left Plansy"}</Text>
                  {p.reason ? <Text variant="caption" color="text-2" as="p" className="g-gap-xs">{p.reason}</Text> : null}
                  {p.flags.length ? (
                    <ul className="g-flags">{p.flags.map((f) => <li key={f}>{f}</li>)}</ul>
                  ) : null}
                  {line ? <Text variant="caption" color="muted" as="p" className="g-gap-xs">{line}</Text> : null}
                </div>
                {/* Out of the Plan: the buttons are switched off, not just ignored. */}
                {p.target ? (
                  <fieldset className="g-pitch-vote" disabled={disabled}>
                    <legend className="tn-sr">Your vote for {name}</legend>
                    <HuddleVote placeName={name} value={shown(votes[p.id])} onChange={(v) => vote(p, v, "list")} />
                  </fieldset>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
      {error ? <p className="g-error" role="alert">{error}</p> : null}
    </section>
  );
}
