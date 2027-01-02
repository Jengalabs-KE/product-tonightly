/**
 * Booking (screen 31) and re-plan (screen 32). Calm and exact: numbers first, every detail on the
 * sheet before the tap, what can be undone, no jokes (brand voice for booking and money).
 *
 * Routes (plan/03 8.1): Tilly asks a venue that opted in on WhatsApp; otherwise the organiser
 * messages them from their own WhatsApp (pre-written) or calls with a script, then taps how it went.
 *
 * The form before sending moved to `../booking/PlanForm.tsx` (and the booking sheet, `../booking/Sheet.tsx`,
 * shares its state with it). This file keeps the screen's frame, the tracker, the confirmation and re-plan.
 *
 * After a hand-off (a person on the desk has the request, or the organiser changed) every one of those
 * views says so in the server's words.
 */
import { tableSizeOf } from "@tonightly/contracts";
import { Card, Chip, ChipRow, Illustration, Mark, Notice, Sheet, Text, TillyBubble, TrackerSteps, formatClock, type TrackerStep } from "@tonightly/ui-native";
import { Button } from "../ui/Button";
import { useHaptics } from "@tonightly/ui-native/v2";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Linking, Share, View } from "react-native";
import { contextFor } from "@/src/features/ask/anywhere";
import { Screen } from "@/src/shell/Screen";
import { useAnalytics, useApi } from "@/src/shell/Shell";
import { artFor } from "../logic/huddle";
import { whatsappToUrl } from "../logic/invite";
import { addDays, dayOf, dayText, minutesOf } from "../logic/time";
import type { Pitch, Place } from "../logic/types";
import { REPLAN, WAITING, currentBooking, mustBeRead, planMovedOn, type Booking, type PreviewOutcome, type LocalBookings } from "../data/booking";
import { bookingError } from "../data/bookingError";
import { clearJustBooked, isJustBooked } from "../data/justBooked";
import { useBooking, useBookings } from "../data/bookingPort";
import { useNightStage } from "../data/useNightStage";
import { isPast, nightIsOn } from "../../night/logic/stage";
import { usePlan, type PlanBundle, type UsePlan } from "../data/usePlan";
import { BeforeIBook } from "../booking/PlanForm";
import { bookingWay, noFormLine } from "../booking/takes";
import { cantCancelWords, endWords, money, useBookingWords, waitWords } from "../booking/words";
import { liveOnWeb, SAVING, say } from "../ui/say";
import { Swap } from "../ui/swap";
import { BookingSkeleton } from "../ui/skeletons";
import { CantMakeIt, PlanFrame, PlanHeader, Row, nameOf, useBack } from "../ui/parts";
import { planTitle } from "./Plans";

const BOOKED = "You're booked.";
/** The server takes no answer, OK or new booking on a plan that is called off or over. */
const OVER: readonly string[] = ["cancelled", "expired", "happened"];

/** The end of the server's note on a changed plan, left out where no button here can withdraw. */
const WITHDRAW_ADVICE = / If you don’t need the table, withdraw the request( and we tell them)?\./;

/** The venue's other time as it is on the button: with its day when that is not the day asked for. */
const offerClock = (b: Booking): string => {
  const t = b.counterTime ?? b.details.time;
  const days = Math.floor(t / 1440);
  return days ? `${dayText(addDays(b.details.planDate, days))}, ${formatClock(t - days * 1440)}` : formatClock(t);
};

type Doing = "cancel" | "counter" | "revote" | "yes" | "no" | "approve";
/** What the tap is doing, said at once. Never "booked" before the server says so (M8-04). */
const doingWords = (what: Doing, b: Booking) =>
  what === "cancel" ? "Cancelling…" : what === "revote" ? "Opening the re-vote…" : what === "approve" ? "Sending your OK…" : what === "counter" ? `Taking ${offerClock(b)}…` : SAVING;

