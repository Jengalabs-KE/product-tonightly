"use client";
// Lock, Deciding and Decided (screens 29, 30), re-plan when nothing could win (32), and the plan
// card for the night (33). The organiser books on one page, /plans/<id>/booking (SelfBooking.tsx):
// this card only leads there, so a table asked for is always a table recorded.
import { useEffect, useState } from "react";
import Link from "next/link";
import { DECIDES_AT_CLOSE_LINE, eventOffHeadline, eventStatusWord, isMadeUpVenueName, MADE_UP_VENUE, skipsConfirm, type ResponseOf, placeShutHeadline, placeShutNotice } from "@tonightly/contracts";
import { ALL_GONE_LINE, allGoneText, comingOf, tableSizeOf } from "./lightContract";
import { Button, Text } from "@tonightly/ui-web/v2";
import { eventHref, placeHref } from "../lib/format";
import { errorText, useSession } from "../session/SessionProvider";
import { isPast, nightStage, stillOut } from "../lib/night";
import { ActionButton, Card, Disc, Heading, Icon, LinkButton, Notice, TillyBubble, buttonClass, buttonInner } from "./kit";
import { countWaits } from "./mainButton";
import type { PlanData } from "./usePlan";
import { isOpen, isShut, nobodyAnswered, organiserAlone, voteTimeUp, windowText } from "./words";

type Place = ResponseOf<"getPlace">["place"];

/** Members who are in by name, then anyone else (guests) as a number only. */
function whoIsIn(names: string[], going: number): string {
  const more = going - names.length;
  if (!names.length) return more > 0 ? `${more} going` : "Nobody has said they're in yet";
  return more > 0 ? `${names.join(", ")} and ${more} more` : names.join(", ");
}

