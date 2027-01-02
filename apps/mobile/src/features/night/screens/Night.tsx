/**
 * The plan card on the night (docs/product/11 screen 33; prototype "Plan day view"): where, when,
 * who, the booking code, directions and parking, ride links, reminders, the calendar file, share my
 * plan, the home-safe check, Square up, and the morning-after Take prompt. Opens from the saved
 * copy with no network (E12). Route: /plan/<id>/directions (B24's "leave now" link lands here).
 */
import { eventStatusWord, placeShutNotice } from "@tonightly/contracts";
import { Card, Chip, Icon, Notice, Sheet, Text, formatClock, useTheme } from "@tonightly/ui-native";
import { ORGANISER_BOOKS, WALK_IN_LINE } from "../../plan/booking/takes";
import { Button } from "../../plan/ui/Button";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Platform, View } from "react-native";
import { Screen } from "@/src/shell/Screen";
import { useLinesAbove } from "@/src/shell/LinesAbove";
import { useAnalytics, useShell } from "@/src/shell/Shell";
import { formatPhone } from "@/src/shell/phone";
import { Appear, Pressable, radius, Settle, SETTLE_MS, Skeleton, Steady, TELLS_MS, useHaptics, useHeld } from "@/src/ui";
import { overlineDay } from "../logic/dayLine";
import { dayText } from "../../plan/logic/time";
import { nightWords, useBookingWords } from "../../plan/booking/words";
import { CantMakeIt } from "../../plan/ui/parts";
import { buildIcs, eventNotes, icsFileName } from "../logic/calendar";
import { cardTimes, isOff, isOn, isOver, phaseOf, whoLine, type NightCard, type NightPhase } from "../logic/card";
import { askNoteText, askOffer, checkState, sharePlanMessage, homeSafeText, shareTripMessage, type TrustedContact } from "../logic/homeSafe";
import { directionsUrl, googleCalendarUrl, rideLinks, smsUrl, telUrl } from "../logic/links";
import { DEFAULT_TRAVEL_MIN, TRAVEL_CHOICES, leaveState } from "../logic/leave";
import { remindersFor, whenText } from "../logic/reminders";
import { whatsappToUrl, whatsappShareUrl } from "../../plan/logic/invite";
import { useNightPorts } from "../data/ports";
import { homeSafeRefusal } from "../data/homeSafeTell";
import { loadContact, loadTravel, saveTravel } from "../data/store";
import { useNight } from "../data/useNight";
import { useNightMarks } from "../data/useNightMarks";
import { useHomeSafe } from "../data/useHomeSafe";
import { LiveNightAlbum } from "../ui/Album";
import { liveOnWeb, useSpoken } from "../ui/spoken";
import { ActionTile, below, copyLine, Held, HELP, NightFrame, PlanHeader, Row, SavedCopyNotice, SectionLabel, StarPicker, TimelineRow, ToHomeSafe, TryOrCall, TWO_BUTTONS, useBack, useHeight, IconTile } from "../ui/parts";

export function PlanDirectionsScreen() {
  const { planId } = useLocalSearchParams<{ planId: string }>();
  const { now } = useNightPorts();
  const n = useNight(planId, { now });
  /** Where the way to Home safe stood while the plan was read. */
  const [stood, setStood] = useState<number | null>(null);
  return (
    <Steady help={HELP}><NightFrame n={n} back={`/plan/${planId}`} title="The night" testID="night" help={<ToHomeSafe planId={planId} />} onHelp={setStood}>
      {(card) => <Night card={card} n={n} stood={stood} />}
    </NightFrame></Steady>
  );
}

/** Ticks once a minute so "leave in 25 min" and the phase stay right while the screen is open. */
function useClock(now: () => number): number {
  const [t, setT] = useState(now);
  useEffect(() => {
    const id = setInterval(() => setT(now()), 60_000);
    return () => clearInterval(id);
  }, [now]);
  return t;
}

function minutesText(ms: number): string {
  const m = Math.max(1, Math.round(ms / 60000));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  if (h >= 24) {
    const d = Math.round(h / 24);
    return `${d} day${d === 1 ? "" : "s"}`;
  }
  const r = m % 60;
  return r ? `${h} h ${r} min` : `${h} h`;
}

/**
 * The one line that changes with the clock. From two hours before the start it says when to leave,
 * worked out from the trip time the person gave (45 minutes until they do).
 */
function phaseLine(card: NightCard, phase: NightPhase, now: number, travel: number | null, early: boolean): { text: string; icon: "clock" | "car-simple" | "moon-stars" | "warning" | "check-circle"; leaveNow?: boolean } | null {
  const t = cardTimes(card);
  // The night is on, and the time on the card is still to come: this person may still have to leave.
  switch (early ? "soon" : phase) {
    case "called_off":
      return { text: "This plan was called off.", icon: "warning" };
    case "ahead":
    case "today":
      return t ? { text: `Starts in ${minutesText(t.start - now)}`, icon: "clock" } : null;
    case "soon": {
      const l = leaveState(card, travel, now);
      if (!t || !l || l.kind === "started") return null;
      if (l.kind === "later") return { text: `Leave in about ${minutesText(l.inMs)}, at ${whenText(l.at, card.planDate, card.tz)}, to be there on time`, icon: "car-simple" };
      return { text: `Leave now. Starts in ${minutesText(l.startsInMs)}.`, icon: "car-simple", leaveNow: true };
    }
    case "on":
      return { text: "It's on now. Have a good one.", icon: "moon-stars" };
    case "ended":
      return { text: "The planned end has passed. Get home safe.", icon: "moon-stars" };
    case "after":
      return { text: card.endKnown ? "The planned end has passed. Get home safe." : "It's on now. Have a good one.", icon: "moon-stars" };
    case "morning":
    case "past":
      return { text: "That's a wrap.", icon: "check-circle" };
    default:
      return null;
  }
}