export function PlanBookingScreen() {
  const { planId, self, pitch } = useLocalSearchParams<{ planId: string; self?: string; pitch?: string }>();
  const q = usePlan(planId);
  return (
    <PlanFrame q={q} back={`/plan/${planId}/result`} title="Booking" testID="plan-booking" skeleton={<BookingSkeleton label="Loading" />}>
      {(d) => <BookingScreen q={q} d={d} self={self === "1"} pitchId={pitch ?? null} />}
    </PlanFrame>
  );
}

function BookingScreen({ q, d, self, pitchId }: { q: UsePlan; d: PlanBundle; self: boolean; pitchId: string | null }) {
  const words = useBookingWords();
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
  const stage = useNightStage(d);
  const gone = isPast(stage);
  const over = gone || OVER.includes(plan.status);
  // A form for another try is for a booking that ended. Once one is open or booked, the page is about that one.
  const running = !!booking && !REPLAN.includes(booking.state);
  if (running && (fresh || target)) {
    setFresh(false);
    setTarget(null);
  }
  const pitch = d.pitches.find((p) => p.id === ((running ? null : target) ?? booking?.pitchId ?? winnerId)) ?? null;
  const [loaded, setLoaded] = useState<{ id: string; place: Place | null } | null>(null);
  useEffect(() => {
    if (!pitch?.placeId) return;
    const id = pitch.placeId;
    let live = true;
    // The page moved to another place: this answer is not about what it shows now.
    api.call("getPlace", { params: { placeId: id } }).then((r) => live && setLoaded({ id, place: r.place })).catch(() => live && setLoaded({ id, place: null }));
    return () => {
      live = false;
    };
  }, [api, pitch?.placeId]);
  const place: Place | null | undefined = !pitch?.placeId ? null : loaded?.id === pitch.placeId ? loaded.place : undefined;

  // Did the table become confirmed in front of this person (M8-04)? Then it settles in, with one success tap.
  const state = booking === undefined ? undefined : booking?.state ?? null;
  const [seen, setSeen] = useState<{ state: string | null | undefined; moved: boolean; arrived: boolean }>({ state: undefined, moved: false, arrived: false });
  if (state !== undefined && state !== seen.state) {
    // "No booking" can also be a first read that failed: a table that shows after it is not news.
    const news = state !== "confirmed" || !!seen.state || isJustBooked(plan.id);
    setSeen({ state, moved: seen.state !== undefined && news, arrived: state === "confirmed" && news });
  }
  const play = useHaptics();
  useEffect(() => {
    if (!seen.arrived) return;
    clearJustBooked(plan.id);
    play("success");
    say(BOOKED);
  }, [seen.arrived, plan.id, play]);

  const sub = `${planTitle(plan)} · ${pitch?.target?.name ?? "Booking"}`;
  if (booking === undefined || place === undefined) {
    return (
      // A booking already known draws with its Tilly button, so hold that row too.
      <Screen testID="plan-booking" tilly={booking ? contextFor("tracker", { name: booking.details.venue, id: plan.id }) : undefined}>
        <PlanHeader title="Booking" sub={sub} onBack={back} />
        <BookingSkeleton />
      </Screen>
    );
  }
  if (!booking && over) {
    return (
      <Screen testID="plan-booking">
        <PlanHeader title="Booking" sub={sub} onBack={back} />
        <View testID="booking-over"><Notice tone="plain">{nightIsOn(stage) ? "The night is on, so there's no table to ask for here." : "This plan is called off or over, so there's no table to ask for."}</Notice></View>
      </Screen>
    );
  }
  if (!pitch) {
    return (
      <Screen testID="plan-booking">
        <PlanHeader title="Booking" sub={sub} onBack={back} />
        <Notice tone="plain">{words.notYet}</Notice>
        <CantMakeIt plan={d.plan} onChanged={() => void q.refresh()} />
      </Screen>
    );
  }
  // The plan has a table and we could not read it: never ask for a second one.
  if (!booking && (plan.status === "booked" || plan.status === "booking")) {
    return (
      <Screen testID="plan-booking">
        <PlanHeader title="Booking" sub={sub} onBack={back} />
        <View testID="booking-unread"><Notice tone="warning">{plan.status === "booked" ? "This plan has a table. We can't show it right now. It comes back here when we reach Plansy again." : "A table is being asked for. We can't show it right now. It comes back here when we reach Plansy again."}</Notice></View>
        <CantMakeIt plan={plan} onChanged={() => void q.refresh()} />
      </Screen>
    );
  }
  const showForm = !booking || (!over && !running && (fresh || booking.pitchId !== pitch.id));
  if (showForm) {
    return <BeforeIBook q={q} d={d} pitch={pitch} place={place} self={selfMode} onSent={() => { setFresh(false); setTarget(null); void q.refresh(); }} sub={sub} />;
  }
  return (
    <Tracker q={q} d={d} booking={booking} pitch={pitch} place={place} sub={sub} arrived={seen.arrived} moved={seen.moved} preview={!port.live && (port as LocalBookings).testMode ? (port as LocalBookings).preview : null}
      onRebook={(pid, own) => { setTarget(pid); setSelfMode(own); setFresh(true); }} />
  );
}

