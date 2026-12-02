/**
 * Booking (screen 31) and re-plan (screen 32). Calm and exact: numbers first, every detail on the
 * sheet before the tap, what can be undone, no jokes (brand voice for booking and money).
 *
 * Routes (plan/03 8.1): Tilly asks a venue that opted in on WhatsApp; otherwise the organiser
 * messages them from their own WhatsApp (pre-written) or calls with a script, then taps how it went.
 */
import { Badge, Button, Card, Chip, ChipRow, Illustration, Mark, Notice, Sheet, Text, TextField, TillyBubble, TrackerSteps, formatClock, useTheme, type TrackerStep } from "@tonightly/ui-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Linking, Share, View } from "react-native";
import { messageFor } from "@/src/shell/api";
import { Screen } from "@/src/shell/Screen";
import { useAnalytics, useApi, useSession } from "@/src/shell/Shell";
import { artFor } from "../logic/huddle";
import { callScript, selfRequest, tillyRequest, timesInWindow, whatsappToUrl, type BookingDetails } from "../logic/invite";
import { dayOf, dayText, isoAt, minutesOf, windowText } from "../logic/time";
import type { Pitch, Place } from "../logic/types";
import { REPLAN, WAITING, currentBooking, type Booking, type BookingRoute, type PreviewOutcome, type LocalBookings } from "../data/booking";
import { useBooking, useBookings } from "../data/bookingPort";
import { useDeskBooking } from "../data/deskPort";
import { bookingWords } from "../logic/copy";
import { holdConfirmBy } from "../logic/loop";
import { cardsFor } from "../logic/cards";
import { PlanCard } from "../ui/cards";
import { usePlan, type PlanBundle, type UsePlan } from "../data/usePlan";
import { CantMakeIt, PlanFrame, PlanHeader, Row, SectionLabel, Stepper, useBack } from "../ui/parts";
import { planTitle } from "./Plans";

export function PlanBookingScreen() {
  const { planId, self, pitch } = useLocalSearchParams<{ planId: string; self?: string; pitch?: string }>();
  const q = usePlan(planId);
  return (
    <PlanFrame q={q} back={`/plan/${planId}/result`} title="Booking" testID="plan-booking">
      {(d) => <BookingScreen q={q} d={d} self={self === "1"} pitchId={pitch ?? null} />}
    </PlanFrame>
  );
}

function clock(m: number): string {
  return formatClock(m);
}

function BookingScreen({ q, d, self, pitchId }: { q: UsePlan; d: PlanBundle; self: boolean; pitchId: string | null }) {
  const api = useApi();
  const port = useBookings();
  const stored = useBooking(d.plan.id);
  const winnerId = d.result?.winningPitchId ?? null;
  // After a re-vote, a booking that ended before this decision is history: book the new winner.
  const booking = currentBooking(stored, d.result?.lockedAt);
  const back = useBack(`/plan/${d.plan.id}/result`);
  const [target, setTarget] = useState<string | null>(pitchId);
  const [fresh, setFresh] = useState(false);
  const [selfMode, setSelfMode] = useState(self);
  const plan = d.plan;
  const pitch = d.pitches.find((p) => p.id === (target ?? booking?.pitchId ?? winnerId)) ?? null;
  const [loaded, setLoaded] = useState<{ id: string; place: Place | null } | null>(null);
  useEffect(() => {
    if (!pitch?.placeId) return;
    const id = pitch.placeId;
    api.call("getPlace", { params: { placeId: id } }).then((r) => setLoaded({ id, place: r.place })).catch(() => setLoaded({ id, place: null }));
  }, [api, pitch?.placeId]);
  const place: Place | null | undefined = !pitch?.placeId ? null : loaded?.id === pitch.placeId ? loaded.place : undefined;

  const sub = `${planTitle(plan)} · ${pitch?.target?.name ?? "Booking"}`;
  const view = useDeskBooking(plan.id);
  if (view && !booking) return <DeskStatus q={q} d={d} view={view} sub={sub} back={back} />;
  if (booking === undefined || place === undefined) {
    return (
      <Screen testID="plan-booking">
        <PlanHeader title="Booking" sub={sub} onBack={back} />
        <Text variant="body" color="muted">Loading…</Text>
      </Screen>
    );
  }
  if (!pitch) {
    return (
      <Screen testID="plan-booking">
        <PlanHeader title="Booking" sub={sub} onBack={back} />
        <Notice tone="plain">There's nothing to book yet. The plan books once the Huddle has a winner.</Notice>
        <CantMakeIt plan={d.plan} onChanged={() => void q.refresh()} />
      </Screen>
    );
  }
  const showForm = !booking || fresh || (booking.pitchId !== pitch.id && REPLAN.includes(booking.state));
  if (showForm) {
    return <BeforeIBook q={q} d={d} pitch={pitch} place={place} self={selfMode} onSent={() => { setFresh(false); setTarget(null); }} sub={sub} />;
  }
  return (
    <Tracker q={q} d={d} booking={booking} pitch={pitch} place={place} sub={sub} preview={!port.live && (port as LocalBookings).testMode ? (port as LocalBookings).preview : null}
      onRebook={(pid, own) => { setTarget(pid); setSelfMode(own); setFresh(true); }} />
  );
}

