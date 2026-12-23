"use client";
// The organiser's self-booking screen (plan/12 section 3, screens 31 and 31b). They book the table
// themselves, by message, call or walk-in, and record it here. Then "Did <place> say yes?" with
// the answers the API takes: Yes, No, Another time. Plansy sends nothing to the venue.
// After a hand-off (a person on the desk, or a new organiser) it says so, in the API's own words.
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Text } from "@tonightly/ui-web/v2";
import type { SelfRoute } from "@tonightly/contracts";
import { API_URL } from "../lib/config";
import { CITY_TZ, cityParts } from "../lib/format";
import { cityDate, wallToIso } from "../lib/time";
import { errorText, useSession } from "../session/SessionProvider";
import { ActionButton, Card, ErrorState, Heading, Notice, TextField, Toggle } from "./kit";
import { PageShape } from "./PageShape";
import type { callSelf as CallSelf } from "./selfBookingCalls";
import { phaseOf, type SelfBooking } from "./selfBookingPhase";
import { planTitle, type Plan } from "./words";

// Loaded on the first call, not with the page: it keeps the first screen under its limit.
const callSelf: typeof CallSelf = async (...args) => (await import("./selfBookingCalls")).callSelf(...args);

export type SelfBookingInitial = { plan: Plan; placeId: string | null; placeName: string | null; booking: SelfBooking | null; error?: string };

const hhmm = (iso: string) => {
  const p = cityParts(new Date(iso), CITY_TZ);
  return `${String(p.hh).padStart(2, "0")}:${String(p.mm).padStart(2, "0")}`;
};
const minutesOf = (t: string) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(t);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};
const whenText = (iso: string) => new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true, timeZone: CITY_TZ }).format(new Date(iso));

const ROUTES: Array<{ route: SelfRoute; label: string; icon: "chat-circle-text" | "device-mobile" | "map-pin" }> = [
  { route: "message", label: "Message the venue", icon: "chat-circle-text" },
  { route: "call", label: "Call the venue", icon: "device-mobile" },
  { route: "walk_in", label: "Walk in", icon: "map-pin" },
];

/** The first table time to suggest: the agreed time, else the start of the asked-for window. */
export const suggestedSlot = (plan: Pick<Plan, "agreedWindow" | "proposedWindow">): string | null => plan.agreedWindow?.start ?? plan.proposedWindow?.start ?? null;