/** Tracker, confirmation, other time, and re-plan. */
function Tracker({ q, d, booking, pitch, place, sub, arrived, moved, preview, onRebook }: {
  q: UsePlan; d: PlanBundle; booking: Booking; pitch: Pitch; place: Place | null; sub: string; arrived: boolean; moved: boolean;
  preview: ((planId: string, o: PreviewOutcome) => void) | null;
  onRebook: (pitchId: string, self: boolean) => void;
}) {
  const api = useApi();
  const port = useBookings();
  const words = useBookingWords();
  const analytics = useAnalytics();
  const router = useRouter();
  const back = useBack(`/plan/${d.plan.id}/result`);
  const plan = d.plan;
  const [busy, setBusy] = useState<Doing | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const det = booking.details;
  const venue = det.venue;
  const tilly = contextFor("tracker", { name: venue, id: plan.id });
  const iOrganise = plan.myRole === "organiser";
  // From 6am the next morning, or the planned end of a plan that ends in the day, the page speaks of what was.
  const gone = isPast(useNightStage(d));
  const over = gone || OVER.includes(plan.status);
  const canCancel = iOrganise && booking.canCancel !== false;
  // No button here can take Tilly's request back: say who can.
  const cantCancel = iOrganise && !canCancel
    ? <Text variant="caption" color="muted" style={{ marginTop: 10 }} testID="cant-cancel">{cantCancelWords(booking, venue)}</Text>
    : null;
  // The organiser books the table; the server keeps no other name with it.
  const host = plan.members.find((m) => m.role === "organiser");
  const by = det.name || (host ? nameOf(host) : "The organiser");
  const art = artFor(pitch.target?.category, pitch.id);
  // Someone joined or dropped out since the table was asked for.
  const people = tableSizeOf(plan);
  const resize = iOrganise && booking.on !== "completed" && people !== det.partySize && !gone
    ? <View style={{ marginTop: 12 }} testID="resize"><Notice tone="warning">{`${people} ${people === 1 ? "person is" : "people are"} coming now, and the table is for ${det.partySize}. Tell them.`}</Notice></View>
    : null;
  const at = (ms: number | null) => (ms ? formatClock(minutesOf(new Date(ms).toISOString(), dayOf(new Date(ms)))) : "");

  const doit = async (what: Doing) => {
    setBusy(what);
    say(doingWords(what, booking));
    setErr(null);
    try {
      if (what === "cancel") {
        await port.cancel(plan.id, booking);
        setCancelOpen(false);
      } else if (what === "counter") await port.acceptCounter(plan.id, booking);
      else if (what === "yes" || what === "no") await port.answer?.(plan.id, what, booking);
      else if (what === "approve") await port.approve?.(plan.id, booking);
      else {
        // The page said this one is over. If it is not any more, opening the vote could end a table.
        if (port.stillAsRead) await port.stillAsRead(plan.id, booking);
        else {
          const now = await port.get(plan.id);
          if (now) mustBeRead(booking, now, "revote");
        }
        analytics.track("replan_started", { reason: booking.state === "no_reply" ? "no_reply" : booking.state === "declined" ? "declined" : "cancelled" }, { planId: plan.id });
        // A quick re-vote: open the plan again for 10 minutes (docs/product/04 step 10).
        await api.call("reopenPlan", { params: { planId: plan.id }, body: { deadline: new Date(Date.now() + 10 * 60_000).toISOString() } });
        await q.refresh();
        router.replace(`/plan/${plan.id}/vote` as never);
        return;
      }
      // The plan is booked, or free to book again, for everyone: draw it so here too.
      void q.refresh();
    } catch (e) {
      setErr(bookingError(e));
    } finally {
      setBusy(null);
    }
  };

  const sending = !busy ? null : (
    <Text variant="caption" color="muted" style={{ marginTop: 10 }} testID="booking-sending" aria-live={liveOnWeb()}>
      {doingWords(busy, booking)}
    </Text>
  );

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
      <Screen testID="plan-booking" tilly={tilly} bottom={<Button full icon="share-fat" onPress={() => void Share.share({ message: `Booked: ${venue}, ${dayText(det.planDate)} at ${formatClock(det.time)}. Table for ${det.partySize}${booking.code ? `. Code ${booking.code}` : ""}.` })}>Share with the crew</Button>}>
        <PlanHeader title="Booking" sub={sub} onBack={back} close />
        <Swap k={booking.state} entering={moved || arrived} rise={arrived ? 24 : undefined}>
        <View style={{ alignItems: "center", marginTop: 6 }}><Mark size={96} label={null} /></View>
        <Text variant="display" heading style={{ textAlign: "center", marginTop: 6 }} testID="booked">{gone ? "You had a table." : BOOKED}</Text>
        <Card style={{ padding: 18, marginTop: 18 }}>
          <Text variant="title-3">{venue}</Text>
          <Text variant="body" color="text-2">{`${dayText(det.planDate)}, ${formatClock(det.time)} · Table for ${det.partySize}`}</Text>
          <View style={{ marginTop: 10 }}>
            {[
              // A new organiser did not send it: the name on the table is then not on this phone.
              ["Booked by", booking.route === "whatsapp" ? (det.name ? `Tilly, for ${det.name}` : "Tilly") : `${by}, ${booking.route === "walk_in" ? "walking in" : "directly"}`],
              // Of Tilly's table the phone is not always told about a deposit: then it says nothing of one.
              ...(booking.route === "whatsapp" && booking.deposit === undefined ? [] : [["Deposit", booking.route !== "whatsapp" ? "As you agreed with them" : booking.deposit ? `They asked for ${money(booking.deposit)}. Pay them yourself.` : "None"]]),
              ...(booking.freeCancelUntil ? [["Free cancellation", booking.freeCancelUntil]] : []),
              ...(booking.code ? [["Booking code", booking.code]] : []),
            ].map(([k, v]) => <Row key={k} title={v!} detail={k} />)}
          </View>
        </Card>
        </Swap>
        <View style={{ marginTop: 14 }}><TillyBubble showName={false}>{iOrganise ? "Done. Your crew sees it in the plan." : gone ? "The table was booked." : "The table is booked. See you there."}</TillyBubble></View>
        <HandOff booking={booking} />
        {resize}
        {/* A table that was used can't be cancelled. */}
        {iOrganise && booking.on !== "completed" && !gone ? <Button variant="danger" size="sm" full style={{ marginTop: 16 }} onPress={() => { setErr(null); setCancelOpen(true); }} testID="cancel-booking">Cancel booking</Button> : null}
        {err && !cancelOpen ? <View style={{ marginTop: 12 }}><Notice tone="error">{err}</Notice></View> : null}
        {gone ? null : <CantMakeIt plan={plan} onChanged={() => void q.refresh()} />}
        <Sheet open={cancelOpen} title="Cancel the booking?" onClose={() => setCancelOpen(false)}>
          <View style={{ gap: 12 }}>
            <Text variant="body" color="text-2">{booking.route === "whatsapp"
              ? words.cancelTheirs(venue) ?? `I'll tell ${venue} the table isn't needed, or ask you to call them if I can't. Your crew sees it's off.`
              : `You booked this one directly, so please let ${venue} know yourself. Your crew sees it's off.`}</Text>
            {booking.route !== "whatsapp" && place?.whatsapp ? (
              <Button variant="whatsapp" full icon="whatsapp-logo" onPress={() => void Linking.openURL(whatsappToUrl(place.whatsapp!, `Hi, I need to cancel the table for ${det.partySize} on ${dayText(det.planDate)} at ${formatClock(det.time)}${det.name ? `, name ${det.name}` : ""}. Sorry, and thank you.`))}>Message them</Button>
            ) : null}
            {booking.route !== "whatsapp" && place?.phone ? (
              <Button variant="secondary" full icon="device-mobile" onPress={() => void Linking.openURL(`tel:${place.phone!.replace(/[^+0-9]/g, "")}`)}>Call them</Button>
            ) : null}
            {sending}
            {err ? <View testID="cancel-error"><Notice tone="error">{err}</Notice></View> : null}
            {booking.route === "whatsapp" && words.cancelTheirs(venue) ? null : (
              <Button variant="danger" full loading={busy === "cancel"} onPress={() => void doit("cancel")} testID="cancel-confirm">Cancel booking</Button>
            )}
            <Button variant="ghost" full onPress={() => setCancelOpen(false)}>Keep it</Button>
          </View>
        </Sheet>
      </Screen>
    );
  }

  // Asked by the organiser themselves, or outside the limits they set: their next tap settles it.
  if (booking.state === "asked" || booking.state === "needs_ok") {
    const ok = booking.state === "needs_ok";
    return (
      <Screen testID="plan-booking" tilly={tilly}>
        <PlanHeader title="Booking" sub={sub} onBack={back} />
        <Swap k={booking.state} entering={moved}>
        {summary}
        <HandOff booking={booking} />
        {resize}
        <View style={{ marginTop: 14 }} testID="ask">
          <Notice tone="plain">{ok
            ? iOrganise ? "This one is outside your limits and waits for your OK. It isn't booked yet." : "This table waits for the organiser's OK. It isn't booked yet."
            : iOrganise ? `You asked ${venue}. Did they say yes?` : `${by} asked ${venue}. It isn't booked yet.`}</Notice>
        </View>
        {iOrganise ? (
          <View style={{ gap: 8, marginTop: 14 }}>
            {sending}
            {over ? null : ok ? <Button full loading={busy === "approve"} onPress={() => void doit("approve")} testID="approve-booking">OK, go ahead</Button> : (
              <View style={{ flexDirection: "row", gap: 8 }}>
                <Button variant="secondary" style={{ flex: 1 }} loading={busy === "no"} disabled={!!busy} onPress={() => void doit("no")} testID="answer-no">They said no</Button>
                <Button style={{ flex: 1 }} loading={busy === "yes"} disabled={!!busy} onPress={() => void doit("yes")} testID="answer-yes">They said yes</Button>
              </View>
            )}
            <Button variant="ghost" full loading={busy === "cancel"} disabled={!!busy} onPress={() => void doit("cancel")} testID="cancel-request">Cancel this request</Button>
          </View>
        ) : null}
        </Swap>
        {err ? <View style={{ marginTop: 12 }}><Notice tone="error">{err}</Notice></View> : null}
        <CantMakeIt plan={plan} onChanged={() => void q.refresh()} />
      </Screen>
    );
  }

  if (WAITING.includes(booking.state)) {
    const w = waitWords(booking, venue, iOrganise);
    const sent = w.out === "yes";
    const steps: TrackerStep[] = [
      ...(w.out === "unknown" ? [] : [
        sent ? { label: "Request sent on WhatsApp", detail: at(booking.sentAt), state: "done" as const }
          : w.out === "sending" ? { label: `Sending the request to ${venue}`, state: "now" as const }
            : { label: "The request hasn't gone out yet", detail: planMovedOn(booking) ? undefined : `It goes to ${venue} as soon as it can. Nothing is booked.`, state: "now" as const },
        // The time is when they saw it only while nothing came after it.
        { label: `Seen by ${venue}`, detail: booking.seenAt && (!booking.on || booking.on === "read") ? at(booking.seenAt) : undefined, state: w.seen ? "done" as const : sent ? "now" as const : "next" as const },
      ]),
      { label: w.label, detail: w.detail, state: w.seen ? "now" : "next" },
      { label: "Confirmed to your crew", state: "next" },
    ];
    return (
      <Screen testID="plan-booking" tilly={tilly} bottom={iOrganise ? (
        <View style={{ flexDirection: "row", gap: 8 }}>
          {place?.phone ? <Button variant="ghost" style={{ flex: 1 }} icon="device-mobile" onPress={() => void Linking.openURL(`tel:${place.phone!.replace(/[^+0-9]/g, "")}`)}>Call them</Button> : null}
          {canCancel ? <Button variant="danger" style={{ flex: 1 }} loading={busy === "cancel"} onPress={() => void doit("cancel")} testID="cancel-request">Cancel request</Button> : null}
        </View>
      ) : undefined}>
        <PlanHeader title="Booking" sub={sub} onBack={back} />
        <Swap k={booking.state} entering={moved}>
        {summary}
        <HandOff booking={booking} />
        {resize}
        <Card flat style={{ paddingHorizontal: 16, paddingTop: 18, paddingBottom: 6, marginTop: 12 }}>
          <TrackerSteps steps={steps} />
        </Card>
        {cantCancel}
        {sending}
        <View style={{ marginTop: 12 }}><Notice tone="success" icon="seal-check">{planMovedOn(booking) ? "You haven't been charged." : 'You haven\'t been charged. Your crew sees "Booking in progress".'}</Notice></View>
        {preview ? <View style={{ marginTop: 12 }}><Notice tone="warning" icon="info">Test mode: nothing was sent.</Notice></View> : null}
        {preview ? <PreviewLinks onPick={(o) => preview(plan.id, o)} /> : null}
        </Swap>
        {err ? <View style={{ marginTop: 12 }}><Notice tone="error">{err}</Notice></View> : null}
        <CantMakeIt plan={plan} onChanged={() => void q.refresh()} />
      </Screen>
    );
  }

  if (booking.state === "counter_offered" && booking.counterTime !== null) {
    const seats = booking.counterSize && booking.counterSize !== det.partySize ? ` for ${booking.counterSize}` : "";
    // Another offer is another button: a finger that is down on the older one sends nothing.
    const offered = `${offerClock(booking)}${seats}`;
    return (
      <Screen testID="plan-booking" tilly={tilly}>
        <PlanHeader title="Booking" sub={sub} onBack={back} />
        <Swap k={booking.state} entering={moved}>
        <Notice tone="warning" icon="calendar-x">{`${venue} can't do ${formatClock(det.time)}. You haven't been charged.`}</Notice>
        <View style={{ marginTop: 14 }}><TillyBubble showName={false}>{`They can do ${offerClock(booking)}${seats}. Take it?`}</TillyBubble></View>
        <HandOff booking={booking} />
        {iOrganise ? (
          <View style={{ gap: 8, marginTop: 14 }}>
            {sending}
            <Button key={`take ${offered}`} full loading={busy === "counter"} disabled={!!busy} onPress={() => void doit("counter")} testID="take-counter">{`Take ${offerClock(booking)}${seats}`}</Button>
            {canCancel ? <Button key={`no ${offered}`} variant="secondary" full loading={busy === "cancel"} disabled={!!busy} onPress={() => void doit("cancel")} testID="refuse-counter">No, find another way</Button> : null}
          </View>
        ) : <Text variant="caption" color="muted" style={{ marginTop: 10 }}>The organiser decides.</Text>}
        </Swap>
        {err ? <View style={{ marginTop: 12 }}><Notice tone="error">{err}</Notice></View> : null}
        <CantMakeIt plan={plan} onChanged={() => void q.refresh()} />
      </Screen>
    );
  }

  // Re-plan (screen 32): the runner-up, a quick re-vote, or book it yourself.
  // Booking it moves the plan there for everyone. The server can't do that on a plan made before the group vote.
  const runnerUp = !plan.loop ? null : (d.result?.runnerUpIds ?? []).map((id) => d.pitches.find((p) => p.id === id)).find((p) => p && p.placeId && p.id !== pitch.id) ?? null;
  const why = endWords(booking, venue, formatClock(det.time), words.ownCancelled, iOrganise);
  // No answer yet is still open: they may say yes later, and Tilly asks nobody else until it is taken back.
  const open = booking.on === "no_reply" && !over && iOrganise;
  // The night has been, or the plan is over: nothing here can be booked or voted on again.
  const past = over || booking.on === "no_show";
  return (
    <Screen testID="plan-booking" tilly={tilly}>
      <PlanHeader title={past ? "Booking" : "Re-plan"} sub={sub} onBack={back} />
      <Swap k={booking.state} entering={moved}>
      <View testID="replan"><Notice tone="warning" icon="calendar-x">{`${why} You haven't been charged.`}</Notice></View>
      <HandOff booking={booking} />
      {iOrganise && booking.venueWords ? (
        <Card flat style={{ padding: 14, gap: 10, marginTop: 12 }}>
          <Text variant="label">{`Tell ${venue}. Plansy has not told them.`}</Text>
          <View testID="venue-words"><Text variant="body" color="text-2">{booking.venueWords}</Text></View>
          <Button variant="secondary" full icon="share-fat" onPress={() => void Share.share({ message: booking.venueWords! })}>Share the message</Button>
        </Card>
      ) : null}
      {open ? (
        <View style={{ marginTop: 14, gap: 8 }} testID="still-open">
          {/* With a note on the plan's change, a yes from them books nothing: only the note speaks of an answer. */}
          {canCancel || !planMovedOn(booking) ? (
            <Text variant="caption" color="muted">{[planMovedOn(booking) ? null : "They may still answer.", canCancel ? "Cancel the request before you ask another place." : null].filter(Boolean).join(" ")}</Text>
          ) : null}
          {canCancel ? <Button variant="danger" full loading={busy === "cancel"} disabled={!!busy} onPress={() => void doit("cancel")} testID="cancel-request">Cancel request</Button> : cantCancel}
        </View>
      ) : null}
      {past ? null : iOrganise ? (
        <>
          <View style={{ marginTop: 14 }}><TillyBubble showName={false}>Here's what we can do next. Which one?</TillyBubble></View>
          {runnerUp && !open ? (
            <RunnerUp key={runnerUp.id} pitch={runnerUp} onBook={() => onRebook(runnerUp.id, false)} />
          ) : null}
          <View style={{ gap: 8, marginTop: 14 }}>
            {sending}
            <Button variant="secondary" full icon="arrow-clockwise" loading={busy === "revote"} onPress={() => void doit("revote")} testID="quick-revote">Quick re-vote (10 minutes)</Button>
            <Button variant="ghost" full onPress={() => onRebook(pitch.id, true)} testID="try-again">{place && noFormLine(place, venue) && bookingWay(place.bookingMethod) !== "own_site" ? "Booked it? Save it here" : `Contact ${venue} myself`}</Button>
          </View>
        </>
      ) : <Text variant="caption" color="muted" style={{ marginTop: 10 }}>The organiser picks what's next. You'll see it here.</Text>}
      </Swap>
      {err ? <View style={{ marginTop: 12 }}><Notice tone="error">{err}</Notice></View> : null}
      <CantMakeIt plan={plan} onChanged={() => void q.refresh()} />
    </Screen>
  );
}

