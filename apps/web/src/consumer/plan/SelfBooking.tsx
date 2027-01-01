"use client";
// The organiser's self-booking screen (plan/12 section 3, screens 31 and 31b). They book the table
// themselves, by message, call or walk-in, and record it here. Then "Did <place> say yes?" with
// the answers the API takes: Yes, No, Another time. Plansy sends nothing to the venue: "Message them"
// opens the organiser's own WhatsApp with the words written, and nothing is recorded until they say
// they sent it.
// After a hand-off (a person on the desk, or a new organiser) it says so, in the API's own words.
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Text } from "@tonightly/ui-web/v2";
import type { ResponseOf, SelfRoute } from "@tonightly/contracts";
import { API_URL } from "../lib/config";
import { CITY_TZ, cityParts } from "../lib/format";
import { cityDate, wallToIso } from "../lib/time";
import { errorText, useSession } from "../session/SessionProvider";
import { ActionButton, Card, ErrorState, Heading, LinkButton, Notice, TextField, Toggle } from "./kit";
import { PageShape } from "./PageShape";
import type { callSelf as CallSelf } from "./selfBookingCalls";
import { phaseOf, type SelfBooking } from "./selfBookingPhase";
import { isShut, planTitle, type Plan } from "./words";

// Loaded on the first call, not with the page: it keeps the first screen under its limit.
const callSelf: typeof CallSelf = async (...args) => (await import("./selfBookingCalls")).callSelf(...args);

/** What the venue's own page gives us: how to reach it, and whether it is shut. */
type Contact = Pick<ResponseOf<"getPlace">["place"], "phone" | "whatsapp"> & { status?: string };
/** The organiser opened their WhatsApp, or copied `words`, for a table of `size` at `slot` at this place. It does not mean they sent them. */
type Opened = { how: "whatsapp" | "copy"; size: number; slot: string; words: string; placeId: string | null };
export type SelfBookingInitial = { plan: Plan; placeId: string | null; placeName: string | null; booking: SelfBooking | null; contact?: Contact; opened?: Opened; error?: string; refusal?: string };

const hhmm = (iso: string) => {
  const p = cityParts(new Date(iso), CITY_TZ);
  return `${String(p.hh).padStart(2, "0")}:${String(p.mm).padStart(2, "0")}`;
};
const minutesOf = (t: string) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(t);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};
const whenText = (iso: string) => new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true, timeZone: CITY_TZ }).format(new Date(iso));

/** What to tap once the organiser has asked the venue. Each one is their own word that they did it. */
const ROUTES: Array<{ route: SelfRoute; label: string; icon: "chat-circle-text" | "device-mobile" | "map-pin" }> = [
  { route: "message", label: "I sent the message", icon: "chat-circle-text" },
  { route: "call", label: "I called them", icon: "device-mobile" },
  { route: "walk_in", label: "We walked in", icon: "map-pin" },
];

export const peopleText = (n: number): string => `${n} ${n === 1 ? "person" : "people"}`;

/** Made-up venues end "(demo)": the database refuses a demo venue named any other way. */
export const isMadeUp = (name: string | null): boolean => /\(demo\)\s*$/i.test(name ?? "");

/** The digits WhatsApp takes: the full international number. Anything else (a local 07..., a typo) gives none. */
export const whatsappDigits = (number: string | null | undefined): string | null => {
  const d = (number ?? "").replace(/[^0-9]/g, "");
  return /^[1-9][0-9]{7,14}$/.test(d) ? d : null;
};

/** The organiser's own words to the venue. */
export const bookingWords = (venue: string | null, size: number, slot: string, name: string): string =>
  `Hi${venue ? ` ${venue}` : ""}, could we book a table for ${size}, ${whenText(slot)}?${name.trim() ? ` The name is ${name.trim()}.` : ""} Thank you.`;

/** A message for the organiser in our own words; anything else thrown goes through `errorText`. */
class Say extends Error {}

/** The first table time to suggest: the agreed time, else the start of the asked-for window. */
export const suggestedSlot = (plan: Pick<Plan, "agreedWindow" | "proposedWindow">): string | null => plan.agreedWindow?.start ?? plan.proposedWindow?.start ?? null;