/** `initial` starts the panel in a given state (tests and the screenshot script); pages never pass it. */
/** `main`: locking is the one filled button of the page. */
export function LockPanel({ data, main = true, onChange, initial }: { data: PlanData; main?: boolean; onChange: () => void; initial?: { deciding?: boolean } }) {
  const { api } = useSession();
  const { plan, pitches, totals } = data;
  const [deciding, setDeciding] = useState(initial?.deciding ?? false);
  const [error, setError] = useState<string | null>(null);
  if (!isOpen(plan.status)) return null;
  // Time is up and nothing can win: everyone reads why and what to do, and no lock is promised.
  if (plan.loop?.noWinner) {
    return (
      <section className="plw-card" aria-labelledby="lock-h">
        <Heading id="lock-h">No place can win yet</Heading>
        <Text variant="body" color="2" as="p" className="plw-card-note">{plan.loop.noWinner}</Text>
        <Text variant="body" color="2" as="p" className="plw-card-note">Nothing locks until a place can win.</Text>
      </section>
    );
  }
  if (plan.myRole !== "organiser") return null;
  const alone = organiserAlone(plan);
  const unheard = nobodyAnswered(plan);
  const waits = countWaits(data);
  const timeUp = voteTimeUp(plan);
  if (!pitches.length) {
    // Nothing to decide on yet: say what to do (F19). The pitch list has the button.
    if (!unheard && !timeUp) return null;
    return (
      <section className="plw-card" aria-labelledby="lock-h">
        <Heading id="lock-h">{alone ? "It's just you so far" : unheard ? "Nobody has answered yet" : "No place yet"}</Heading>
        <Text variant="body" color="2" as="p" className="plw-card-note">
          {alone ? `Add a place, then lock it. Or invite friends to ${plan.loop?.mode === "simple" ? "pick" : "pitch and vote"}.` : "Add a place, then lock it."}
        </Text>
      </section>
    );
  }

  // Every option removed or hidden: the API has nothing to lock on, so say that instead of offering it.
  if (allGoneText(plan, pitches)) {
    return (
      <section className="plw-card" aria-labelledby="lock-h">
        <Heading id="lock-h">Nothing to lock</Heading>
        <Text variant="body" color="2" as="p" className="plw-card-note">
          {plan.myState === "out" || plan.pitchAllowance.left <= 0 ? ALL_GONE_LINE : `${ALL_GONE_LINE} Add another, then lock it.`}
        </Text>
      </section>
    );
  }

  const lock = async () => {
    setDeciding(true);
    setError(null);
    try {
      await api.call("lockPlan", { params: { planId: plan.id } });
      // M8-10: on to the answer as soon as it is in. "It's on" settles in by itself (plan.css).
      onChange();
    } catch (e) {
      setError(errorText(e));
      setDeciding(false);
    }
  };
  return (
    <section className="plw-card" aria-labelledby="lock-h" aria-busy={deciding}>
      {deciding ? (
        <div className="plw-deciding" role="status">
          <span className="pl-pop pl-rise"><Disc icon="hourglass-medium" size={72} /></span>
          <Text variant="title-3" as="p">Deciding…</Text>
          <Text variant="footnote" color="muted" as="p">Counting votes and checking it fits everyone.</Text>
        </div>
      ) : (
        <>
          <Heading id="lock-h">Ready to decide?</Heading>
          <Text variant="body" color="2" as="p" className="plw-card-note">
            {plan.loop
              // The group loop: no quorum and no "everyone voted" lock; the organiser decides, or time does.
              ? `${totals?.voters ? `${totals.voters} ${totals.voters === 1 ? "person has" : "people have"} voted. ` : ""}Lock it now on the leading place whenever you're ready. ${skipsConfirm(plan.loop) ? DECIDES_AT_CLOSE_LINE : "If you don't, it locks on its own after the voting time ends."}`
              : alone
              ? "It's just you so far, so you can lock it whenever you're ready. Invite friends any time: once someone joins, half the group needs to vote first."
              : unheard
              ? "Nobody has answered yet, so you can lock it whenever you're ready. Once someone answers, half the group needs to vote first."
              : timeUp
              ? "The time to vote is over. Lock it when you're ready, then check the pick."
              : `${totals?.voters ? `${totals.voters} ${totals.voters === 1 ? "person has" : "people have"} voted. ` : ""}The plan locks on its own at the deadline, or when everyone has voted. You can lock it now once enough people have voted.`}
          </Text>
          {waits ? <Text variant="body" color="2" as="p" className="plw-card-note">{waits}</Text> : null}
          <div className="plw-row plw-card-body">
            <ActionButton kind={main ? "filled" : "tinted"} onClick={() => void lock()} icon="check">Lock it now</ActionButton>
          </div>
          {error ? <div className="plw-gap-top"><Notice tone="warning">{error}</Notice></div> : null}
        </>
      )}
    </section>
  );
}

