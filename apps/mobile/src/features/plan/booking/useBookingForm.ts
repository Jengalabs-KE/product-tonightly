/**
 * The booking form's state and taps, shared by the built full screen (`PlanForm.tsx`) and the booking
 * sheet (`Sheet.tsx`). It was inside `Booking.tsx`; it moved here without changing what it does.
 *
 * Nothing is sent by this file except through `send`, which the "Send request" tap calls
 * (plan/03 8.1: the tap is the approval). `strict` is the sheet's: it adds the refusals before sending
 * and the offline rule. The built screen runs without it, as before.
 */
import { useAnalytics } from "@/src/shell/Shell";
import { useOffline } from "@/src/shell/OfflineBanner";
import { useEffect, useMemo, useState } from "react";
import { Linking } from "react-native";
import { SAVING, say } from "../ui/say";
import { bookingError } from "../data/bookingError";
import type { LocalBookings } from "../data/booking";
import { useBookings } from "../data/bookingPort";
import { clearJustBooked, markJustBooked } from "../data/justBooked";
import { callScript, selfRequest, tillyRequest, timesInWindow, whatsappToUrl, type BookingDetails } from "../logic/invite";
import { isoAt, type Window } from "../logic/time";
import type { Place } from "../logic/types";
import { BOOKING_RULES, TWO_HOURS, plainTooSoon, queuedAt, routeFor, tillyBlock, tooClose, whyRoute, type Block, type BookingRules } from "./logic";

/** The clock, read at the moment of a tap (never while drawing). */
const nowMs = (): number => Date.now();

export interface FormInput {
  /** The venue's record; null when it has none (the form then offers no route). */
  place: Place | null;
  venue: string;
  day: string;
  window: Window | null;
  /** From a plan: the booking is kept under it. Null: no plan, so the self routes only. */
  planId: string | null;
  pitchId: string | null;
  /** The decision (result lockedAt) the organiser saw. */
  decision: string | null;
  size0: number;
  name0: string;
  self: boolean;
  /** Time choices; by default every 15 minutes inside the window. */
  times?: number[];
  time0?: number | null;
  /** The sheet's rules: refusals before sending, queued for 9:00am, the desk's hours, offline. */
  strict?: boolean;
  rules?: BookingRules;
  onSent: () => void;
  /** With no plan: "They said yes / no" has nothing to record into, so it is handed on. */
  onOwn?: (outcome: "yes" | "no") => void;
}