/** A booking the desk or the agent holds (G4, G8): its state in plain words, and what to do next. */
function DeskStatus({ q, d, view, sub, back }: { q: UsePlan; d: PlanBundle; view: NonNullable<ReturnType<typeof useDeskBooking>>; sub: string; back: () => void }) {
  const router = useRouter();
  const [now] = useState(() => Date.now());
  const plan = d.plan;
  const words = bookingWords({ state: view.state, venue: view.venue, confirmBy: holdConfirmBy(plan), slot: view.slot, holdLimit: view.holdLimit, label: view.label });
  const cards = cardsFor({ plan, now, iOrganise: plan.myRole === "organiser", me: { state: plan.myState }, pitches: d.pitches, totals: d.totals, result: d.result, availability: d.availability, booking: view, venue: view.venue })
    .filter((c) => ["table_lost", "released_by_check", "cant_reach", "hold_limit", "hold_unanswered", "next_place", "money_asked", "confirm_needed", "agent_active", "did_they_say_yes", "no_show", "released"].includes(c.kind));
  const can = new Set(["next_place", "self_route", "walk_ins", "call_script", "take_over", "keep_table"] as const);
  return (
    <Screen testID="plan-booking">
      <PlanHeader title="Booking" sub={sub} onBack={back} />
      <Notice tone={words.tone === "plain" ? "plain" : words.tone} icon="seal-check"><Text variant="label" testID="desk-status">{words.title}</Text>{` ${words.line}`}</Notice>
      {view.code ? <Text variant="caption" color="muted" style={{ marginTop: 6 }}>{`Reference ${view.code}`}</Text> : null}
      <View style={{ gap: 10, marginTop: 12 }}>
        {cards.map((c) => <PlanCard key={c.kind} card={c} can={can} onAction={(a) => router.push((a === "next_place" ? `/plan/${plan.id}/result` : `/plan/${plan.id}/booking?self=1`) as never)} />)}
      </View>
      <CantMakeIt plan={plan} onChanged={() => void q.refresh()} />
    </Screen>
  );
}

