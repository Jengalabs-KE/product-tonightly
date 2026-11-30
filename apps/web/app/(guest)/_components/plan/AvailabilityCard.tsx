"use client";

import { useState } from "react";
import { Button, Chip, ChipRow, Text, TimeRangeSlider } from "@tonightly/ui-web";
import { call } from "../../_lib/api";
import { errorText } from "../../_lib/errors";
import { formatDay, formatRange } from "../../_lib/format";
import { sliderScale } from "../../_lib/vote";
import type { Availability, Plan } from "../../_lib/types";
import type { Track } from "./PlanHome";

type Answer = Availability["answer"];

/** "Does Friday 7:30 – 10pm work for you?": works, a different time, or can't make it (docs/product/04 step 3). */
export function AvailabilityCard({
  planId,
  plan,
  mine,
  track,
  onSaved,
}: {
  planId: string;
  plan: Plan;
  mine: Availability | null;
  track: Track;
  onSaved: (a: Availability) => void;
}) {
  const win = plan.agreedWindow ?? plan.proposedWindow;
  const scale = win ? sliderScale(win) : null;
  const [picking, setPicking] = useState(false);
  const [range, setRange] = useState<[number, number]>(() => {
    if (!scale) return [0, 0];
    const r = mine?.answer === "other_time" ? mine.ranges[0] : null;
    return r ? [scale.fromIso(r.start), scale.fromIso(r.end)] : scale.value;
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!win || !scale) return null;
  if (plan.agreedWindow) {
    return (
      <section className="g-card" aria-labelledby="g-time-title">
        <Text variant="overline" color="primary" as="p">Time</Text>
        <Text variant="title-3" as="h2" id="g-time-title">{formatDay(win.start)} · {formatRange(win.start, win.end)} it is</Text>
        <Text variant="caption" color="muted" as="p" className="g-gap-xs">The time is agreed. Now pick the spot.</Text>
      </section>
    );
  }

  async function save(answer: Answer) {
    if (!scale) return;
    setBusy(true);
    setError(null);
    try {
      const body =
        answer === "other_time"
          ? { answer, ranges: [{ start: scale.toIso(range[0]), end: scale.toIso(range[1]) }] }
          : { answer };
      const r = await track(call("putAvailability", { params: { planId }, body }));
      onSaved(r.availability);
      setPicking(false);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  const answer = mine?.answer ?? null;
  const question = `Does ${formatDay(win.start)} ${formatRange(win.start, win.end)} work for you?`;

  return (
    <section className="g-card" aria-labelledby="g-time-title">
      <Text variant="overline" color="primary" as="p">Time</Text>
      <Text variant="title-3" as="h2" id="g-time-title">{question}</Text>
      <ChipRow label="Your answer">
        <Chip icon="check" selected={answer === "works"} disabled={busy} onClick={() => void save("works")}>Works for me</Chip>
        <Chip icon="clock" selected={answer === "other_time"} aria-expanded={picking} disabled={busy} onClick={() => setPicking((v) => !v)}>Different time</Chip>
        <Chip icon="calendar-x" selected={answer === "cant"} disabled={busy} onClick={() => void save("cant")}>Can&apos;t make it</Chip>
      </ChipRow>
      {answer === "other_time" && !picking && mine?.ranges[0] ? (
        <Text variant="caption" color="muted" as="p" className="g-gap-sm">
          You said {formatRange(mine.ranges[0].start, mine.ranges[0].end)} works.
        </Text>
      ) : null}
      {picking ? (
        <div className="g-gap-md">
          <TimeRangeSlider min={scale.min} max={scale.max} step={15} value={range} onChange={setRange} label="Times that work for you" format={scale.label} />
          <div className="g-gap-sm">
            <Button size="sm" loading={busy} onClick={() => void save("other_time")}>
              Save {scale.label(range[0])} – {scale.label(range[1])}
            </Button>
          </div>
        </div>
      ) : null}
      {error ? <p className="g-error" role="alert">{error}</p> : null}
    </section>
  );
}
