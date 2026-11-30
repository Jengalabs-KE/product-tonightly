"use client";

import { useState } from "react";
import { Badge, HuddleVote, Illustration, RoundVoteButtons, SegmentedControl, SwipeCard, Text, TrustLabel, type Vote } from "@tonightly/ui-web";
import { call } from "../../_lib/api";
import { errorText } from "../../_lib/errors";
import { artFor, artVariant, placeMeta } from "../../_lib/places";
import type { Pitch, VoteValue } from "../../_lib/types";
import { shown, totalsLine } from "../../_lib/vote";
import type { PlanData, Track } from "./PlanHome";

/** D11 and D12: vote on every spot, as a list or one card at a time. Votes save on each tap. */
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
  const [saving, setSaving] = useState<string | null>(null);
  const { pitches, votes, totals } = data;

  async function vote(p: Pitch, v: Vote, via: "list" | "swipe") {
    if (disabled) return;
    const before = votes[p.id];
    if (shown(before) === v) return; // Tapping In on a Love keeps the Love.
    setError(null);
    setSaving(p.id);
    onVotes((cur) => ({ ...cur, [p.id]: v }));
    try {
      const r = await track(call("castVote", { params: { planId, pitchId: p.id }, body: { value: v, via } }));
      // A newer Love turns the older one into In.
      const down = r.downgradedPitchId;
      if (down) onVotes((cur) => (cur[down] === "love" ? { ...cur, [down]: "in" } : cur));
    } catch (e) {
      onVotes((cur) => {
        if (cur[p.id] !== v) return cur; // a later tap on this spot already changed it
        const back = { ...cur };
        if (before) back[p.id] = before;
        else delete back[p.id];
        return back;
      });
      setError(`Your vote for ${p.target?.name ?? "that spot"} didn't save. ${errorText(e)}`);
    } finally {
      setSaving(null);
    }
  }

  const unvoted = pitches.filter((p) => !votes[p.id]);
  const top = unvoted[0];

  return (
    <section className="g-card" aria-labelledby="g-vote-title">
      <div className="g-row-between">
        <div>
          <Text variant="overline" color="primary" as="p">Huddle</Text>
          <Text variant="title-3" as="h2" id="g-vote-title">Vote on the spots</Text>
        </div>
        {pitches.length > 1 ? (
          <SegmentedControl label="How to vote" value={mode} onChange={(v) => setMode(v as "list" | "swipe")}
            options={[{ value: "list", label: "List" }, { value: "swipe", label: "Swipe" }]} />
        ) : null}
      </div>
      {disabled ? <Text variant="caption" color="muted" as="p" className="g-gap-xs">Say you&apos;re in again to vote.</Text> : null}

      {pitches.length === 0 ? (
        <div className="g-empty">
          <Text variant="label" as="p">Blank slate.</Text>
          <Text variant="caption" color="muted" as="p">Pitch the first spot below.</Text>
        </div>
      ) : mode === "swipe" ? (
        top ? (
          <div className="g-swipe">
            <SwipeCard
              name={top.target?.name ?? "No longer listed"}
              meta={top.target ? placeMeta(top.target) : "This place left Tonightly"}
              art={artFor(top.target?.category)}
              artVariant={artVariant(top.target?.name ?? "")}
              badge={top.byTilly ? <Badge tone="glow" icon="sparkle" iconWeight="fill">Tilly&apos;s pick</Badge> : undefined}
              reasons={[
                ...(top.reason ? [{ icon: "sparkle" as const, text: top.reason, tone: "primary" as const }] : []),
                ...top.flags.map((f) => ({ icon: "warning" as const, text: f, tone: "warning" as const })),
              ]}
              onVote={(v) => void vote(top, v, "swipe")}
            />
            <RoundVoteButtons placeName={top.target?.name ?? "this spot"} onVote={(v) => void vote(top, v, "swipe")} />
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
            const line = totalsLine(t);
            const name = p.target?.name ?? "No longer listed";
            return (
              <li key={p.id} className="g-pitch" aria-busy={saving === p.id || undefined}>
                <Illustration kind={artFor(p.target?.category)} variant={artVariant(name)} className="g-pitch-art" />
                <div className="g-pitch-body">
                  <div className="g-pitch-head">
                    <Text variant="title-3" as="h3">{name}</Text>
                    <div className="g-badges">
                      {p.byTilly ? <Badge tone="glow" icon="sparkle" iconWeight="fill">Tilly&apos;s pick</Badge> : null}
                      {p.target?.label ? <TrustLabel kind={p.target.label} /> : null}
                      {p.mine ? <Badge tone="dusk">Your pitch</Badge> : null}
                    </div>
                  </div>
                  <Text variant="caption" color="muted" as="p">{p.target ? placeMeta(p.target) : "This place left Tonightly"}</Text>
                  {p.reason ? <Text variant="caption" color="text-2" as="p" className="g-gap-xs">{p.reason}</Text> : null}
                  {p.flags.length ? (
                    <ul className="g-flags">{p.flags.map((f) => <li key={f}>{f}</li>)}</ul>
                  ) : null}
                  {line ? <Text variant="caption" color="muted" as="p" className="g-gap-xs">{line}</Text> : null}
                </div>
                <div className="g-pitch-vote">
                  <HuddleVote placeName={name} value={shown(votes[p.id])} onChange={(v) => void vote(p, v, "list")} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {error ? <p className="g-error" role="alert">{error}</p> : null}
    </section>
  );
}
