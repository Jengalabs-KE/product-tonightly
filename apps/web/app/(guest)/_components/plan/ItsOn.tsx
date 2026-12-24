"use client";

import { useEffect, useState } from "react";
import { AvatarStack, Button, Illustration, Mark, Notice, Text, TrustLabel } from "@tonightly/ui-web";
import { call } from "../../_lib/api";
import { formatRange, formatTime, formatWhen, planTitle } from "../../_lib/format";
import { icsFile } from "../../_lib/ics";
import { directionsUrl, pitchMeta } from "../../_lib/places";
import { art } from "./VoteCard";
import { browserStore, markSeen, seen } from "../../_lib/prompt";
import { comingOf, eventOffHeadline, eventStatusWord, isMadeUpVenueName, MADE_UP_VENUE, webLink, type ResponseOf, placeShutHeadline, placeShutNotice } from "@tonightly/contracts";
import type { Place } from "../../_lib/types";

type Event = ResponseOf<"getEvent">["event"];
import type { PlanData } from "./PlanHome";
import { loopResultOf } from "../../_lib/flow";
import { GetTheApp } from "./GetTheApp";

/** D16 and the plan card (E1): the decision, then where, when and who. */
export function ItsOn({ data, planId }: { data: PlanData; planId: string }) {
  const { plan, result, pitches } = data;
  const [place, setPlace] = useState<Place | null>(null);
  const [event, setEvent] = useState<Event | null>(null);
  const winner = result?.winningPitchId ? pitches.find((p) => p.id === result.winningPitchId) ?? null : null;
  const eventId = winner?.eventId ?? null;
  const placeId = winner?.placeId ?? event?.placeId ?? null;
  // The moon rises once per Plan in this browser (DESIGN-NOTES, motion); after that it just sits.
  const [rise] = useState(() => !!planId && !seen("moon", planId, browserStore()));

  useEffect(() => {
    if (rise) markSeen("moon", planId, browserStore());
  }, [rise, planId]);

  useEffect(() => {
    if (!eventId) return;
    let live = true;
    call("getEvent", { params: { eventId } }).then((r) => live && setEvent(r.event)).catch(() => undefined);
    return () => {
      live = false;
    };
  }, [eventId]);

  useEffect(() => {
    if (!placeId) return;
    let live = true;
    call("getPlace", { params: { placeId } }).then((r) => live && setPlace(r.place)).catch(() => undefined);
    return () => {
      live = false;
    };
  }, [placeId]);

  const organiser = plan.members.find((m) => m.role === "organiser")?.firstName ?? "The organiser";
  // An event keeps its own time; a place takes the Plan's window.
  const win = event ? { start: event.startsAt, end: event.endsAt ?? event.startsAt } : plan.agreedWindow ?? plan.proposedWindow;
  const going = plan.members.filter((m) => m.joinApproved && m.state === "in");
  const maybe = plan.members.filter((m) => m.joinApproved && m.state === "maybe").length;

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
  const changed = eventStatusWord(event?.status ?? winner.target?.eventStatus);
  const placeStatus = !winner.placeId || plan.status === "happened" ? null : winner.target?.placeStatus;
  const closed = placeShutNotice(name, placeStatus, organiser);
  const off = eventOffHeadline(event?.status ?? winner.target?.eventStatus) ?? placeShutHeadline(placeStatus);
  const goingCount = comingOf(plan).count;
  const runnerUps = result.runnerUpIds.map((id) => pitches.find((p) => p.id === id)?.target?.name).filter(Boolean) as string[];
  const loop = loopResultOf(plan);
  const loopReason = loop?.reason ?? null;
  const loopSecond = loop?.runnerUp?.name ?? null;
  const waitingConfirm = result.needsOrganiserConfirm && !result.organiserConfirmed;

  function addToCalendar() {
    if (!win) return;
    const text = icsFile({
      uid: planId,
      title: `${planTitle(plan.title, plan.occasion)} at ${name}`,
      start: win.start,
      end: win.end === win.start ? new Date(Date.parse(win.start) + 3 * 3_600_000).toISOString() : win.end,
      location: place?.address ?? event?.venueText ?? name,
      description: "Plan made with Plansy.",
    });
    const url = URL.createObjectURL(new Blob([text], { type: "text/calendar" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "plansy-plan.ics";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <>
      <section className="g-itson" aria-labelledby="g-itson-title">
        <div className={rise ? "g-moon g-moon-rise" : "g-moon"} aria-hidden><Mark size={88} dark label={null} /></div>
        <Text variant="overline" color="inherit" as="p" className="g-hero-soft">{off ?? (waitingConfirm ? "Nearly there" : "It's on")}</Text>
        <Text variant="display" color="inherit" as="h2" id="g-itson-title">{name}</Text>
        {win ? <Text variant="body-lg" color="inherit" as="p" className="g-hero-soft">{formatWhen(plan.planDate, win)}</Text> : null}
        {waitingConfirm ? (
          <Text variant="caption" color="inherit" as="p" className="g-gap-xs">Not everyone voted, so {organiser} confirms it first.</Text>
        ) : null}
      </section>

      {changed ? <Notice tone="warning" icon="warning">{changed}. The event page says so now. Check with {organiser} before you go.</Notice> : null}
      {closed ? <Notice tone="warning" icon="warning">{closed}</Notice> : null}
      {plan.status === "booking" ? (
        <Notice tone="dusk" icon="clock">The booking at {name} is being sorted. Ask {organiser} if you need to know more.</Notice>
      ) : plan.status === "booked" ? (
        <Notice tone="success" icon="check-circle">This plan is marked as booked at {name}. Ask {organiser} for the booking details.</Notice>
      ) : null}

      <section className="g-card g-night" aria-labelledby="g-night-title">
        <Illustration {...art(winner)} className="g-night-art" />
        <div className="g-night-body">
          <div className="g-row-between">
            <Text variant="title-2" as="h3" id="g-night-title">{name}</Text>
            {winner.target?.label ? <TrustLabel kind={winner.target.label} /> : null}
          </div>
          {isMadeUpVenueName(place?.name ?? name) ? <Text variant="label" as="p">{MADE_UP_VENUE}</Text> : null}
          <Text variant="caption" color="muted" as="p">{winner.target ? pitchMeta(winner.target) : null}</Text>
          {result.reasons.length ? (
            <ul className="g-why" aria-label="Why it won">
              {result.reasons.slice(0, 3).map((r) => <li key={r}>{r.charAt(0).toUpperCase() + r.slice(1)}</li>)}
            </ul>
          ) : null}
          {loopReason && !result.reasons.length ? <div data-testid="loop-reason"><Text variant="caption" color="text-2" as="p" className="g-gap-xs">{loopReason}</Text></div> : null}
          {result.tieMessage ? <Text variant="caption" color="muted" as="p" className="g-gap-xs">{result.tieMessage}</Text> : null}
          <dl className="g-facts">
            <div><dt>When</dt><dd>{win ? (win.end === win.start ? formatTime(win.start) : formatRange(win.start, win.end)) : "To be agreed"}</dd></div>
            <div><dt>Where</dt><dd>{place?.address ?? event?.venueText ?? "Address on the way"}</dd></div>
            <div><dt>Who</dt><dd className="g-row"><AvatarStack people={going.map((m) => ({ name: m.firstName ?? "Guest" }))} size={24} max={6} label={`${goingCount} going`} /> {goingCount} going{maybe ? ` · ${maybe} maybe` : ""}</dd></div>
          </dl>
          <div className="g-actions">
            {place ? (
              <a className="tn-btn tn-btn-sm" href={directionsUrl(place.location.lat, place.location.lng)} target="_blank" rel="noopener noreferrer">Directions</a>
            ) : null}
            {win ? <Button size="sm" variant="secondary" onClick={addToCalendar}>Add to calendar</Button> : null}
            {webLink(event?.ticketUrl) ? (
              <a className="tn-btn tn-btn-sm tn-btn-secondary" href={webLink(event?.ticketUrl)!} target="_blank" rel="noopener noreferrer">Get tickets</a>
            ) : null}
          </div>
          {plan.status === "locked" && !waitingConfirm ? (
            <Text variant="caption" color="text-2" as="p" className="g-gap-md">{place?.bookingNote ?? event?.bookingNote ?? `${organiser} sorts out the booking. You'll see it here.`}</Text>
          ) : null}
          {loopSecond && !runnerUps.length ? (
            <div data-testid="loop-runner-up"><Text variant="caption" color="muted" as="p" className="g-gap-md">{`Second best: ${loopSecond}`}</Text></div>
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