export function useBookingForm(i: FormInput) {
  const port = useBookings();
  const analytics = useAnalytics();
  const offline = useOffline();
  const rules = i.rules ?? BOOKING_RULES;
  const [day, setDay] = useState(i.day);
  const times = useMemo(() => i.times ?? timesInWindow(i.window, day, 20 * 60), [i.times, i.window, day]);
  const [now, setNow] = useState(() => Date.now());
  // The time the group has, while it is still ahead: friends are told when the table is at another one.
  const planStart = i.window && Date.parse(i.window.start) > now ? times[0]! : null;
  const defaultTime = i.time0 != null && times.includes(i.time0) ? i.time0 : planStart ?? (times.includes(20 * 60) ? 20 * 60 : times[Math.min(1, times.length - 1)]!);
  const [time, setTime] = useState(defaultTime);
  const [size, setSize] = useState(i.size0);
  const [name, setName] = useState(i.name0);
  const [notes, setNotes] = useState("");
  const [optIn, setOptIn] = useState<{ id: string; yes: boolean; failed: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [opened, setOpened] = useState(false);
  // The way the person took, when the page offers a call and WhatsApp: that one is kept with the answer.
  const [took, setTook] = useState<"self_whatsapp" | "call_self" | null>(null);
  const place = i.place;
  const hasPlan = !!i.planId && !!i.pitchId;
  // Only a booking inside a plan can use Tilly's route, so only then is the venue's opt-in asked for.
  const askOptIn = hasPlan || !i.strict;
  useEffect(() => {
    if (!place || !askOptIn) return;
    const id = place.id;
    let live = true;
    port.venueOptedIn(id).then((yes) => live && setOptIn({ id, yes, failed: false })).catch(() => live && setOptIn({ id, yes: false, failed: true }));
    return () => {
      live = false;
    };
  }, [port, place, askOptIn]);
  const optedIn = !!place && optIn?.id === place.id && optIn.yes;
  const optInFailed = !!place && optIn?.id === place.id && optIn.failed;
  // Wait for the venue's opt-in answer, so the route never flips under the organiser's thumb.
  const routeKnown = !place || !askOptIn || optIn?.id === place.id;

  const venue = i.venue;
  const details: BookingDetails = { venue, planDate: day, time, window: i.window, partySize: size, name: name.trim(), notes };
  const block: Block | null = i.strict ? tillyBlock({ day, time, now, optedIn, rules }) : null;
  const queued = i.strict ? queuedAt({ day, time, now, optedIn, rules }) : null;
  // Inside 2 hours: call first. In the sheet a late request counts from the next 9:00am.
  const tooSoon = i.strict ? tooClose(day, time, now, rules) : plainTooSoon(day, time, now);
  const route = routeFor({ place, self: i.self || !hasPlan, optedIn, tooSoon, held: block === "outside_desk" });
  const why = whyRoute({ self: i.self, tooSoon, optedIn, place });
  const testMode = !port.live && (port as LocalBookings).testMode;
  const ready = details.name.length > 0 && size > 0 && !!day;

  /** The "Send request" tap. Returns true when the request went. */
  const send = async (): Promise<boolean> => {
    if (!hasPlan) return false;
    if (i.strict && offline) return false;
    setBusy(true);
    setErr(null);
    try {
      // Checked again at the tap: the sheet may have stayed open past the 2-hour line.
      const tap = nowMs();
      if (i.strict ? tillyBlock({ day, time, now: tap, optedIn, rules }) !== null : Date.parse(isoAt(day, time)) - tap < TWO_HOURS) {
        // The sheet moves to the call route with its own words.
        setNow(tap);
        return false;
      }
      await port.send(i.planId!, i.pitchId!, details, i.decision);
      i.onSent();
      return true;
    } catch (e) {
      setErr(bookingError(e));
      return false;
    } finally {
      setBusy(false);
    }
  };
  const own = async (outcome: "yes" | "no") => {
    if (route !== "self_whatsapp" && route !== "call_self") return;
    if (!hasPlan) {
      i.onOwn?.(outcome);
      return;
    }
    setBusy(true);
    say(SAVING);
    setErr(null);
    if (outcome === "yes") markJustBooked(i.planId!);
    try {
      await port.recordOwn(i.planId!, i.pitchId!, details, took ?? route, outcome, i.decision);
      i.onSent();
    } catch (e) {
      clearJustBooked(i.planId!);
      setErr(bookingError(e));
    } finally {
      setBusy(false);
    }
  };
  /** A table the organiser already has, at a place we have as shut: kept, with nothing sent to the venue. */
  const save = async () => {
    if (!hasPlan) return;
    setBusy(true);
    setErr(null);
    markJustBooked(i.planId!);
    try {
      await port.recordOwn(i.planId!, i.pitchId!, details, route === "self_whatsapp" ? "self_whatsapp" : "call_self", "yes", i.decision);
      i.onSent();
    } catch (e) {
      clearJustBooked(i.planId!);
      setErr(bookingError(e));
    } finally {
      setBusy(false);
    }
  };
  const openWhatsApp = async () => {
    if (!place?.whatsapp) return;
    setTook("self_whatsapp");
    setOpened(true);
    await Linking.openURL(whatsappToUrl(place.whatsapp, selfRequest(details))).catch(() => setErr("WhatsApp didn't open on this phone."));
  };
  const call = async () => {
    if (!place?.phone) return;
    setTook("call_self");
    analytics.track("outbound_link_tapped", { kind: "phone_call" }, { placeId: place.id, ...(i.planId ? { planId: i.planId } : {}) });
    setOpened(true);
    await Linking.openURL(`tel:${place.phone.replace(/[^+0-9]/g, "")}`).catch(() => setErr("This phone can't make calls."));
  };

  return {
    port, day, setDay, times, time, setTime, size, setSize, name, setName, notes, setNotes, details, route, why, tooSoon, block, queued,
    optedIn, optInFailed, routeKnown, ready, busy, err, setErr, opened, testMode, offline, hasPlan,
    send, own, save, openWhatsApp, call,
    /** What the venue reads, word for word, for the route chosen. */
    text: route === "whatsapp" ? tillyRequest(details) : route === "self_whatsapp" ? selfRequest(details) : null,
    script: route === "call_self" ? callScript(details) : null,
  };
}

export type BookingForm = ReturnType<typeof useBookingForm>;