/** `initial` starts the screen without the API (tests); the page never passes it. */
export function SelfBookingScreen({ planId, initial }: { planId: string; initial?: SelfBookingInitial }) {
  const { api, getToken, state } = useSession();
  const [plan, setPlan] = useState<Plan | null>(initial?.plan ?? null);
  const [place, setPlace] = useState<{ id: string | null; name: string | null }>({ id: initial?.placeId ?? null, name: initial?.placeName ?? null });
  const [booking, setBooking] = useState<SelfBooking | null>(initial?.booking ?? null);
  const [failed, setFailed] = useState(false);
  const [err, setErr] = useState<string | null>(initial?.error ?? null);
  const [busy, setBusy] = useState(false);
  const [time, setTime] = useState("");
  const [size, setSize] = useState("");
  const [name, setName] = useState("");
  const [saidYes, setSaidYes] = useState(false);
  const [later, setLater] = useState(false);
  const [laterTime, setLaterTime] = useState("");

  const caller = useCallback(() => ({ getToken, baseUrl: API_URL }), [getToken]);

  const load = useCallback(async () => {
    try {
      const [p, b] = await Promise.all([api.call("getPlan", { params: { planId } }), callSelf(caller(), "planBooking", { params: { planId } })]);
      const [pitches, result] = await Promise.all([api.call("listPitches", { params: { planId } }), api.call("getResult", { params: { planId } }).catch(() => null)]);
      const live = b.booking;
      const pitch = pitches.pitches.find((x) => x.id === result?.result.winningPitchId) ?? (live ? pitches.pitches.find((x) => x.placeId === live.placeId) : undefined);
      setPlan(p.plan);
      setBooking(live);
      setPlace({ id: live?.placeId ?? pitch?.placeId ?? null, name: pitch?.target?.name ?? null });
      const slot = live?.slot ?? suggestedSlot(p.plan);
      if (slot) setTime((t) => t || hhmm(slot));
      // Not `tableSizeOf`: importing it here makes this page heavier.
      const size0 = p.plan.coming?.count ?? p.plan.members.filter((m) => m.joinApproved && m.state === "in").length;
      setSize((s) => s || String(Math.min(40, Math.max(1, size0))));
      setName((n) => n || p.plan.members.find((m) => m.userId === (state.me?.id ?? ""))?.firstName || "");
    } catch (e) {
      setFailed(true);
      setErr(errorText(e));
    }
  }, [api, caller, planId, state.me?.id]);

  useEffect(() => {
    // load sets state only after the network answers.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!initial) void load();
  }, [initial, load]);

  if (failed && !plan) return <div className="plw-page plw-narrow"><ErrorState kind="broke" onAction={() => location.reload()} /></div>;
  if (!plan) return <PageShape label="Loading" blocks={[64, 420]} className="plw-page plw-narrow" />;

  const venue = place.name ?? "the venue";
  const phase = phaseOf(plan.status, booking);
  const from = booking?.slot ?? suggestedSlot(plan);
  const day = from ? cityDate(new Date(from)) : plan.planDate;
  const slotFor = (t: string) => { const m = minutesOf(t); return m === null || !day ? null : wallToIso(day, m); };

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setErr(null);
    try {
      await fn();
      await load();
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const record = (route: SelfRoute) => run(async () => {
    const slot = slotFor(time);
    const partySize = Math.round(Number(size));
    if (!place.id) throw new Error("Lock a place first.");
    if (!slot) throw new Error("Add the table time.");
    if (!Number.isInteger(partySize) || partySize < 1 || partySize > 40) throw new Error("Add how many.");
    await callSelf(caller(), "recordSelfBooking", { params: { planId }, body: { route, placeId: place.id, slot, partySize, ...(name.trim() ? { tableName: name.trim() } : {}), saidYes: route === "walk_in" ? true : saidYes } });
  });

  const answer = (body: { answer: "yes" } | { answer: "no" } | { answer: "another_time"; slot: string }) => run(async () => {
    if (!booking) return;
    await callSelf(caller(), "answerSelfBooking", { params: { planId, bookingId: booking.id }, body });
    setLater(false);
  });

  const laterSlot = slotFor(laterTime);
  const handoff = booking?.handoff ?? null;
  const told = () => run(async () => {
    if (booking) await callSelf(caller(), "tellNameChange", { params: { planId, bookingId: booking.id } });
  });
  return (
    <div className="plw-page plw-narrow">
      <div className="plw-pad">
        <Link href={`/plans/${plan.id}`} className="plw-back t-label">← {planTitle(plan)}</Link>
        <Heading level={1} variant="large-title">{phase === "ask" ? `Did ${venue} say yes?` : "Booking"}</Heading>
      </div>
      {err ? <Notice tone="error">{err}</Notice> : null}

      {handoff ? (
        <>
          <Notice>{handoff.line}</Notice>
          {handoff.nameChange ? (
            <Card id="name-change" title={`Tell ${venue} it's ${handoff.nameChange.name} now`} note="Plansy sends nothing. Send them this, or say it on a call.">
              <div className="plw-stack">
                <Text variant="body" as="p">{handoff.nameChange.messageToSend}</Text>
                <ActionButton full kind="tinted" loading={busy} onClick={() => void told()}>I&apos;ve told them</ActionButton>
              </div>
            </Card>
          ) : null}
        </>
      ) : null}

      {phase === "start" ? (
        <Card id="start" title={venue === "the venue" ? "Book the table yourself" : `Book ${venue} yourself`} note="Plansy sends nothing. You book it, then tell us here.">
          <div className="plw-stack">
            <TextField label="Table time" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
            <TextField label="How many" inputMode="numeric" value={size} onChange={(e) => setSize(e.target.value.replace(/\D/g, ""))} maxLength={2} />
            <TextField label="Name for the table" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
            <Toggle checked={saidYes} onChange={setSaidYes} label="They already said yes" />
            {ROUTES.map((r) => (
              <ActionButton key={r.route} icon={r.icon} full kind={r.route === "walk_in" ? "tinted" : "filled"} loading={busy} onClick={() => void record(r.route)}>{r.label}</ActionButton>
            ))}
          </div>
        </Card>
      ) : null}

      {phase === "ask" && booking ? (
        <Card id="ask" title={`${venue}, ${whenText(booking.slot)}`} note={`${booking.partySize} people. Ref ${booking.code}.`}>
          <div className="plw-stack">
            <ActionButton full loading={busy} onClick={() => void answer({ answer: "yes" })}>Yes</ActionButton>
            <ActionButton full kind="tinted" loading={busy} onClick={() => void answer({ answer: "no" })}>No</ActionButton>
            {later ? (
              <>
                <TextField label="New time" type="time" value={laterTime} onChange={(e) => setLaterTime(e.target.value)} />
                <ActionButton full kind="tinted" disabled={!laterSlot} loading={busy} onClick={() => laterSlot && void answer({ answer: "another_time", slot: laterSlot })}>Confirm this time</ActionButton>
              </>
            ) : (
              <ActionButton full kind="tinted" onClick={() => setLater(true)}>Another time</ActionButton>
            )}
          </div>
        </Card>
      ) : null}

      {phase === "waiting_ok" || phase === "done" ? (
        booking ? (
          <Card id="state" title={booking.label} note={`${venue}, ${whenText(booking.confirmedSlot ?? booking.slot)}. ${booking.partySize} people. Ref ${booking.code}.`}>
            {phase === "waiting_ok" && !handoff?.withDesk ? <Text variant="body" color="2" as="p">This one is outside your limits and waits for your OK.</Text> : null}
          </Card>
        ) : null
      ) : null}

      {phase === "none" ? <Notice>There is nothing to book yet. Lock a place first.</Notice> : null}
    </div>
  );
}