/**
 * The runner-up, with "Book" only when that place takes bookings (`takes.ts`). Until its record is read nothing is
 * offered. A table already held there can still be saved.
 */
function RunnerUp({ pitch, onBook }: { pitch: Pitch; onBook: () => void }) {
  const api = useApi();
  const [read, setRead] = useState<{ place: Place | null } | null>(null);
  const [go, setGo] = useState(0);
  const id = pitch.placeId;
  useEffect(() => {
    if (!id) return;
    let live = true;
    api.call("getPlace", { params: { placeId: id } }).then((r) => live && setRead({ place: r.place })).catch(() => live && setRead({ place: null }));
    return () => {
      live = false;
    };
  }, [api, id, go]);
  const name = pitch.target?.name ?? "The runner-up";
  const place = read?.place ?? null;
  const line = place ? place.bookingNote ?? noFormLine(place, name) : null;
  const book = !!place && (!line || (!place?.bookingNote && bookingWay(place?.bookingMethod) === "own_site"));
  return (
    <Card style={{ padding: 14, marginTop: 14 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 44 }}>
        <View style={{ flex: 1 }}>
          <Text variant="label">{name}</Text>
          <Text variant="caption" color="muted">Was 2nd in your Huddle</Text>
          {read && !place ? <Text variant="caption" color="text-2">We couldn't check how they take bookings.</Text> : null}
          {line ? <View testID="runner-up-way"><Text variant="caption" color="text-2">{line}</Text></View> : null}
        </View>
        {read && !place ? <Button size="sm" variant="secondary" label={`Try again to read ${name}`} onPress={() => {
          setRead(null);
          setGo((n) => n + 1);
        }} testID="read-runner-up">Try again</Button> : null}
        {read && book ? <Button size="sm" onPress={onBook} testID="book-runner-up">Book</Button> : null}
      </View>
      {place && !book && !place.bookingNote ? <Button size="sm" variant="ghost" style={{ marginTop: 8 }} onPress={onBook} testID="save-runner-up">Booked it? Save it here</Button> : null}
    </Card>
  );
}

/**
 * pf25: who has the booking now. A new organiser also gets the words for the venue, to send or say
 * themselves (Plansy sends nothing), and a button to say they have told them.
 */
function HandOff({ booking }: { booking: Booking }) {
  const port = useBookings();
  const [busy, setBusy] = useState(false);
  // Which words were told: a note that comes later is a new one.
  const [told, setTold] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const handoff = booking.handoff;
  // Once told, only the desk's line is still true; the poll then brings the server's answer.
  const said = told !== null && handoff?.nameChange?.messageToSend === told;
  if (!handoff || (said && !handoff.withDesk)) return null;
  const change = said ? null : handoff.nameChange;
  const tell = async () => {
    setBusy(true);
    setErr(null);
    try {
      await port.tellNameChange?.(booking.planId, booking);
      setTold(change?.messageToSend ?? null);
    } catch (e) {
      setErr(bookingError(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={{ marginTop: 12, gap: 8 }} testID="handoff">
      <Notice tone="plain">{booking.canCancel === false ? handoff.line.replace(WITHDRAW_ADVICE, "") : handoff.line}</Notice>
      {change ? (
        <Card flat style={{ padding: 14, gap: 10 }}>
          <Text variant="label">{`Tell ${booking.details.venue} it's ${change.name} now`}</Text>
          <Text variant="body" color="text-2">{change.messageToSend}</Text>
          <Button variant="secondary" full icon="share-fat" onPress={() => void Share.share({ message: change.messageToSend })}>Share the message</Button>
          <Button full loading={busy} onPress={() => void tell()} testID="name-told">I've told them</Button>
        </Card>
      ) : null}
      {err ? <Notice tone="error">{err}</Notice> : null}
    </View>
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