function overline(card: NightCard, now: number, past: boolean): string {
  if (!card.planDate) return card.title;
  // The time is on the next line; this says which day, and whether it's booked.
  const label = past ? dayText(card.planDate) : overlineDay(card.planDate, new Date(now), card.tz);
  return card.booking?.confirmed ? `${label} · Booked` : label;
}

function Night({ card, n, stood }: { card: NightCard; n: ReturnType<typeof useNight>; stood: number | null }) {
  const router = useRouter();
  const c = useTheme().colors;
  const analytics = useAnalytics();
  const words = useBookingWords();
  const { device, now: nowFn } = useNightPorts();
  const now = useClock(nowFn);
  const goBack = useBack(`/plan/${card.planId}`);
  const { kv } = useShell();
  const [sheet, setSheet] = useState<null | "directions" | "ride" | "share" | "calendar">(null);
  const [contact, setContact] = useState<TrustedContact | null | undefined>(undefined);
  const [calNote, setCalNote] = useState<string | null>(null);
  const [travel, setTravel] = useState<number | null>(null);
  const [askNote, setAskNote] = useState<{ text: string; sent: boolean } | null>(null);
  // How high each part is, so that what stands under it knows when it has moved.
  const [headHigh, onHead] = useHeight();
  const [nowHigh, onNow] = useHeight();
  const [wayHigh, onWay] = useHeight();
  const [tilesHigh, onTiles] = useHeight();
  const [cardHigh, onCard] = useHeight();
  const [above, onAbove] = useHeight();
  const [crewHigh, onCrew] = useHeight();
  /** With the lines above every page. What only those move is not held here: `Steady` holds the places where another button stood, and no more. */
  const fromTop = below(useLinesAbove(), headHigh);

  const home = useHomeSafe(card, now);
  const { s: homeSafe, reload: readHome } = home;
  useFocusEffect(readHome);
  // Read again each time this screen comes back into view (after Home safe, for example).
  useFocusEffect(
    useCallback(() => {
      let live = true;
      void loadContact(kv, card.myId).then((x) => live && setContact(x));
      void loadTravel(kv, card.myId, card.planId).then((x) => live && setTravel(x));
      return () => {
        live = false;
      };
    }, [kv, card.myId, card.planId]),
  );

  const phase = phaseOf(card, now);
  const changed = eventStatusWord(card.eventStatus);
  // The night is on until 6am; only then is it over. `late`: from its planned end on.
  const on = isOn(phase);
  const over = isOver(phase);
  const late = phase === "after" || phase === "ended" || over;
  /** Words speak of a plan that was: from 6am, or from the planned end of one that ends in the day. */
  const past = phase === "ended" || over;
  const start = cardTimes(card)?.start ?? null;
  /** The night is on and this table, or this start, is still to come: somebody is there already. */
  const early = phase === "on" && start !== null && now < start;
  const host = card.people.find((p) => p.organiser);
  // Once the night has been, whether the place is open no longer matters.
  const closed = phase === "called_off" || phase === "not_decided" || late || !card.venue ? null : placeShutNotice(card.venue.name, card.placeStatus, host?.me ? undefined : host?.name ?? "the organiser");
  // "Leave now" for an event that is off, or a place that is shut, would send someone out for nothing.
  const off = isOff(late ? { eventStatus: card.eventStatus } : card);
  const line = off ? null : phaseLine(card, phase, now, travel, early);
  const pickTravel = (min: number) => {
    setTravel(min);
    void saveTravel(kv, card.myId, card.planId, min).catch(() => undefined);
  };
  // Its day has come and nobody wrote down an hour: people may be there already.
  const unknownHour = phase === "today" && start === null;
  // Who is here and who is home safe: only once the plan is decided, and not from the saved copy.
  const marks = useNightMarks(card.planId, (phase === "soon" || on || over || unknownHour) && !n.fromCache);
  const v = card.venue;
  const b = card.booking;
  const me = card.people.find((p) => p.me);
  const calledOff = phase === "called_off";
  const reminders = calledOff ? [] : remindersFor(card, now, { homeSafeAt: homeSafe?.on ? homeSafe.at : null });
  const decided = phase !== "not_decided";
  const hasTime = cardTimes(card) !== null;
  const hs = homeSafe ? checkState(homeSafe, now) : "off";
  const onTheNight = decided && !calledOff && (phase === "soon" || on || over || unknownHour);
  // "Home safe?" to the crew (T42): once the night has started, not from the saved copy, and only while
  // someone else still in hasn't said they're home.
  /** What moves the whole page, or puts the ways somewhere else on it. */
  const page = `${on}|${calledOff}`;
  // The ways to help take no press in the second after they moved, each by where it stands itself.
  const wayAt = calledOff ? headHigh : on ? below(headHigh, nowHigh) : below(headHigh, cardHigh, v ? tilesHigh : 0);
  const wayHeld = useHeld(wayAt, page, { first: stood === null ? 0 : SETTLE_MS, was: stood });
  const tilesHeld = useHeld(on ? below(headHigh, nowHigh, wayHigh) : below(headHigh, cardHigh), page, { first: SETTLE_MS, was: on ? below(stood, wayHigh) : null });
  // "Ride" went, or "WhatsApp" came for "Call": the tiles after the first stand somewhere else in their row.
  const rowHeld = useHeld(null, `${closed !== null}|${!v?.phone && !!v?.whatsapp}`);
  const goingHeld = useHeld(below(headHigh, nowHigh, wayHigh, v ? tilesHigh : 0), page, { first: SETTLE_MS, was: below(stood, wayHigh, v ? tilesHigh : 0) });
  const crewRoom = onTheNight ? crewHigh : 0;
  // What can be pressed on the card moves with its height too: a line that comes late stands above it.
  const cardHeld = useHeld(below(headHigh, on ? above : 0, on ? crewRoom : 0, cardHigh), `${page}|${over}`, { first: on || stood === null ? 0 : TELLS_MS });
  const restHeld = useHeld(below(headHigh, above, crewRoom, on ? cardHigh : 0), `${page}|${over}`);
  const askable = decided && !calledOff && !n.fromCache && !early && (on || phase === "morning");
  const ask = askOffer(card.people, marks.view, now);
  // "I'm home" from this phone, or from another one or the website.
  const homeSaid = hs === "done" || !!marks.view?.me.homeSafeAt;
  const homeTone = homeSafe?.told || hs !== "done" ? "success" : "plain";
  const homeLine = hs === "done" ? home.doneLine : "Your crew can see it on the night card. Sleep well.";
  /** What else there is to say when the crew was not told. */
  const homeMore = homeSaid && hs === "done" ? `${home.doneParts.more ?? ""}${home.unsaved && contact ? ` Call and Text above reach ${contact.name || "your trusted contact"}.` : ""}` || null : null;
  useSpoken(homeSaid && (home.busy || home.note || home.unsaved) ? `You're home. ${homeLine}` : null, home.busy || (homeSaid && home.note !== null));
  /** What is so with the home safe check, for the way to it. */
  const homeDetail = homeSaid && hs !== "done" ? "You're home. Your crew knows." : over && !homeSaid ? "Not said yet that you're home? You can still tell your crew." : hs === "off" ? "The check is off. Turn it on and we ask if you got home." : hs === "done" ? (homeSafe?.told ? "You're home. Your crew knows." : homeSafeRefusal(card.myId, card.planId) ? "You're home. Your crew wasn't told." : home.unsaved ? "Your crew wasn't told." : "You're home. Not posted to your crew yet.") : homeSafe?.at ? `The check is on: ${whenText(homeSafe.at, card.planDate, card.tz)}` : "The check is on.";
  const play = useHaptics();
  const askCrew = async () => {
    setAskNote(null);
    const r = await marks.askCrew();
    if (!r) return;
    if (r.outcome === "sent") play("success");
    setAskNote({ text: askNoteText(r, card), sent: r.outcome === "sent" });
  };
  const canBook = !calledOff && !late && !closed && !!v?.takesBookings && card.status !== "booked" && card.status !== "booking";
  const nameOf = (id: string) => (id === card.myId ? "You" : card.people.find((p) => p.id === id)?.name ?? "A friend");
  // "We're here" ticks at once and is taken back if the server says no (M8-05). The crew is only said
  // to see it once the server has it.
  const hereSaved = !!marks.view?.me.hereAt;
  // The error tap is for this screen only: felt somewhere else it says nothing. The words wait here.
  const onScreen = useRef(true);
  useEffect(() => {
    onScreen.current = true;
    return () => void (onScreen.current = false);
  }, []);
  const sayHere = async () => {
    if (marks.hereBusy) return;
    play("success");
    if ((await marks.imHere()) === false && onScreen.current) play("error");
  };
  useSpoken(marks.hereError ?? (hereSaved ? "You're here. Your crew can see it." : marks.hereBusy ? "You're here. Sending to your crew…" : null), marks.hereBusy || marks.hereError !== null);
  useSpoken(marks.askBusy ? "Sending to your crew…" : marks.askError ?? askNote?.text ?? null, true);
  const hereNow = marks.view?.here.map((x) => x.userId) ?? [];
  if (marks.view && marks.hereBusy && !hereNow.includes(card.myId)) hereNow.push(card.myId);

  const here = hereSaved || marks.hereBusy;
  /** "We're here" that did not go. Below the ways home while the night is on, so it pushes none of them down. */
  const hereFailed = !here && marks.hereError ? <View testID="here-error"><Notice tone="error">{marks.hereError}</Notice></View> : null;
  /** "We're here", or that it is said. Both 52 high, so what stands under them stays where it is. `main`: first on the page while the night is on. */
  const hereBlock = (as: "main" | "quiet") => (
    here ? (
      <View style={as === "main" ? { minHeight: 52, justifyContent: "center" } : null} aria-live={liveOnWeb()}>
        <Notice tone="success" icon="check-circle">
          {hereSaved ? "You're here. Your crew can see it." : (
            <Text variant="caption" color="inherit" weight={500} style={{ color: c.text, fontSize: 13, lineHeight: 18 }}>{"You're here. "}<Text variant="caption" color="muted" testID="here-sending">Sending to your crew…</Text></Text>
          )}
        </Notice>
      </View>
    ) : as === "main" || phase === "soon" || unknownHour ? (
      <Button full variant={as === "main" && !late ? "primary" : "secondary"} haptic="none" onPress={() => void sayHere()} testID="were-here">{marks.hereError ? "Try again: We're here" : "We're here"}</Button>
    ) : null
  );
  /** "Home safe?" to the crew. It leads once this person is home and somebody else is not. */
  const askBlock = (variant: "primary" | "secondary") => (
    <>
      {askable && ask.kind === "ready" ? (
        <View style={{ gap: 6 }} testID="ask-crew">
          <Button full variant={variant} loading={marks.askBusy} onPress={() => void askCrew()} testID="ask-crew-go">Ask the crew: home safe?</Button>
          {marks.askBusy ? <Text variant="caption" color="muted" testID="ask-sending" aria-live={liveOnWeb()}>Sending to your crew…</Text> : null}
          <Text variant="caption" color="muted">{`A Plansy notification to the ${ask.notHome === 1 ? "friend" : `${ask.notHome} friends`} with the app still in who haven't said they're home. It reaches them only if their notifications are on.${ask.guests ? " Guests without the app aren't asked: message them yourself." : ""} Plansy doesn't check on anyone by itself.`}</Text>
        </View>
      ) : null}
      {askable && ask.kind === "guests" ? (
        <Text variant="caption" color="muted" testID="ask-guests">Guests without the app {"aren't"} asked: message them yourself.</Text>
      ) : null}
      {askable && ask.kind === "wait" && !askNote ? (
        <Text variant="caption" color="muted" testID="ask-wait">{`Your crew was asked at ${whenText(ask.lastAt, card.planDate, card.tz)}. You can ask again at ${whenText(ask.nextAt, card.planDate, card.tz)}.`}</Text>
      ) : null}
      {askNote ? <View testID="ask-note"><Notice tone={askNote.sent ? "success" : "plain"}>{askNote.text}</Notice></View> : null}
      {marks.askError ? <View testID="ask-error"><Notice tone="error">{marks.askError}</Notice></View> : null}
    </>
  );

  /** Opens another app. Tracks the kind only (never the address or a number). */
  const open = async (url: string, what: "directions" | "ride" | "phone_call" | "share") => {
    const refs = { planId: card.planId };
    if (what === "ride") analytics.track("ride_link_tapped", {}, refs);
    else if (what === "share") analytics.track("share_to_whatsapp", { what: "plan" }, refs);
    else {
      if (what === "directions" && line?.leaveNow) analytics.track("leave_now_tapped", {}, refs);
      analytics.track("outbound_link_tapped", { kind: what, affiliate: false }, refs);
    }
    await device.open(url);
  };

  const addToCalendar = async () => {
    setCalNote(null);
    const ics = buildIcs(card, now);
    if (!ics) return;
    const ok = await device.calendarFile(icsFileName(card), ics);
    if (ok) {
      setCalNote("Calendar file ready. Open it to add the plan.");
      return;
    }
    const g = googleCalendarUrl(card, eventNotes(card));
    if (g) await device.open(g);
  };

  const shareText = sharePlanMessage(card, me?.name ?? null);
  const tripText = shareTripMessage(v?.name ?? null, me?.name ?? null);

  /** The venue: the way there, a ride to it, its number. */
  const tiles = v && !calledOff ? (
    <Held held={tilesHeld} part={onTiles} testID="night-tiles">
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
      <ActionTile icon="navigation-arrow" label="Directions" onPress={() => setSheet("directions")} testID="act-directions" />
      {closed ? null : <ActionTile held={rowHeld} icon="car-simple" label="Ride" onPress={() => setSheet("ride")} testID="act-ride" />}
      {!v.phone && v.whatsapp
        ? <ActionTile held={rowHeld} icon="whatsapp-logo" label="WhatsApp" onPress={() => void open(whatsappToUrl(v.whatsapp!, ""), "phone_call")} testID="act-whatsapp" />
        : <ActionTile held={rowHeld} icon="device-mobile" label="Call" disabled={!v.phone} onPress={() => v.phone && void open(telUrl(v.phone), "phone_call")} testID="act-call" />}
      <ActionTile held={rowHeld} icon="clock" label="Calendar" disabled={!hasTime} onPress={() => void addToCalendar()} testID="act-calendar" />
    </View>
    </Held>
  ) : null;
  const calSaid = calNote ? <View style={{ marginTop: 10 }}><Notice tone="success">{calNote}</Notice></View> : null;
  // Going home (T42): once the night is under way. Ride apps open with no drop-off.
  const goingHome = decided && on ? (
    <>
      <SectionLabel>Going home</SectionLabel>
      <View style={{ gap: 8 }} testID="going-home">
        <View style={{ flexDirection: "row", gap: 8 }}>
          {rideLinks(v, { home: true }).map((r) => (
            <Button key={r.key} style={{ flex: 1 }} size="sm" variant="secondary" icon="car-simple" onPress={() => void open(r.url, "ride")} testID={`going-home-ride-${r.key}`}>{r.label}</Button>
          ))}
        </View>
        <Text variant="caption" color="muted">Set where you're going in the ride app: Plansy never asks where you live.</Text>
        <View style={{ gap: 8, marginTop: 6 }} testID="share-trip">
          <Text variant="label">Share my trip</Text>
          <View style={{ padding: 12, borderRadius: 12, backgroundColor: c["surface-2"] }}><Text variant="caption" testID="share-trip-text">{tripText}</Text></View>
          {/* One pair takes the other's place when the contact changes. Not read yet: neither. */}
          {contact === undefined ? <Skeleton height={44} radius={radius.pill} /> : <Settle ms={TELLS_MS} first={false} what={contact?.phone ?? ""}>{contact ? (
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Button style={{ flex: 1 }} size="sm" variant="secondary" icon="whatsapp-logo" onPress={() => void open(whatsappToUrl(contact.phone, tripText), "share")} testID="trip-contact-whatsapp">{`WhatsApp ${contact.name || formatPhone(contact.phone)}`}</Button>
              <Button style={{ flex: 1 }} size="sm" variant="secondary" onPress={() => void open(smsUrl(contact.phone, tripText), "share")} testID="trip-contact-sms">Text instead</Button>
            </View>
          ) : (
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Button style={{ flex: 1 }} size="sm" variant="secondary" icon="whatsapp-logo" onPress={() => void open(whatsappShareUrl(tripText), "share")} testID="trip-whatsapp">Pick a WhatsApp chat</Button>
              <Button style={{ flex: 1 }} size="sm" variant="secondary" onPress={() => void open(smsUrl(null, tripText), "share")} testID="trip-sms">Send a text</Button>
            </View>
          )}</Settle>}
          <Text variant="caption" color="muted">Plansy doesn't share where you are and tells nobody by itself. For live location, use the ride app's own "share trip" or WhatsApp.</Text>
        </View>
      </View>
    </>
  ) : null;
  /** Who is here and home, and the ask. What is sent to the crew takes no press in the second after it appeared or moved. */
  const crew = onTheNight ? (
    <View {...onCrew}>
      <SectionLabel>On the night</SectionLabel>
      <Settle ms={TELLS_MS} testID="on-the-night" what={`${fromTop}|${above}|${on}|${here}|${hereNow.length}|${marks.view?.homeSafe.length}|${ask.kind}|${askable}`} style={{ gap: 8 }}>
        {on ? null : hereBlock("quiet")}
        {on ? null : hereFailed}
        {hereNow.length ? <Text variant="caption" color="muted" testID="here-list">{`Here now: ${hereNow.map(nameOf).join(", ")}`}</Text> : null}
        {marks.view && marks.view.homeSafe.length ? <Text variant="caption" color="muted" testID="home-safe-list">{`Home safe: ${marks.view.homeSafe.map((x) => nameOf(x.userId)).join(", ")}`}</Text> : null}
        {askBlock(on && homeSaid ? "primary" : "secondary")}
        {marks.error && !marks.view ? (
          <View style={{ gap: 6 }} testID="marks-error">
            <Notice tone="warning" icon="wifi-slash">{"Can't check who's here right now."}</Notice>
            <Button size="sm" variant="secondary" onPress={marks.reload} testID="marks-retry">Try again</Button>
          </View>
        ) : null}
      </Settle>
    </View>
  ) : null;

  return (
    <Screen testID="night">
      <View {...onHead}><PlanHeader title={card.title} sub={n.fromCache ? copyLine(card.savedAt, now) : card.planDate ? dayText(card.planDate) : null} onBack={goBack}
        right={decided && !calledOff && !past && v ? <Pressable role="button" aria-label="Share my plan" onPress={() => setSheet("share")} style={{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: c["surface-2"] }} testID="open-share"><Icon name="share-fat" size={20} color={c.text} /></Pressable> : undefined} /></View>
      {/* While people may be out: the two buttons, then every way to help, then the rest. Nothing that comes late stands above them. */}
      {decided && on ? (
        <View {...onAbove} style={{ marginBottom: 14 }} testID="night-help">
          <View {...onNow}>
          <Settle ms={TELLS_MS} testID="night-now" what={`${fromTop}|${here}|${homeSaid}|${homeSafe === null}|${home.again}`} style={{ gap: 8, minHeight: TWO_BUTTONS, marginBottom: 8 }}>
            {homeSaid ? (
              // In the room of both buttons.
              <View style={{ minHeight: TWO_BUTTONS, justifyContent: "center", gap: home.unsaved ? 0 : 8, borderRadius: 16, backgroundColor: c[homeTone === "success" ? "success-soft" : "surface-2"] }} testID="night-home-done">
                {/* One sentence. The rest stands under the ways home: with large letters it pushed Directions, Ride and Call down. */}
                <Notice tone={homeTone} icon="check-circle">{`You're home. ${hs === "done" ? home.doneParts.what : homeLine}`}</Notice>
                {hs === "done" && home.again ? home.unsaved ? <TryOrCall small onAgain={() => void home.tellAgain()} contact={contact} text={homeSafeText(me?.name ?? null)} testID={`night-${home.again}`} /> : <Button full variant="secondary" onPress={() => void home.tellAgain()} testID={`night-${home.again}`}>{home.again === "check-again" ? "Check again" : "Try again now"}</Button> : null}
              </View>
            ) : (
              <>
                {hereBlock("main")}
                {homeSafe === null ? <Skeleton height={52} radius={radius.pill} />
                  : <Button full variant={here || late ? "primary" : "secondary"} loading={home.busy} onPress={() => void home.imHome()} testID="night-im-home">I'm home safe</Button>}
              </>
            )}
          </Settle>
          </View>
          {/* When what stands above grows, as after a tap that failed, each of these moves, and takes no press for a second. */}
          <View testID="night-ways">
            <Held held={wayHeld} part={onWay} high={wayHigh} testID="night-way"><ToHomeSafe planId={card.planId} detail={homeSaid || homeSafe?.on ? homeDetail : undefined} /></Held>
            {tiles}
            {goingHome ? <Held held={goingHeld} testID="night-going">{goingHome}</Held> : null}
          </View>
          {/* What a tap here did stands below the ways home, so it pushes none of them down. */}
          {calSaid}
          {hereFailed || homeMore || (homeSaid && home.note?.tone === "error") ? (
            <View style={{ gap: 8, marginTop: 14 }}>
              {homeMore ? <View testID="night-home-more"><Notice tone="plain">{homeMore}</Notice></View> : null}
              {hereFailed}
              {homeSaid && home.note?.tone === "error" ? <View testID="night-home-note"><Notice tone="error">{home.note.text}</Notice></View> : null}
            </View>
          ) : null}
        </View>
      ) : calledOff ? <Held held={wayHeld} style={{ marginBottom: 14 }} testID="night-way"><ToHomeSafe planId={card.planId} detail={homeSaid || homeSafe?.on ? homeDetail : undefined} /></Held> : null}

      <Appear>
        {!decided ? (
          <View style={{ gap: 12 }} testID="night-not-decided">
            <Notice tone="plain" icon="clock">The crew is still deciding. The plan card fills in once it's on.</Notice>
            <Button full onPress={() => router.push(`/plan/${card.planId}` as never)}>Back to the plan</Button>
          </View>
        ) : (
          <>
            {on ? crew : null}
            <View {...(on ? null : onAbove)}>
            <Held held={cardHeld} part={onCard} testID="night-card-part">
            {over && v && me?.state === "in" ? (
              <Card style={{ padding: 16, marginBottom: 14 }}>
                <View testID="take-prompt" style={{ gap: 10, alignItems: "center" }}>
                  <Text variant="title-3" heading>{`How was ${v.name}?`}</Text>
                  <Text variant="caption" color="muted">One tap to rate. Add a few words or a voice note after.</Text>
                  <StarPicker label={`Rate ${v.name}`} onPick={(stars) => {
                    router.push(`/plan/${card.planId}/take?rating=${stars}` as never);
                  }} />
                </View>
              </Card>
            ) : null}

            <Card style={{ padding: 18 }}>
              <View testID="night-card" style={{ gap: 6 }}>
                <Text variant="caption" color="muted" weight={700}>{overline(card, now, past)}</Text>
                <Text variant="title-1" heading testID="night-venue">{v?.name ?? "Place to be confirmed"}</Text>
                <Text variant="body" color="text-2" testID="night-when">
                  {[
                    card.startMin !== null ? `${card.timeFrom === "window" ? "From " : ""}${formatClock(card.startMin)}` : null,
                    b?.confirmed ? `Table for ${b.partySize}` : whoLine(card, past),
                  ].filter(Boolean).join(" · ")}
                </Text>
                {changed && !calledOff ? <View testID="event-changed" style={{ marginTop: 8 }}><Notice tone="warning">{`${changed}. The event page says so now. Check before you go.`}</Notice></View> : null}
                {closed ? <View testID="place-closed" style={{ marginTop: 8 }}><Notice tone="warning">{closed}</Notice></View> : null}
                {line ? (
                  <View style={{ gap: 8, marginTop: 8 }}>
                    <View style={{ flexDirection: "row", gap: 10, alignItems: "center", padding: 12, borderRadius: 14, backgroundColor: c["surface-2"] }} testID="phase-line">
                      <Icon name={line.icon} size={20} color={c["primary-text"]} />
                      <Text variant="label" style={{ flex: 1 }}>{line.text}</Text>
                    </View>
                    {line.leaveNow && v ? <Button full variant={early ? "secondary" : "primary"} icon="navigation-arrow" onPress={() => setSheet("directions")} testID="leave-now-go">Leave now: directions</Button> : null}
                  </View>
                ) : null}
                <View style={{ height: 1, backgroundColor: c.line, marginVertical: 10 }} />
                {b?.confirmed ? (
                  <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }} testID="booking-block">
                    <View style={{ flex: 1 }}>
                      <Text variant="caption" color="muted">Booking code</Text>
                      <Text variant="title-3" testID="booking-code" style={{ fontFamily: Platform.select({ ios: "Menlo", android: "monospace", default: "monospace" }) }}>{b.code ?? "None given"}</Text>
                      <Text variant="caption" color="muted">{b.by === "tilly" ? "Booked by Tilly on WhatsApp" : "Booked directly with the venue"}{b.name ? ` · name ${b.name}` : ""}</Text>
                    </View>
                    {b.freeCancelUntil ? (
                      <View style={{ alignItems: "flex-end" }}>
                        <Text variant="caption" color="muted">Free cancellation</Text>
                        <Text variant="label">{b.freeCancelUntil}</Text>
                      </View>
                    ) : null}
                  </View>
                ) : (
                  <View style={{ gap: 8 }} testID="not-booked">
                    <Text variant="label">{b ? (b.by === "tilly" ? nightWords(b, !!me?.organiser) : words.ownWaiting(b.state)) : card.status === "booked" ? "This plan is marked as booked. The booking isn't saved on this phone." : card.status === "booking" ? "A booking is being sorted. It isn't saved on this phone." : v?.walkIn ? WALK_IN_LINE : "No booking saved on this phone."}</Text>
                    {!calledOff && !late && (b || (canBook && me?.organiser)) ? (
                      // 44 to tap, in the room of 38: the tiles under it stand no lower for it.
                      <Button style={{ marginVertical: -3 }} variant="secondary" size="sm" onPress={() => router.push(`/plan/${card.planId}/booking` as never)} testID="go-booking">{b ? "See the booking" : "Book it"}</Button>
                    ) : null}
                  </View>
                )}
              </View>
            </Card>

            </Held>

            {/* The same row as while it is on, under the tiles: from the day before to the morning after. What the calendar said comes under it. */}
            {on || calledOff ? null : <>{tiles}<Held held={wayHeld} style={{ marginTop: 12 }} testID="night-way"><ToHomeSafe planId={card.planId} detail={homeSafe || homeSaid ? homeDetail : undefined} /></Held>{calSaid}</>}
            {/* Only the organiser can book. Said under the ways to help, so it pushes none of them down. */}
            {!b && canBook && !me?.organiser ? <Text variant="caption" color="muted" style={{ marginTop: 10 }} testID="organiser-books">{ORGANISER_BOOKS}</Text> : null}
            </View>
            {on ? null : crew}
            <Held held={restHeld} testID="night-rest">

            {v && !calledOff ? (
              <>
                <SectionLabel>Getting there</SectionLabel>
                <Row left={<IconTile icon="map-pin" />} title={v.address ?? "Address not listed yet"} detail={v.address ? null : "Use Directions: the map has the pin."} testID="address" />
                <Row left={<IconTile icon="car-simple" tone="plain" />} title={v.parking ? `Parking: ${v.parking}` : "Parking: not known yet"}
                  detail={v.parking ? null : v.phone ? "Ask the venue when you call." : v.whatsapp ? "Ask the venue on WhatsApp." : "Ask the venue before you go."} testID="parking" />
                {v.phone && v.whatsapp ? <Button size="sm" style={{ marginTop: 10, alignSelf: "flex-start" }} variant="secondary" icon="whatsapp-logo" onPress={() => void open(whatsappToUrl(v.whatsapp!, ""), "phone_call")} testID="act-whatsapp">Message them on WhatsApp</Button> : null}
                {v.credits.length ? <Text variant="caption" color="muted" style={{ marginTop: 6 }}>{`Place details: ${v.credits.join(", ")}`}</Text> : null}
              </>
            ) : null}

            {hasTime && !calledOff && !late && (phase !== "on" || early) && !closed ? (
              <View testID="travel" style={{ gap: 8, marginTop: 10 }}>
                <Text variant="caption" color="muted">{`How long does it take you to get there? We use it for "leave now".${travel === null ? ` Until you say, we use ${DEFAULT_TRAVEL_MIN} minutes.` : ""}`}</Text>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                  {TRAVEL_CHOICES.map((m) => (
                    <Chip key={m} selectedLook="soft" selected={(travel ?? DEFAULT_TRAVEL_MIN) === m} onPress={() => pickTravel(m)}>{`${m} min`}</Chip>
                  ))}
                </View>
              </View>
            ) : null}

            <SectionLabel>{`${past ? "Who was in" : "Who's coming"} · ${whoLine(card, past)}`}</SectionLabel>
            {card.people.filter((p) => p.state !== "invited").map((p) => (
              <Row key={p.id} title={`${p.name}${p.me ? " (you)" : ""}`}
                detail={p.state === "in" ? `${past ? "In" : "Coming"}${p.organiser ? " · organiser" : ""}` : p.state === "maybe" ? "Maybe" : past ? "Couldn't make it" : "Can't make it"}
                detailTone={p.state === "in" ? "success" : p.state === "out" ? "warning" : "muted"} testID={`person-${p.id}`} />
            ))}

            {reminders.length && !late ? (
              <>
                <SectionLabel>Reminders</SectionLabel>
                <View testID="reminders">
                  {reminders.map((r) => <TimelineRow key={r.key} title={r.title} detail={r.detail} when={whenText(r.at, card.planDate, card.tz)} state={r.state} testID={`reminder-${r.key}`} />)}
                </View>
                <Text variant="caption" color="muted" style={{ marginTop: 4 }}>Change what you get in Me, Settings, Notifications.</Text>
              </>
            ) : null}

            {over ? (
              <>
                <SectionLabel>After</SectionLabel>
                <Row left={<IconTile icon="users-three" />} title="Square up" detail="Split the bill. Pay the organiser from your own M-Pesa."
                  onPress={() => router.push(`/plan/${card.planId}/square-up` as never)} testID="go-square-up" right={<Icon name="caret-right" size={18} color={c["text-muted"]} />} />
              </>
            ) : null}
            {/* pt41: the shared album once the plan has happened (not from the saved copy). */}
            {card.status === "happened" && !n.fromCache ? <LiveNightAlbum planId={card.planId} /> : null}

            {!late && !n.fromCache ? <CantMakeIt plan={{ id: card.planId, myState: card.myState, status: card.status }} onChanged={() => void n.q.refresh()} /> : null}
            <View style={{ marginTop: 18 }}><SavedCopyNotice n={n} now={now} /></View>
            </Held>
          </>
        )}
      </Appear>

      <Sheet open={sheet === "directions"} title="Directions" onClose={() => setSheet(null)}>
        {v ? (
          <View style={{ gap: 10 }} testID="directions-sheet">
            <Text variant="body" color="text-2">{`To ${v.name}${v.address ? `, ${v.address}` : ""}.`}</Text>
            <Button full icon="navigation-arrow" onPress={() => void open(directionsUrl(v, "google"), "directions")} testID="maps-google">Google Maps</Button>
            {Platform.OS !== "android" ? <Button full variant="secondary" onPress={() => void open(directionsUrl(v, "apple"), "directions")} testID="maps-apple">Apple Maps</Button> : null}
            {v.lat === null ? <Notice tone="plain">We don't have a map pin for this place, so the map searches by name and address.</Notice> : null}
          </View>
        ) : null}
      </Sheet>

      <Sheet open={sheet === "ride"} title="Get a ride" onClose={() => setSheet(null)}>
        {v ? (
          <View style={{ gap: 10 }} testID="ride-sheet">
            {rideLinks(v).map((r) => (
              <Button key={r.key} full variant={r.key === "uber" ? "primary" : "secondary"} onPress={() => void open(r.url, "ride")} testID={`ride-${r.key}`}>
                {r.fillsDropOff ? `${r.label} to ${v.name}` : `Open ${r.label}`}
              </Button>
            ))}
            <Text variant="caption" color="muted">{`Bolt and Little open without the drop-off, so type ${v.address ? `"${v.address}"` : `"${v.name}"`}. Share your trip with someone you trust from the ride app.`}</Text>
          </View>
        ) : null}
      </Sheet>

      <Sheet open={sheet === "share"} title="Share my plan" onClose={() => setSheet(null)}>
        <View style={{ gap: 10 }} testID="share-sheet">
          <Text variant="body" color="text-2">Send where you'll be and until when to someone you trust. It's a message from your own phone: Plansy doesn't track where you are.</Text>
          <View style={{ padding: 12, borderRadius: 12, backgroundColor: c["surface-2"] }}><Text variant="caption" testID="share-text">{shareText}</Text></View>
          {contact ? (
            <>
              <Button full variant="whatsapp" icon="whatsapp-logo" onPress={() => void open(whatsappToUrl(contact.phone, shareText), "share")} testID="share-contact-whatsapp">{`WhatsApp ${contact.name || formatPhone(contact.phone)}`}</Button>
              <Button full variant="secondary" onPress={() => void open(smsUrl(contact.phone, shareText), "share")} testID="share-contact-sms">{`Text ${contact.name || formatPhone(contact.phone)}`}</Button>
            </>
          ) : (
            <Button full variant="whatsapp" icon="whatsapp-logo" onPress={() => void open(whatsappShareUrl(shareText), "share")} testID="share-whatsapp">Pick a WhatsApp chat</Button>
          )}
          <Button full variant="ghost" onPress={() => void device.share(shareText, "My plan")} testID="share-other">Other apps</Button>
          {!contact ? <Button full variant="ghost" onPress={() => { setSheet(null); router.push(`/plan/${card.planId}/home-safe` as never); }} testID="set-contact">Save a trusted contact</Button> : null}
          <Text variant="caption" color="muted">For live location, share it from WhatsApp. It stops when you say.</Text>
        </View>
      </Sheet>
    </Screen>
  );
}