/** Everyone who is coming, within what a booking can take. Not `tableSizeOf`: importing it here makes this page heavier. */
const seatsOf = (plan: Plan): number =>
  Math.min(40, Math.max(1, plan.coming?.count ?? plan.members.filter((m) => m.joinApproved && m.state === "in").length));

const slotOn = (day: string | null | undefined, t: string): string | null => {
  const m = minutesOf(t);
  return m === null || !day ? null : wallToIso(day, m);
};
/** The day the table is for: the live booking's, else the plan's. */
const dayOf = (plan: Plan, slot: string | null) => (slot ? cityDate(new Date(slot)) : plan.planDate);

/** `initial` starts the screen without the API (tests); the page never passes it. */
export function SelfBookingScreen({ planId, initial }: { planId: string; initial?: SelfBookingInitial }) {
  const { api, getToken, state } = useSession();
  const [plan, setPlan] = useState<Plan | null>(initial?.plan ?? null);
  const [place, setPlace] = useState<{ id: string | null; name: string | null }>({ id: initial?.placeId ?? null, name: initial?.placeName ?? null });
  const [booking, setBooking] = useState<SelfBooking | null>(initial?.booking ?? null);
  const [failed, setFailed] = useState(false);
  const [outside, setOutside] = useState(false);
  const [sureCancel, setSureCancel] = useState(false);
  /** The words to tell the venue a table is off: theirs to send. */
  const [toSend, setToSend] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(initial?.error ?? null);
  const [busy, setBusy] = useState(false);
  const [contact, setContact] = useState<Contact | null>(initial?.contact ?? null);
  const [lastOpened, setOpened] = useState<Opened | null>(initial?.opened ?? null);
  const [copyFailed, setCopyFailed] = useState(false);
  const firstSlot = initial ? suggestedSlot(initial.plan) : null;
  const [time, setTime] = useState(firstSlot ? hhmm(firstSlot) : "");
  const [size, setSize] = useState(initial ? String(seatsOf(initial.plan)) : "");
  const [name, setName] = useState("");
  // Why the API will not take a booking from this organiser, asked before they message anyone.
  const [refusal, setRefusal] = useState<string | null>(initial?.refusal ?? null);
  // The place that said yes: another place has not.
  const [yesFrom, setYesFrom] = useState<{ placeId: string | null } | null>(null);
  const [later, setLater] = useState(false);
  const [laterTime, setLaterTime] = useState("");
  // What the organiser typed is theirs: a later read of the plan fills in only the rest.
  const typed = useRef({ time: false, size: false, name: false });
  const turn = useRef(0);
  const working = useRef(false);

  const caller = useCallback(() => ({ getToken, baseUrl: API_URL }), [getToken]);

  /** Reads the plan, its place and its booking, and shows them. Throws when it cannot. */
  const read = useCallback(async () => {
    const mine = ++turn.current;
    const [p, b] = await Promise.all([api.call("getPlan", { params: { planId } }), callSelf(caller(), "planBooking", { params: { planId } })]);
    // A booking that ended (they said no) must not bring its old place back into a new request.
    const starting = phaseOf(p.plan.status, b.booking) === "start";
    const [pitches, result, trust] = await Promise.all([
      api.call("listPitches", { params: { planId } }),
      api.call("getResult", { params: { planId } }).catch(() => null),
      // Only a warning: when it cannot be read, the API still refuses the booking itself.
      starting ? callSelf(caller(), "bookingTrust", { params: { planId } }).catch(() => null) : null,
    ]);
    const live = starting ? null : b.booking;
    const won = pitches.pitches.find((x) => x.id === result?.result.winningPitchId);
    const pitch = live ? pitches.pitches.find((x) => x.placeId === live.placeId) ?? null : won ?? null;
    const placeId = live?.placeId ?? (pitch ? pitch.placeId : b.booking?.placeId) ?? null;
    const at = placeId ? await api.call("getPlace", { params: { placeId } }).then((r) => r.place, () => null) : null;
    const slot = live?.slot ?? suggestedSlot(p.plan);
    const name = at?.name ?? pitch?.target?.name ?? null;
    const next = { plan: p.plan, starting, placeId, name, day: dayOf(p.plan, slot), time: slot ? hhmm(slot) : "", size: String(seatsOf(p.plan)) };
    if (mine !== turn.current) return next; // a newer read is on its way
    setPlan(p.plan);
    setBooking(b.booking);
    setPlace({ id: placeId, name });
    setContact(at ? { phone: at.phone, whatsapp: at.whatsapp, status: at.status } : null);
    setRefusal(trust?.message ?? null);
    if (!typed.current.time) setTime(next.time);
    if (!typed.current.size) setSize(next.size);
    if (!typed.current.name) setName(p.plan.members.find((m) => m.userId === (state.me?.id ?? ""))?.firstName || "");
    return next;
  }, [api, caller, planId, state.me?.id]);

  const load = useCallback(async () => {
    try {
      await read();
      setFailed(false);
    } catch (e) {
      const status = (e as { status?: number }).status;
      if (status === 403 || status === 404) setOutside(true);
      setFailed(true);
      setErr(errorText(e));
    }
  }, [read]);

  useEffect(() => {
    // load sets state only after the network answers.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!initial) void load();
  }, [initial, load]);

  useEffect(() => {
    if (initial) return;
    // Someone may join while the page is open, or while the organiser is in WhatsApp.
    const tick = () => {
      if (document.visibilityState === "visible" && !working.current) void read().catch(() => undefined);
    };
    const t = setInterval(tick, 15_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [initial, read]);

  if (outside) {
    return (
      <div className="plw-page plw-narrow">
        <Heading level={1} variant="title-2">We can&apos;t find that plan</Heading>
        <Text variant="body" as="p">It may have ended, or you&apos;re not in it. Ask the organiser for the link.</Text>
        <Link href="/plans" className="plw-back t-label">Your plans</Link>
      </div>
    );
  }
  if (failed && !plan) return <div className="plw-page plw-narrow"><ErrorState kind="broke" what="this plan" onAction={() => location.reload()} /></div>;
  if (!plan) return <PageShape label="Loading" blocks={[64, 420]} className="plw-page plw-narrow" />;

  const venue = place.name ?? "the venue";
  const phase = phaseOf(plan.status, booking);
  const day = dayOf(plan, (phase === "start" ? null : booking?.slot) ?? suggestedSlot(plan));
  const slotFor = (t: string) => slotOn(day, t);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    working.current = true;
    setErr(null);
    try {
      await fn();
      await load();
    } catch (e) {
      setErr(e instanceof Say ? e.message : errorText(e));
    } finally {
      working.current = false;
      setBusy(false);
    }
  };

  const opened = lastOpened?.placeId === place.id ? lastOpened : null;
  // Someone joined or dropped out since the table was asked for.
  const nowComing = seatsOf(plan);
  const resize = plan.myRole === "organiser" && phase !== "start" && booking && booking.partySize !== nowComing
    ? <Notice tone="warning">{`${peopleText(nowComing)} ${nowComing === 1 ? "is" : "are"} coming now, and the table is for ${booking.partySize}. Tell them.`}</Notice>
    : null;
  const seats = Number(size);
  const seatsOk = Number.isInteger(seats) && seats >= 1 && seats <= 40;
  const slotNow = slotFor(time);
  const madeUp = isMadeUp(place.name);
  const wa = madeUp ? null : whatsappDigits(contact?.whatsapp);
  const phone = madeUp ? null : contact?.phone?.trim() || null;
  const shut = isShut(contact);
  const words = slotNow && seatsOk && !shut ? bookingWords(place.name, seats, slotNow, name) : null;
  const saidYes = yesFrom?.placeId === place.id;
  // What moved since the message was written.
  const moved = opened && slotNow && seatsOk
    ? [
        opened.size !== seats ? ` Your message said ${opened.size}, and the table is for ${seats} now.` : "",
        opened.slot !== slotNow ? ` Your message said ${whenText(opened.slot)}, and the table is for ${whenText(slotNow)} now.` : "",
      ].join("")
    : "";

  const record = (route: SelfRoute) => run(async () => {
    if (!place.id) throw new Say("Lock a place first.");
    if (!slotNow) throw new Say("Add the table time.");
    if (!seatsOk) throw new Say("Add how many, from 1 to 40.");
    // The plan as it is now, not as it was when the page opened. If what is on the screen moved, the
    // organiser sees the new numbers before anything is recorded.
    const now = await read();
    if (!now.starting) return;
    const nowSlot = slotOn(now.day, typed.current.time ? time : now.time);
    const nowSize = typed.current.size ? size : now.size;
    if (now.placeId !== place.id || nowSlot !== slotNow || nowSize !== size) {
      // The fields are off a phone's screen here, so the new numbers are in the words.
      const facts = [now.name, nowSlot && whenText(nowSlot), `for ${peopleText(Number(nowSize))}`].filter(Boolean).join(", ");
      throw new Say(`The plan just changed, so nothing is saved yet. It is now ${facts}. If that is right, tap again.`);
    }
    await callSelf(caller(), "recordSelfBooking", { params: { planId }, body: { route, placeId: place.id, slot: slotNow, partySize: seats, ...(name.trim() ? { tableName: name.trim() } : {}), saidYes: route === "walk_in" ? true : saidYes } });
    setOpened(null);
    setYesFrom(null);
  });

  const copy = async () => {
    if (!words || !slotNow) return;
    try {
      await navigator.clipboard.writeText(words);
      setCopyFailed(false);
      setOpened({ how: "copy", size: seats, slot: slotNow, words, placeId: place.id });
    } catch {
      setCopyFailed(true);
    }
  };

  const answer = (body: { answer: "yes" } | { answer: "no" } | { answer: "another_time"; slot: string }) => run(async () => {
    if (!booking) return;
    await callSelf(caller(), "answerSelfBooking", { params: { planId, bookingId: booking.id }, body });
    setLater(false);
  });

  // Only the organiser books, answers and cancels. Everyone else reads.
  const mine = plan.myRole === "organiser";
  const canCancel = mine && booking && booking.route !== "agent" && !booking.arrivedAt && (phase === "ask" || phase === "waiting_ok" || booking.state === "confirmed");
  const cancel = () => run(async () => {
    if (!booking) return;
    const r = await callSelf(caller(), "cancelSelfBooking", { params: { planId, bookingId: booking.id } });
    setSureCancel(false);
    setToSend(r.messageToSend);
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
        <Heading level={1} variant="large-title">{phase === "ask" && mine ? `Did ${venue} say yes?` : "Booking"}</Heading>
      </div>
      {/* Before the venue is asked, the buttons are far down the page: the reason shows beside them. */}
      {(err || resize) && phase !== "start" ? <>{err ? <Notice tone="error">{err}</Notice> : null}{resize}</> : null}

      {phase === "start" && booking?.state === "declined" && booking.placeId === place.id ? <Notice tone="warning">{`${place.name ?? "The venue"} said no. Try another time, or another place.`}</Notice> : null}
      {toSend ? (
        <Card id="cancelled" title="Table cancelled here" note="Plansy has not told them. Send them this, or say it on a call.">
          <p className="plw-message t-body">{toSend}</p>
        </Card>
      ) : null}
      {!mine && phase === "start" ? <Notice>The organiser books the table. Nothing is booked yet.</Notice> : null}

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

      {phase === "start" && mine ? (
        <>
          <Card id="start" title={shut ? "Your table" : venue === "the venue" ? "Ask for the table yourself" : `Ask ${venue} yourself`} note={shut ? "Save it here if you have already booked it." : "Plansy has not messaged them, and won't. You ask, from your own phone."}>
            <div className="plw-stack">
              {refusal ? <Notice tone="warning">{refusal}</Notice> : null}
              {shut ? <Notice tone="warning">{`We have ${venue} as closed, so there is no message to send.`}</Notice> : null}
              <TextField label="Table time" type="time" value={time} onChange={(e) => { typed.current.time = true; setTime(e.target.value); }} />
              <TextField label="How many" inputMode="numeric" value={size} onChange={(e) => { typed.current.size = true; setSize(e.target.value.replace(/\D/g, "")); }} maxLength={2} />
              <TextField label="Name for the table" value={name} onChange={(e) => { typed.current.name = true; setName(e.target.value); }} maxLength={40} />
              {madeUp && !shut ? <Notice>This is a made-up venue, so there is nobody to message or call.</Notice> : null}
              {words ? <p className="plw-message t-body" data-testid="venue-words">{words}</p> : shut ? null : <Text variant="footnote" color="muted" as="p">Add the time and how many, and we write the message for you.</Text>}
              {words && slotNow && wa ? (
                <div onClick={() => setOpened({ how: "whatsapp", size: seats, slot: slotNow, words, placeId: place.id })}>
                  <LinkButton href={`https://wa.me/${wa}?text=${encodeURIComponent(words)}`} icon="chat-circle-text" kind={opened ? "tinted" : "filled"} full external>Message them on your WhatsApp</LinkButton>
                </div>
              ) : null}
              {words && !wa ? <ActionButton full kind={opened ? "tinted" : "filled"} onClick={() => void copy()}>{opened?.how === "copy" && opened.words === words ? "Copied" : "Copy the message"}</ActionButton> : null}
              {words && wa ? <Text variant="footnote" color="muted" as="p">WhatsApp opens with these words. You press send.</Text> : null}
              {copyFailed ? <Notice tone="warning">Your browser didn&apos;t let us copy. Press and hold the message to copy it.</Notice> : null}
              {phone && !shut ? <LinkButton href={`tel:${phone.replace(/[^0-9+]/g, "")}`} icon="device-mobile" kind="tinted" full>{`Call ${phone}`}</LinkButton> : null}
            </div>
          </Card>
          <Card id="asked" title="Asked them? Tell us" note="Nothing is saved until you tap one of these.">
            <div className="plw-stack">
              <div role="status">
                {opened ? (
                  <Notice tone="dusk">
                    Did you send it? Plansy has not messaged them. Tap &quot;I sent the message&quot; once you have.
                    {moved ? `${moved} Tell them that too.` : ""}
                  </Notice>
                ) : null}
              </div>
              {err ? <Notice tone="error">{err}</Notice> : null}
              <Toggle checked={saidYes} onChange={(on) => setYesFrom(on ? { placeId: place.id } : null)} label="They already said yes" />
              {ROUTES.map((r) => (
                <ActionButton key={r.route} icon={r.icon} full kind={opened && r.route === "message" ? "filled" : "tinted"} loading={busy} onClick={() => void record(r.route)}>{r.label}</ActionButton>
              ))}
            </div>
          </Card>
        </>
      ) : null}

      {phase === "ask" && booking && !mine ? (
        <Card id="ask" title={`${venue}, ${whenText(booking.slot)}`} note={`${peopleText(booking.partySize)}. Ref ${booking.code}.`}>
          <Text variant="body" as="p">{`The organiser has asked ${venue}. No yes is saved yet.`}</Text>
        </Card>
      ) : null}
      {phase === "ask" && booking && mine ? (
        <Card id="ask" title={`${venue}, ${whenText(booking.slot)}`} note={`${peopleText(booking.partySize)}. Ref ${booking.code}.${booking.route === "agent" ? "" : " The organiser asked them. Plansy has not messaged them."}`}>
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
          <Card id="state" title={booking.label} note={`${venue}, ${whenText(booking.confirmedSlot ?? booking.slot)}. ${peopleText(booking.partySize)}. Ref ${booking.code}.`}>
            {phase === "waiting_ok" && !handoff?.withDesk ? <Text variant="body" color="2" as="p">{mine ? "This one is outside your limits and waits for your OK." : "It waits for the organiser's OK."}</Text> : null}
          </Card>
        ) : null
      ) : null}

      {canCancel ? (
        <div className="plw-stack">
          {sureCancel ? (
            <>
              <ActionButton full kind="tinted" loading={busy} onClick={() => void cancel()}>Yes, cancel it</ActionButton>
              <ActionButton full kind="tinted" onClick={() => setSureCancel(false)}>Keep it</ActionButton>
            </>
          ) : (
            <ActionButton full kind="tinted" onClick={() => setSureCancel(true)}>Cancel this table</ActionButton>
          )}
        </div>
      ) : null}

      {phase === "none" ? <Notice>There is nothing to book yet. Lock a place first.</Notice> : null}
    </div>
  );
}