/** `initial` gives the winner's place without the API (tests and the screenshot script); pages never pass it. */
/** `main`: the page's one filled button is in here (not while a seat is being kept for you). */
export function Decided({ data, main: here = true, onChange, initial, settle }: { data: PlanData; main?: boolean; onChange: () => void; initial?: { place?: Place }; settle?: boolean }) {
  const { api } = useSession();
  const { plan, result, pitches } = data;
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [place, setPlace] = useState<Place | null>(initial?.place ?? null);
  const [noPlace, setNoPlace] = useState(false);
  const winner = result?.winningPitchId ? pitches.find((p) => p.id === result.winningPitchId) ?? null : null;

  useEffect(() => {
    if (!winner?.placeId) return;
    let gone = false;
    api.call("getPlace", { params: { placeId: winner.placeId } }).then((r) => !gone && setPlace(r.place), () => !gone && setNoPlace(true));
    return () => { gone = true; };
  }, [api, winner?.placeId]);

  if (!result) return null;
  const organiser = plan.myRole === "organiser";
  const act = async (name: "confirmResult" | "pickOtherWinner" | "reopenPlan") => {
    setBusy(name);
    setError(null);
    try {
      if (name === "reopenPlan") await api.call("reopenPlan", { params: { planId: plan.id }, body: {} });
      else await api.call(name, { params: { planId: plan.id } });
      onChange();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(null);
    }
  };

  if (result.status !== "decided" || !winner) {
    return (
      <section className="plw-card plw-stack" aria-labelledby="nowin-h">
        <Heading id="nowin-h" variant="title-2">No winner this time</Heading>
        <TillyBubble>{result.help ?? result.summary ?? "Nothing on the list fits everyone. Pitch a few more spots and vote again."}</TillyBubble>
        {organiser ? <div><ActionButton onClick={() => void act("reopenPlan")} loading={busy === "reopenPlan"}>Open voting again</ActionButton></div> : <Text variant="body" color="muted" as="p">The organiser can open voting again.</Text>}
        {error ? <Notice tone="error">{error}</Notice> : null}
      </section>
    );
  }

  // The line that decided it is stored as the summary and again in the reasons: say it once.
  const reasons = result.reasons.filter((r) => r !== result.summary);
  const name = winner.target?.name ?? "The winner";
  const href = winner.placeId ? placeHref({ id: winner.placeId, name }) : winner.eventId ? eventHref({ id: winner.eventId, title: name }) : null;
  const coming = plan.members.filter((m) => m.joinApproved && m.state === "in");
  const maybe = plan.members.filter((m) => m.joinApproved && m.state === "maybe").length;
  // Members and guests who are in; only members are named.
  const going = comingOf(plan).count;
  const seats = tableSizeOf(plan);
  const changed = eventStatusWord(winner.target?.eventStatus);
  // The place's status comes with the pitch, so "It's on" never shows first; the place page may add it.
  const placeStatus = !winner.placeId || plan.status === "happened" ? null : winner.target?.placeStatus ?? place?.status;
  const closed = placeShutNotice(name, placeStatus, organiser ? undefined : plan.members.find((m) => m.role === "organiser")?.firstName ?? "the organiser");
  const off = eventOffHeadline(winner.target?.eventStatus) ?? placeShutHeadline(placeStatus);
  const runnersUp = result.runnerUpIds.map((id) => pitches.find((p) => p.id === id)).filter((p): p is NonNullable<typeof p> => !!p);
  const when = windowText(plan);
  // pt4: a real place in the friends' test is saved and planned, never booked.
  const noBooking = organiser ? place?.bookingNote ?? null : null;
  // The booking page is the organiser's: ask for the table and save the answer, or open the one saved.
  const booked = plan.status === "booking" || plan.status === "booked";
  const canBook = organiser && !!winner.placeId && (booked || (plan.status === "locked" && !noBooking));
  // A place we know is shut takes no table; one booked by hand can still be saved.
  const shut = isShut(place) || !!closed;
  // Nor does one whose start has passed: a plan that is still "locked" is on from its start only.
  const stage = nightStage({ ...plan, startsAt: winner.target?.startsAt });
  const over = stage === "over";
  const past = isPast(stage);
  const tonight = stillOut(stage);
  const bookingLink = !canBook ? null : booked ? "See the booking" : shut || past || tonight ? "Booked it? Save it here" : "Book the table";
  // One filled button here. While the night is on, until 6am: "Open the night", for everybody. Before that "Book the
  // table" when it shows, else on the day the night page, else the way there. From 6am "Square up". An event or a
  // place that is off has none.
  const bookIsMain = bookingLink === "Book the table";
  const main = !here ? null : tonight ? "night" : bookIsMain ? "book" : over ? "square" : stage === "day" ? "night" : off ? null : "way";

  return (
    <div className="plw-sections">
      <section className={settle ? "plw-itson plw-settle" : "plw-itson"} aria-labelledby="itson-h">
        <div className="plw-itson-head">
          {off ? null : <span className="pl-pop pl-rise"><Disc icon="check" tone="success" size={64} /></span>}
          <p className={off ? "plw-itson-kicker plw-itson-off t-headline" : "plw-itson-kicker t-display"}>{off ?? (past ? "It was on" : "It's on")}</p>
          <Heading id="itson-h" variant="title-1">{href ? <Link href={href} className="plw-titlelink">{name}</Link> : name}</Heading>
          {isMadeUpVenueName(place?.name ?? name) ? <Text variant="label" as="p">{MADE_UP_VENUE}</Text> : null}
          <Text variant="body" color="2" as="p">{when} · {going} {past ? "in" : "coming"}{maybe ? ` · ${maybe} maybe` : ""}</Text>
          {/* Up here, so that nothing that loads later moves it. */}
          {tonight || stage === "day" ? <div className="plw-gap-top"><LinkButton href={`/night/${plan.id}`} kind={main === "night" ? "filled" : "tinted"} size="sm">Open the night</LinkButton></div> : null}
        </div>
        {changed ? <Notice tone="warning"><b>{changed}.</b> The event page says so now. Check with the organiser before you go.</Notice> : null}
        {closed ? <Notice tone="warning">{closed}</Notice> : null}
        {result.summary ? <TillyBubble>{result.summary}</TillyBubble> : null}
        {reasons.length ? (
          <ul className="plw-reasons" aria-label="Why it won">
            {reasons.map((r) => <li key={r} className="t-body"><Icon name="check" size={18} /><span>{r.charAt(0).toUpperCase() + r.slice(1)}</span></li>)}
          </ul>
        ) : null}
        {result.tieMessage ? (
          <Notice tone="dusk">
            {result.tieMessage}
            {organiser && result.canPickOther ? <div><Button kind="plain" onClick={() => void act("pickOtherWinner")} disabled={!!busy}>Pick the other one</Button></div> : null}
          </Notice>
        ) : null}
        {result.needsOrganiserConfirm && !result.organiserConfirmed ? (
          organiser ? (
            <Notice tone="warning">
              Not everyone voted before the deadline. Happy with this choice?
              <div className="plw-gap-top"><ActionButton kind="tinted" size="sm" onClick={() => void act("confirmResult")} loading={busy === "confirmResult"}>Confirm it</ActionButton></div>
            </Notice>
          ) : (
            <Notice tone="dusk">Not everyone voted, so the organiser is confirming this choice.</Notice>
          )
        ) : null}
        {error ? <Notice tone="error">{error}</Notice> : null}
      </section>

      <Card id="night" title="The plan for the night">
        {/* First: the address comes later, and can take a line more. */}
        <div className="plw-row plw-gap-top">
          {place ? <LinkButton href={`https://www.openstreetmap.org/directions?to=${place.location.lat}%2C${place.location.lng}`} kind={main === "way" ? "filled" : "tinted"} size="sm" icon="map-pin" external aria-label={`Directions to ${place.name} (opens a map in a new tab)`}>Directions</LinkButton> : winner.placeId && !noPlace ? (
            // Its room until the place is read, so that "Square up" keeps its own.
            <span className={buttonClass({ size: "sm", kind: "tinted" }, "plw-linkbtn")} style={{ visibility: "hidden" }} aria-hidden data-testid="directions-room">{buttonInner("Directions", { size: "sm", icon: "map-pin" })}</span>
          ) : null}
          <LinkButton href={`/night/${plan.id}/square-up`} kind={main === "square" ? "filled" : "tinted"} size="sm">Square up</LinkButton>
        </div>
        <dl className="plw-facts t-body">
          <div><dt>Where</dt><dd>{href ? <Link href={href}>{name}</Link> : name}{place?.address ? `, ${place.address}` : ""}</dd></div>
          <div><dt>When</dt><dd>{when}</dd></div>
          <div><dt>Who</dt><dd>{whoIsIn(coming.map((m) => m.firstName ?? "Guest"), going)}{maybe ? ` · ${maybe} maybe` : ""}</dd></div>
        </dl>
        {noBooking ? <Notice tone="dusk">{noBooking}</Notice> : null}
        {bookingLink ? (
          <div className="plw-stack plw-gap-top">
            {bookIsMain ? <Text variant="footnote" color="muted" as="p">Ask them for a table for {seats}, {when}. Plansy has not messaged them.</Text> : null}
            <div className="plw-row">
              <LinkButton href={`/plans/${plan.id}/booking`} kind={main === "book" ? "filled" : "tinted"} size="sm">{bookingLink}</LinkButton>
            </div>
          </div>
        ) : null}
      </Card>

      {runnersUp.length ? (
        <Card id="runners" title="Runners-up" note="In case the first choice is full.">
          <ul className="plw-plain-list">
            {runnersUp.map((p) => <li key={p.id} className="t-label">{p.target?.name ?? "A pitch"}</li>)}
          </ul>
        </Card>
      ) : null}
    </div>
  );
}
