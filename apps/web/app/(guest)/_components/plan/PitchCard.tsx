"use client";

import { useEffect, useRef, useState } from "react";
import { Button, Notice, PitchCounter, Text, TextField } from "@tonightly/ui-web";
import { call } from "../../_lib/api";
import { errorCode, errorText } from "../../_lib/errors";
import { placeMeta } from "../../_lib/places";
import { isGoingOutPlace, pitchLimitLine } from "../../_lib/flow";
import type { PlaceCard } from "../../_lib/types";
import type { PlanData, Track } from "./PlanHome";

/** D8 to D10: pitch a place into the Plan, inside your limit ("2 of 3 left"). */
export function PitchCard({ planId, data, disabled, track }: { planId: string; data: PlanData; disabled: boolean; track: Track }) {
  const { plan, pitches } = data;
  const [q, setQ] = useState("");
  const [results, setResults] = useState<PlaceCard[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: "warning" | "success" | "error"; text: string } | null>(null);
  const seq = useRef(0);

  const shownResults = q.trim().length < 2 ? null : results;
  const allowance = plan.pitchAllowance;
  const pitchedIds = new Set(pitches.map((p) => p.placeId).filter(Boolean) as string[]);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) {
      seq.current++; // drop any answer still on its way
      return;
    }
    const n = ++seq.current;
    const t = setTimeout(async () => {
      setSearching(true);
      try {
        const r = await call("searchPlaces", { query: { q: term, cityId: plan.cityId ?? undefined, limit: 8 } });
        if (n === seq.current) setResults(r.places.filter(isGoingOutPlace));
      } catch (e) {
        if (n === seq.current) setMessage({ tone: "error", text: errorText(e) });
      } finally {
        if (n === seq.current) setSearching(false);
      }
    }, 350);
    return () => clearTimeout(t);
  }, [q, plan.cityId]);

  async function pitch(place: PlaceCard) {
    setBusyId(place.id);
    setMessage(null);
    try {
      const r = await track(call("createPitch", { params: { planId }, body: { placeId: place.id, source: "search" } }));
      const parts = [`${place.name} is in the vote.`];
      if (r.replacedPitchId) parts.push("It took the place of your oldest pitch, because the list was full.");
      setMessage(r.warning ? { tone: "warning", text: `${r.warning} Only you see this. You can keep it or take it back.` } : { tone: "success", text: parts.join(" ") });
      setQ("");
      // The result list is gone: put focus back in the search box so keyboard and screen readers stay put.
      document.getElementById("g-pitch-search")?.focus();
    } catch (e) {
      const c = errorCode(e);
      setMessage({
        tone: "error",
        text: c === "pitch_limit" ? pitchLimitLine(allowance.limit)
          : c === "already_pitched" ? `${place.name} is already in the vote.`
          : errorText(e),
      });
    } finally {
      setBusyId(null);
    }
  }

  const mine = pitches.filter((p) => p.mine);

  return (
    <section className="g-card" aria-labelledby="g-pitch-title">
      <Text variant="overline" color="primary" as="p">Pitch</Text>
      <Text variant="title-3" as="h2" id="g-pitch-title">Got a better spot?</Text>
      <div className="g-gap-sm">
        <PitchCounter used={allowance.used} total={allowance.limit} />
      </div>
      {disabled ? null : allowance.left > 0 ? (
        <div className="g-gap-md">
          <TextField
            id="g-pitch-search"
            label="Search for a place"
            hideLabel
            icon="magnifying-glass"
            type="search"
            placeholder="Search for a place"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            outline
            trailing={searching ? <span className="tn-spinner tn-spinner-primary" aria-label="Searching" /> : undefined}
          />
          {shownResults ? (
            shownResults.length === 0 ? (
              <Text variant="caption" color="muted" as="p" className="g-gap-sm">Nothing matches that. Try another name.</Text>
            ) : (
              <ul className="g-results" aria-label="Places">
                {shownResults.map((p) => (
                  <li key={p.id} className="g-result">
                    <div className="tn-grow">
                      <Text variant="label" as="p">{p.name}</Text>
                      <Text variant="caption" color="muted" as="p">{placeMeta(p)}</Text>
                    </div>
                    {pitchedIds.has(p.id) ? (
                      <Text variant="caption" color="muted">In the vote</Text>
                    ) : (
                      <Button size="sm" variant="secondary" loading={busyId === p.id} disabled={!!busyId} onClick={() => void pitch(p)}>Pitch</Button>
                    )}
                  </li>
                ))}
              </ul>
            )
          ) : null}
        </div>
      ) : null}
      {mine.length ? (
        <div className="g-gap-md">
          <Text variant="caption" color="muted" as="p">Your pitches</Text>
          <ul className="g-mine">
            {mine.map((p) => (
              <li key={p.id}>
                <WithdrawButton planId={planId} pitchId={p.id} name={p.target?.name ?? "this pitch"} track={track} onError={(text) => setMessage({ tone: "error", text })} />
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {/* Always mounted, so a good result is read out. Warnings and errors are alerts of their own. */}
      <div className="g-gap-sm" role="status" aria-live="polite">
        {message?.tone === "success" ? <Notice tone="success">{message.text}</Notice> : null}
      </div>
      {message && message.tone !== "success" ? <Notice tone={message.tone}>{message.text}</Notice> : null}
    </section>
  );
}

function WithdrawButton({ planId, pitchId, name, track, onError }: { planId: string; pitchId: string; name: string; track: Track; onError: (t: string) => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <Button size="xs" variant="ghost" icon="x" loading={busy} onClick={async () => {
      setBusy(true);
      try {
        await track(call("withdrawPitch", { params: { planId, pitchId } }));
      } catch (e) {
        onError(errorText(e));
      } finally {
        setBusy(false);
      }
    }}>
      Take back {name}
    </Button>
  );
}