/** The booking sheet: exact details, the route, and the one tap (plan/03 8.1). */
function BeforeIBook({ q, d, pitch, place, self, onSent, sub }: { q: UsePlan; d: PlanBundle; pitch: Pitch; place: Place | null; self: boolean; onSent: () => void; sub: string }) {
  const port = useBookings();
  const analytics = useAnalytics();
  const s = useSession();
  const c = useTheme().colors;
  const back = useBack(`/plan/${d.plan.id}/result`);
  const plan = d.plan;
  const day = plan.planDate ?? "";
  const window = plan.agreedWindow ?? plan.proposedWindow;
  const going = plan.members.filter((m) => m.state === "in" || m.state === "maybe");
  const me = s.status === "signedIn" ? s.user : null;
  const times = useMemo(() => timesInWindow(window, day, 20 * 60), [window, day]);
  const defaultTime = times.includes(20 * 60) ? 20 * 60 : times[Math.min(1, times.length - 1)]!;
  const [time, setTime] = useState(defaultTime);
  const [size, setSize] = useState(Math.max(1, going.length));
  const [name, setName] = useState(me?.firstName ?? going.find((m) => m.userId === q.myId)?.firstName ?? "");
  const [notes, setNotes] = useState("");
  const [optIn, setOptIn] = useState<{ id: string; yes: boolean } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [opened, setOpened] = useState(false);
  const iOrganise = plan.myRole === "organiser";
  useEffect(() => {
    if (!place) return;
    const id = place.id;
    port.venueOptedIn(id).then((yes) => setOptIn({ id, yes })).catch(() => setOptIn({ id, yes: false }));
  }, [port, place]);
  const optedIn = !!place && optIn?.id === place.id && optIn.yes;
  // Wait for the venue's opt-in answer, so the route never flips under the organiser's thumb.
  const routeKnown = !place || optIn?.id === place.id;

  const venue = pitch.target?.name ?? place?.name ?? "the venue";
  const details: BookingDetails = { venue, planDate: day, time, window, partySize: size, name: name.trim(), notes };
  const twoHours = 2 * 3600_000;
  const tooSoon = day ? Date.parse(isoAt(day, time)) - now < twoHours : true;
  // Tilly's WhatsApp route only for venues that opted in, and only 2 hours or more before the booking
  // time (plan/03 8.1). Inside 2 hours: call first (then their WhatsApp if there's no phone).
  const route: BookingRoute | "none" = !place ? "none"
    : !self && place.whatsapp && optedIn && !tooSoon ? "whatsapp"
    : tooSoon && place.phone ? "call_self"
    : place.whatsapp ? "self_whatsapp"
    : place.phone ? "call_self" : "none";
  // "Too close for me to ask" only where Tilly would otherwise have asked.
  const why: "self" | "soon" | "not_joined" | "phone_only" = self ? "self" : tooSoon && optedIn ? "soon" : place?.whatsapp ? "not_joined" : "phone_only";
  const phoneOnly = !port.live && !(port as LocalBookings).testMode;
  const ready = details.name.length > 0 && size > 0;

  const send = async () => {
    setBusy(true);
    setErr(null);
    try {
      // Checked again at the tap: the sheet may have stayed open past the 2-hour line.
      if (Date.parse(isoAt(day, time)) - Date.now() < twoHours) {
        // The sheet moves to the call route with its own words.
        setNow(Date.now());
        return;
      }
      await port.send(plan.id, pitch.id, details, d.result?.lockedAt ?? null);
      onSent();
    } catch (e) {
      setErr(e instanceof Error ? e.message : messageFor(e));
    } finally {
      setBusy(false);
    }
  };
  const own = async (outcome: "yes" | "no") => {
    if (route !== "self_whatsapp" && route !== "call_self") return;
    setBusy(true);
    try {
      await port.recordOwn(plan.id, pitch.id, details, route, outcome, d.result?.lockedAt ?? null);
      onSent();
    } catch (e) {
      setErr(e instanceof Error ? e.message : messageFor(e));
    } finally {
      setBusy(false);
    }
  };
  const openWhatsApp = async () => {
    if (!place?.whatsapp) return;
    setOpened(true);
    await Linking.openURL(whatsappToUrl(place.whatsapp, selfRequest(details))).catch(() => setErr("WhatsApp didn't open on this phone."));
  };
  const call = async () => {
    if (!place?.phone) return;
    analytics.track("outbound_link_tapped", { kind: "phone_call" }, { placeId: place.id, planId: plan.id });
    setOpened(true);
    await Linking.openURL(`tel:${place.phone.replace(/[^+0-9]/g, "")}`).catch(() => setErr("This phone can't make calls."));
  };

  if (!routeKnown) {
    return (
      <Screen testID="plan-booking">
        <PlanHeader title="Booking" sub={sub} onBack={back} />
        <Text variant="body" color="muted">Checking how {venue} takes bookings…</Text>
      </Screen>
    );
  }

  if (!iOrganise) {
    return (
      <Screen testID="plan-booking">
        <PlanHeader title="Booking" sub={sub} onBack={back} />
        <Notice tone="plain">The organiser books the table. You'll see it here as soon as it's sent.</Notice>
        <CantMakeIt plan={plan} onChanged={() => void q.refresh()} />
      </Screen>
    );
  }

  const bottom = route === "whatsapp" ? (
    <View style={{ flexDirection: "row", gap: 8 }}>
      <Button variant="ghost" onPress={back}>Not now</Button>
      <Button style={{ flex: 1 }} icon="whatsapp-logo" disabled={!ready} loading={busy} onPress={() => void send()} testID="send-request">Send request</Button>
    </View>
  ) : route === "self_whatsapp" || route === "call_self" ? (
    opened ? (
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Button variant="secondary" style={{ flex: 1 }} loading={busy} onPress={() => void own("no")} testID="they-said-no">They said no</Button>
        <Button style={{ flex: 1 }} loading={busy} onPress={() => void own("yes")} testID="they-said-yes">They said yes</Button>
      </View>
    ) : route === "self_whatsapp" ? (
      <Button full variant="whatsapp" icon="whatsapp-logo" disabled={!ready} onPress={() => void openWhatsApp()} testID="message-venue">Message them on WhatsApp</Button>
    ) : (
      <Button full icon="device-mobile" disabled={!ready} onPress={() => void call()} testID="call-venue">Call them</Button>
    )
  ) : undefined;

  const tillyLine = route === "whatsapp"
    ? `Before I book: ${size} ${size === 1 ? "person" : "people"}, ${dayText(day)} at ${clock(time)}, ${venue}. I'll send them this on WhatsApp:`
    : route === "self_whatsapp"
      ? why === "self" ? `Here's a message for ${venue}, ready for your WhatsApp:`
        : why === "soon" ? "It's too close to the time for me to ask on WhatsApp. Send this from yours:"
        : `${venue} hasn't joined Plansy yet, so I can't message them. Send this from your WhatsApp. It's written for you:`
      : route === "call_self"
        ? why === "soon" ? "It's too close to the time for me to ask on WhatsApp. Call them. Here's what to say:" : `${venue} books by phone. Here's what to say:`
        : `We don't have a number for ${venue}. Try the runner-up, or walk in.`;

  return (
    <Screen testID="plan-booking" bottom={bottom}>
      <PlanHeader title="Booking" sub={sub} onBack={back} />
      {!port.live && (port as LocalBookings).testMode ? <View style={{ marginBottom: 10 }}><Badge tone="warning" icon="info">Test mode: nothing is sent</Badge></View> : null}
      <TillyBubble tint showName={false}>{tillyLine}</TillyBubble>

      {route === "whatsapp" || route === "self_whatsapp" ? (
        <Card style={{ marginTop: 14, overflow: "hidden" }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: c["surface-2"] }}>
            <Text variant="caption" weight={700}>{route === "whatsapp" ? `To ${venue} (their WhatsApp)` : `From you to ${venue}`}</Text>
          </View>
          <View style={{ padding: 14 }}>
            <View style={{ backgroundColor: c["success-soft"], borderRadius: 16, borderTopLeftRadius: 6, padding: 12 }}>
              <Text variant="body" testID="request-text">{route === "whatsapp" ? tillyRequest(details) : selfRequest(details)}</Text>
            </View>
          </View>
        </Card>
      ) : null}
      {route === "call_self" ? (
        <View testID="call-script"><Card flat style={{ marginTop: 14, padding: 16, gap: 8 }}>
          <Text variant="label">{place?.phone ?? ""}</Text>
          {callScript(details).map((l, i) => (
            <Text key={i} variant="body">{`${i + 1}. ${l}`}</Text>
          ))}
        </Card></View>
      ) : null}

      <SectionLabel>The details</SectionLabel>
      <Text variant="label">Time</Text>
      <View style={{ marginTop: 8 }}>
        <ChipRow scroll label="Time">
          {times.map((t) => <Chip key={t} size="sm" selected={t === time} onPress={() => setTime(t)}>{clock(t)}</Chip>)}
        </ChipRow>
      </View>
      {window ? <Text variant="caption" color="muted" style={{ marginTop: 4 }}>{`Inside your window, ${windowText(window, day)}.`}</Text> : null}
      <View style={{ flexDirection: "row", alignItems: "center", marginTop: 14, minHeight: 48 }}>
        <Text variant="label" style={{ flex: 1 }}>Party size</Text>
        <Stepper value={size} min={1} max={40} onChange={setSize} noun="person" testID="party-size" />
      </View>
      <View style={{ marginTop: 8, gap: 10 }}>
        <TextField label="Name on the booking" value={name} onChangeText={setName} maxLength={40} testID="booking-name" error={name.trim() ? undefined : "Add a name for the table."} />
        <TextField label="Notes for the venue (optional)" value={notes} onChangeText={setNotes} maxLength={140} placeholder="Birthday, a high chair, a quiet table" />
      </View>
      <Card flat style={{ marginTop: 14, paddingHorizontal: 16, paddingVertical: 4 }}>
        {[
          ["Party size", `${size} ${size === 1 ? "person" : "people"}`],
          ["Time", `${clock(time)}${window ? ` (window ${windowText(window, day)})` : ""}`],
          ["Deposit", route === "whatsapp" ? "None asked. If they ask for one, I check with you first." : "Ask them when you book"],
          ["Name on booking", details.name || "Not set"],
        ].map(([k, v]) => <Row key={k} title={v!} detail={k} />)}
      </Card>
      <View style={{ marginTop: 12 }}>
        <Notice tone="plain" icon="arrow-counter-clockwise">You can cancel any time before they confirm. Nothing is charged.</Notice>
      </View>
      {err ? <View style={{ marginTop: 12 }}><Notice tone="error">{err}</Notice></View> : null}
      {opened ? <Text variant="caption" color="muted" style={{ marginTop: 10 }}>{phoneOnly ? "When they answer, tap how it went. Plansy can't show it to your crew yet, so tell them in the plan chat." : "When they answer, tap how it went so your crew knows."}</Text> : null}
      <CantMakeIt plan={plan} onChanged={() => void q.refresh()} />
    </Screen>
  );
}

