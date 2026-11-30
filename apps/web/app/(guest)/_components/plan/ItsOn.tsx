"use client";

import { useEffect, useState } from "react";
import { AvatarStack, Button, Illustration, Mark, Notice, Text, TrustLabel } from "@tonightly/ui-web";
import { call } from "../../_lib/api";
import { formatRange, formatWhen, planTitle } from "../../_lib/format";
import { icsFile } from "../../_lib/ics";
import { artFor, artVariant, directionsUrl, placeMeta } from "../../_lib/places";
import type { Place } from "../../_lib/types";
import type { PlanData } from "./PlanHome";
import { GetTheApp } from "./GetTheApp";

/** D16 and the plan card (E1): the decision, then where, when and who. */
export function ItsOn({ data, planId }: { data: PlanData; planId: string }) {
  const { plan, result, pitches } = data;
  const [place, setPlace] = useState<Place | null>(null);
  const winner = result?.winningPitchId ? pitches.find((p) => p.id === result.winningPitchId) ?? null : null;
  const placeId = winner?.placeId ?? null;

  useEffect(() => {
    if (!placeId) return;
    let live = true;
    call("getPlace", { params: { placeId } }).then((r) => live && setPlace(r.place)).catch(() => undefined);
    return () => {
      live = false;
    };
  }, [placeId]);

  const organiser = plan.members.find((m) => m.role === "organiser")?.firstName ?? "The organiser";
  const win = plan.agreedWindow ?? plan.proposedWindow;
  const going = plan.members.filter((m) => m.joinApproved && m.state !== "out");

  if (data.resultFailed) {
    return (
      <section className="g-card" role="status">
        <Text variant="title-3" as="h2">The vote is in</Text>
        <Text as="p" color="text-2" className="g-gap-xs">We can&apos;t load the result right now. We&apos;ll keep trying.</Text>
      </section>
    );
  }
  if (!result || result.status !== "decided" || !winner) {
    return (
      <section className="g-card" role="status">
        <Text variant="title-3" as="h2">Voting has closed</Text>
        <Text as="p" color="text-2" className="g-gap-xs">
          {result?.summary ?? result?.help ?? `Nothing could win this time. ${organiser} can open the vote again.`}
        </Text>
      </section>
    );
  }

  const name = winner.target?.name ?? "The winning spot";
  const runnerUps = result.runnerUpIds.map((id) => pitches.find((p) => p.id === id)?.target?.name).filter(Boolean) as string[];
  const waitingConfirm = result.needsOrganiserConfirm && !result.organiserConfirmed;

  function addToCalendar() {
    if (!win) return;
    const text = icsFile({
      uid: planId,
      title: `${planTitle(plan.title, plan.occasion)} at ${name}`,
      start: win.start,
      end: win.end,
      location: place?.address ?? name,
      description: "Plan made with Tonightly.",
    });
    const url = URL.createObjectURL(new Blob([text], { type: "text/calendar" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "tonightly-plan.ics";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <>
      <section className="g-itson" aria-labelledby="g-itson-title">
        <div className="g-moon" aria-hidden><Mark size={88} disc="#C7B4FF" discOpacity={0.24} label={null} /></div>
        <Text variant="overline" color="inherit" as="p" className="g-hero-soft">{waitingConfirm ? "Nearly there" : "It's on"}</Text>
        <Text variant="display" color="inherit" as="h2" id="g-itson-title">{name}</Text>
        {win ? <Text variant="body-lg" color="inherit" as="p" className="g-hero-soft">{formatWhen(plan.planDate, win)}</Text> : null}
        {waitingConfirm ? (
          <Text variant="caption" color="inherit" as="p" className="g-gap-xs">Not everyone voted, so {organiser} confirms it first.</Text>
        ) : null}
      </section>

      {plan.status === "booking" ? (
        <Notice tone="dusk" icon="clock">Tilly is asking {name} for a table. You&apos;ll see it here when they answer.</Notice>
      ) : plan.status === "booked" ? (
        <Notice tone="success" icon="check-circle">Booked. The table at {name} is confirmed.</Notice>
      ) : null}

      <section className="g-card g-night" aria-labelledby="g-night-title">
        <Illustration kind={artFor(winner.target?.category)} variant={artVariant(name)} className="g-night-art" label={undefined} />
        <div className="g-night-body">
          <div className="g-row-between">
            <Text variant="title-2" as="h3" id="g-night-title">{name}</Text>
            {winner.target?.label ? <TrustLabel kind={winner.target.label} /> : null}
          </div>
          <Text variant="caption" color="muted" as="p">{winner.target ? placeMeta(winner.target) : null}</Text>
          {result.reasons.length ? (
            <ul className="g-why" aria-label="Why it won">
              {result.reasons.slice(0, 3).map((r) => <li key={r}>{r.charAt(0).toUpperCase() + r.slice(1)}</li>)}
            </ul>
          ) : null}
          {result.tieMessage ? <Text variant="caption" color="muted" as="p" className="g-gap-xs">{result.tieMessage}</Text> : null}
          <dl className="g-facts">
            <div><dt>When</dt><dd>{win ? formatRange(win.start, win.end) : "To be agreed"}</dd></div>
            <div><dt>Where</dt><dd>{place?.address ?? "Address on the way"}</dd></div>
            <div><dt>Who</dt><dd className="g-row"><AvatarStack people={going.map((m) => ({ name: m.firstName ?? "Guest" }))} size={24} max={6} label={`${going.length} going`} /> {going.length} going</dd></div>
          </dl>
          <div className="g-actions">
            {place ? (
              <a className="tn-btn tn-btn-sm" href={directionsUrl(place.location.lat, place.location.lng)} target="_blank" rel="noopener noreferrer">Directions</a>
            ) : null}
            {win ? <Button size="sm" variant="secondary" onClick={addToCalendar}>Add to calendar</Button> : null}
          </div>
          {plan.status === "locked" && !waitingConfirm ? (
            <Text variant="caption" color="text-2" as="p" className="g-gap-md">{organiser} sorts out the booking. You&apos;ll see it here.</Text>
          ) : null}
          {runnerUps.length ? (
            <Text variant="caption" color="muted" as="p" className="g-gap-md">Also in the running: {runnerUps.join(", ")}</Text>
          ) : null}
          {place?.credits.length ? (
            <Text variant="caption" color="muted" as="p" className="g-gap-xs">Place info: {place.credits.map((c) => c.attribution ?? c.source).join(", ")}</Text>
          ) : null}
        </div>
      </section>
      <GetTheApp planId={planId} />
    </>
  );
}