/** Tracker, confirmation, other time, and re-plan. */
function Tracker({ q, d, booking, pitch, place, sub, preview, onRebook }: {
  q: UsePlan; d: PlanBundle; booking: Booking; pitch: Pitch; place: Place | null; sub: string;
  preview: ((planId: string, o: PreviewOutcome) => void) | null;
  onRebook: (pitchId: string, self: boolean) => void;
}) {
  const api = useApi();
  const port = useBookings();
  const phoneOnly = !port.live && !(port as LocalBookings).testMode;
  const analytics = useAnalytics();
  const router = useRouter();
  const back = useBack(`/plan/${d.plan.id}/result`);
  const plan = d.plan;
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const det = booking.details;
  const venue = det.venue;
  const iOrganise = plan.myRole === "organiser";
  const art = artFor(pitch.target?.category, pitch.id);
  const at = (ms: number | null) => (ms ? formatClock(minutesOf(new Date(ms).toISOString(), dayOf(new Date(ms)))) : "");

  const doit = async (what: "cancel" | "counter" | "revote") => {
    setBusy(what);
    setErr(null);
    try {
      if (what === "cancel") {
        await port.cancel(plan.id);
        setCancelOpen(false);
      } else if (what === "counter") await port.acceptCounter(plan.id);
      else {
        analytics.track("replan_started", { reason: booking.state === "no_reply" ? "no_reply" : booking.state === "declined" ? "declined" : "cancelled" }, { planId: plan.id });
        // A quick re-vote: open the plan again for 10 minutes (docs/product/04 step 10).
        await api.call("reopenPlan", { params: { planId: plan.id }, body: { deadline: new Date(Date.now() + 10 * 60_000).toISOString() } });
        await q.refresh();
        router.replace(`/plan/${plan.id}/vote` as never);
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : messageFor(e));
    } finally {
      setBusy(null);
    }
  };

  const summary = (
    <Card flat style={{ padding: 14, flexDirection: "row", gap: 12, alignItems: "center" }}>
      <Illustration kind={art.kind} variant={art.variant} style={{ width: 48, height: 48, borderRadius: 12 }} />
      <View style={{ flex: 1 }}>
        <Text variant="label">{venue}</Text>
        <Text variant="caption" color="muted">{`${dayText(det.planDate)} · ${formatClock(det.time)} · Table for ${det.partySize}`}</Text>
      </View>
    </Card>
  );

  if (booking.state === "confirmed") {
    return (
      <Screen testID="plan-booking" bottom={<Button full icon="share-fat" onPress={() => void Share.share({ message: `Booked: ${venue}, ${dayText(det.planDate)} at ${formatClock(det.time)}. Table for ${det.partySize}${booking.code ? `. Code ${booking.code}` : ""}.` })}>Share with the crew</Button>}>
        <PlanHeader title="Booking" sub={sub} onBack={back} close />
        <View style={{ alignItems: "center", marginTop: 6 }}><Mark size={96} label={null} /></View>
        <Text variant="display" heading style={{ textAlign: "center", marginTop: 6 }} testID="booked">You're booked.</Text>
        <Text variant="body" color="text-2" style={{ textAlign: "center", marginTop: 4 }} testID="booking-words">{bookingWords({ state: "confirmed", venue, slot: null, label: booking.route === "whatsapp" ? "Booked with Plansy" : "Confirmed by you" }).line}</Text>
        <Card style={{ padding: 18, marginTop: 18 }}>
          <Text variant="title-3">{venue}</Text>
          <Text variant="body" color="text-2">{`${dayText(det.planDate)}, ${formatClock(det.time)} · Table for ${det.partySize}`}</Text>
          <View style={{ marginTop: 10 }}>
            {[
              ["Booked by", booking.route === "whatsapp" ? `Tilly, for ${det.name}` : `${det.name}, directly`],
              ["Deposit", booking.route === "whatsapp" ? "None" : "As you agreed with them"],
              ...(booking.freeCancelUntil ? [["Free cancellation", booking.freeCancelUntil]] : []),
              ...(booking.code ? [["Booking code", booking.code]] : []),
            ].map(([k, v]) => <Row key={k} title={v!} detail={k} />)}
          </View>
        </Card>
        <View style={{ marginTop: 14 }}><TillyBubble showName={false}>{phoneOnly ? "Done. For now this shows only on this phone, until you close the app. Share it with your crew so nobody misses it." : "Done. Your crew sees it in the plan."}</TillyBubble></View>
        {iOrganise ? <Button variant="danger" size="sm" full style={{ marginTop: 16 }} onPress={() => setCancelOpen(true)} testID="cancel-booking">Cancel booking</Button> : null}
        {err ? <View style={{ marginTop: 12 }}><Notice tone="error">{err}</Notice></View> : null}
        <CantMakeIt plan={plan} onChanged={() => void q.refresh()} />
        <Sheet open={cancelOpen} title="Cancel the booking?" onClose={() => setCancelOpen(false)}>
          <View style={{ gap: 12 }}>
            <Text variant="body" color="text-2">{booking.route === "whatsapp"
              ? `I'll tell ${venue} the table isn't needed, and tell your crew. No deposit was paid.`
              : `You booked this one directly, so please let ${venue} know yourself${phoneOnly ? ", and tell your crew in the plan chat." : ". Your crew sees it's off."}`}</Text>
            {booking.route !== "whatsapp" && place?.whatsapp ? (
              <Button variant="whatsapp" full icon="whatsapp-logo" onPress={() => void Linking.openURL(whatsappToUrl(place.whatsapp!, `Hi, I need to cancel the table for ${det.partySize} on ${dayText(det.planDate)} at ${formatClock(det.time)}, name ${det.name}. Sorry, and thank you.`))}>Message them</Button>
            ) : null}
            {booking.route !== "whatsapp" && place?.phone ? (
              <Button variant="secondary" full icon="device-mobile" onPress={() => void Linking.openURL(`tel:${place.phone!.replace(/[^+0-9]/g, "")}`)}>Call them</Button>
            ) : null}
            <Button variant="danger" full loading={busy === "cancel"} onPress={() => void doit("cancel")}>Cancel booking</Button>
            <Button variant="ghost" full onPress={() => setCancelOpen(false)}>Keep it</Button>
          </View>
        </Sheet>
      </Screen>
    );
  }

  if (WAITING.includes(booking.state)) {
    const steps: TrackerStep[] = [
      { label: "Request sent on WhatsApp", detail: at(booking.sentAt), state: "done" },
      { label: `Seen by ${venue}`, detail: booking.seenAt ? at(booking.seenAt) : undefined, state: booking.seenAt ? "done" : "now" },
      { label: "Waiting for their reply", detail: `Usually ${booking.replyMinutes} min. If they don't reply, I'll ask you before doing anything else.`, state: booking.seenAt ? "now" : "next" },
      { label: "Confirmed to your crew", state: "next" },
    ];
    return (
      <Screen testID="plan-booking" bottom={iOrganise ? (
        <View style={{ flexDirection: "row", gap: 8 }}>
          {place?.phone ? <Button variant="ghost" style={{ flex: 1 }} icon="device-mobile" onPress={() => void Linking.openURL(`tel:${place.phone!.replace(/[^+0-9]/g, "")}`)}>Call them</Button> : null}
          <Button variant="danger" style={{ flex: 1 }} loading={busy === "cancel"} onPress={() => void doit("cancel")} testID="cancel-request">Cancel request</Button>
        </View>
      ) : undefined}>
        <PlanHeader title="Booking" sub={sub} onBack={back} />
        {summary}
        <Card flat style={{ paddingHorizontal: 16, paddingTop: 18, paddingBottom: 6, marginTop: 12 }}>
          <TrackerSteps steps={steps} />
        </Card>
        <View style={{ marginTop: 12 }}><Notice tone="success" icon="seal-check">{`${bookingWords({ state: booking.state, venue, slot: null }).title}. You haven't been charged. Your crew sees "Booking in progress".`}</Notice></View>
        {preview ? <PreviewLinks onPick={(o) => preview(plan.id, o)} /> : null}
        {err ? <View style={{ marginTop: 12 }}><Notice tone="error">{err}</Notice></View> : null}
        <CantMakeIt plan={plan} onChanged={() => void q.refresh()} />
      </Screen>
    );
  }

  if (booking.state === "counter_offered" && booking.counterTime !== null) {
    return (
      <Screen testID="plan-booking">
        <PlanHeader title="Booking" sub={sub} onBack={back} />
        <Notice tone="warning" icon="calendar-x">{`${venue} can't do ${formatClock(det.time)}. You haven't been charged.`}</Notice>
        <View style={{ marginTop: 14 }}><TillyBubble showName={false}>{`They can do ${formatClock(booking.counterTime)}. Take it?`}</TillyBubble></View>
        {iOrganise ? (
          <View style={{ gap: 8, marginTop: 14 }}>
            <Button full loading={busy === "counter"} onPress={() => void doit("counter")} testID="take-counter">{`Take ${formatClock(booking.counterTime)}`}</Button>
            <Button variant="secondary" full loading={busy === "cancel"} onPress={() => void doit("cancel")}>No, find another way</Button>
          </View>
        ) : <Text variant="caption" color="muted" style={{ marginTop: 10 }}>The organiser decides.</Text>}
        {err ? <View style={{ marginTop: 12 }}><Notice tone="error">{err}</Notice></View> : null}
        <CantMakeIt plan={plan} onChanged={() => void q.refresh()} />
      </Screen>
    );
  }

  // Re-plan (screen 32): the runner-up, a quick re-vote, or book it yourself.
  const runnerUp = (d.result?.runnerUpIds ?? []).map((id) => d.pitches.find((p) => p.id === id)).find((p) => p && p.placeId && p.id !== pitch.id) ?? null;
  const why = booking.state === "declined" ? `${bookingWords({ state: "declined", venue }).title}: ${venue} can't take you at ${formatClock(det.time)}.` : booking.state === "no_reply" ? `${bookingWords({ state: "no_reply", venue }).title}: ${venue} didn't reply in time.` : "Cancelled: the request was cancelled.";
  return (
    <Screen testID="plan-booking">
      <PlanHeader title="Re-plan" sub={sub} onBack={back} />
      <View testID="replan"><Notice tone="warning" icon="calendar-x">{`${why} You haven't been charged.`}</Notice></View>
      {iOrganise ? (
        <>
          <View style={{ marginTop: 14 }}><TillyBubble showName={false}>Here's what we can do next. Which one?</TillyBubble></View>
          {runnerUp ? (
            <Card style={{ padding: 14, marginTop: 14 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                <View style={{ flex: 1 }}>
                  <Text variant="label">{runnerUp.target?.name ?? "The runner-up"}</Text>
                  <Text variant="caption" color="muted">Was 2nd in your Huddle</Text>
                </View>
                <Button size="xs" onPress={() => onRebook(runnerUp.id, false)} testID="book-runner-up">Book</Button>
              </View>
            </Card>
          ) : null}
          <View style={{ gap: 8, marginTop: 14 }}>
            <Button variant="secondary" full icon="arrow-clockwise" loading={busy === "revote"} onPress={() => void doit("revote")} testID="quick-revote">Quick re-vote (10 minutes)</Button>
            <Button variant="ghost" full onPress={() => onRebook(pitch.id, true)} testID="try-again">{`Contact ${venue} myself`}</Button>
          </View>
        </>
      ) : <Text variant="caption" color="muted" style={{ marginTop: 10 }}>The organiser picks what's next. You'll see it here.</Text>}
      {err ? <View style={{ marginTop: 12 }}><Notice tone="error">{err}</Notice></View> : null}
      <CantMakeIt plan={plan} onChanged={() => void q.refresh()} />
    </Screen>
  );
}

/** Test mode only: play the venue's answer, like the prototype's preview links. */
function PreviewLinks({ onPick }: { onPick: (o: PreviewOutcome) => void }) {
  return (
    <View style={{ marginTop: 16, gap: 8 }} testID="preview-links">
      <Text variant="caption" color="muted">Test mode: play the venue's answer</Text>
      <ChipRow label="Venue's answer">
        <Chip size="sm" onPress={() => onPick("confirmed")}>Confirmed</Chip>
        <Chip size="sm" onPress={() => onPick("counter")}>Other time</Chip>
        <Chip size="sm" onPress={() => onPick("declined")}>Full</Chip>
        <Chip size="sm" onPress={() => onPick("no_reply")}>No reply</Chip>
      </ChipRow>
    </View>
  );
}

