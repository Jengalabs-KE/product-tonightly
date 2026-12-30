/**
 * The night card for one plan, kept current and kept on the phone.
 *
 * - Live: B14's plan bundle (`usePlan`: polling or Realtime), B14's booking, and the place or event
 *   the night is at (`getPlace`, `getEvent`), all through packages/contracts.
 * - A slow answer: after one second the saved copy is there, marked as one, and the page goes live when the answer comes.
 *   With no copy the page says after ten seconds that it is slow. The website waits as long.
 * - Offline (E12): the last card saved on this phone for this account opens with no network, even
 *   after the app was closed (flight mode). The screen says when it was saved.
 * - The saved copy is written only once the booking and the place have both answered, and a failed
 *   call never wipes what the copy already had (the booking code, the address).
 * - Someone the plan is no longer open to (removed, or the plan was deleted) loses the saved copy.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useSession, useShell } from "@/src/shell/Shell";
import { currentBooking } from "../../plan/data/booking";
import { useBooking } from "../../plan/data/bookingPort";
import { bookingWay, offersBook } from "../../plan/booking/takes";
import { usePlan, type UsePlan } from "../../plan/data/usePlan";
import { isDecided } from "../../plan/logic/rules";
import { buildCard, nightPitch, type EventFacts, type NightCard, type PlaceFacts } from "../logic/card";
import { signedInAs, startHomeSafeRetries } from "./homeSafeTell";
import { useNightPorts } from "./ports";
import { dropCard, loadCard, saveCard, sweepNight } from "./store";

/** How long a page waits for the answer before it shows the saved copy, and before it says that it is slow. */
export const COPY_AFTER_MS = 1000;
export const SLOW_AFTER_MS = 10_000;

export interface UseNight {
  card: NightCard | null;
  /** The card on screen is the saved copy: Plansy can't be reached (offline or an error), or its answer is slow. */
  fromCache: boolean;
  /** The copy is there only because the answer is slow. */
  slow: boolean;
  /** No card yet, and it has taken long. */
  slowNone: boolean;
  /** Still looking: no card yet, not even a copy to show. */
  loading: boolean;
  /** Every part of the live card has answered (plan, booking, place or event). */
  settled: boolean;
  q: UsePlan;
  myId: string | null;
}

type Facts<T> = { key: string; value: T | null } | undefined;

export function useNight(planId: string, opts: { now?: () => number } = {}): UseNight {
  const now = opts.now ?? Date.now;
  const q = usePlan(planId);
  const booking = useBooking(planId);
  const { api, kv, session } = useShell();
  const s = useSession();
  const myId = s.status === "signedIn" ? s.user.id : null;
  const { device } = useNightPorts();

  // The saved copy, read once per account and plan; old copies of other plans are cleared too.
  const [cached, setCached] = useState<{ key: string; card: NightCard | null } | undefined>(undefined);
  useEffect(() => {
    if (!myId) return;
    let live = true;
    const key = `${myId}:${planId}`;
    loadCard(kv, myId, planId, now()).then((card) => live && setCached({ key, card })).catch(() => live && setCached({ key, card: null }));
    void sweepNight(kv, myId, now());
    return () => {
      live = false;
    };
    // now() is read once per load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kv, myId, planId]);
  const saved = myId && cached?.key === `${myId}:${planId}` ? cached.card : null;

  // How long this page has waited: 1, for the copy; 2, long. Counted from its opening, for this account and plan.
  const [waited, setWaited] = useState<{ key: string; n: 1 | 2 } | null>(null);
  useEffect(() => {
    const key = `${myId}:${planId}`;
    const a = setTimeout(() => setWaited({ key, n: 1 }), COPY_AFTER_MS);
    const b = setTimeout(() => setWaited({ key, n: 2 }), SLOW_AFTER_MS);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [myId, planId]);
  const late = waited?.key === `${myId}:${planId}` ? waited.n : 0;

  // "I'm home" taps that couldn't get through: keep trying while a night screen has been open.
  useEffect(() => {
    if (myId) startHomeSafeRetries(api, kv, myId, signedInAs(session, myId));
  }, [api, kv, myId, session]);

  // The plan is no longer open to this account: forget the saved copy.
  useEffect(() => {
    if (!q.notFound || !myId) return;
    void dropCard(kv, myId, planId, device).then(() => setCached({ key: `${myId}:${planId}`, card: null }));
  }, [q.notFound, kv, myId, planId, device]);

  const d = q.data;
  const lockedAt = d?.result?.lockedAt ?? null;
  const b = currentBooking(booking, lockedAt);
  const pitch = d ? nightPitch(d.result, d.pitches, b, saved) : null;
  const placeId = pitch?.placeId ?? null;
  const eventId = pitch?.eventId ?? null;

  // The event (when the night is one), then its venue.
  const [event, setEvent] = useState<Facts<EventFacts>>(undefined);
  const eventRetry = eventId && event?.key === eventId && event.value === null ? d?.at ?? 0 : 0;
  useEffect(() => {
    if (!eventId) return;
    let live = true;
    api
      .call("getEvent", { params: { eventId } })
      .then(({ event: e }) => live && setEvent({ key: eventId, value: { title: e.title, status: e.status, startsAt: e.startsAt, endsAt: e.endsAt, placeId: e.placeId, venueText: e.venueText, timeZone: e.timeZone } }))
      .catch(() => live && setEvent({ key: eventId, value: null }));
    return () => {
      live = false;
    };
    // Asked again when the plan refreshes after a failure (the connection came back).
     
  }, [api, eventId, eventRetry]);
  const eventSettled = !eventId || event?.key === eventId;
  const eventNow = eventId && event?.key === eventId ? event.value : null;
  // The event call failed and the phone has this event's card: show that copy rather than a card with
  // no address or start time, and don't save over it.
  const eventFailed = !!eventId && event?.key === eventId && event.value === null;
  const keepSavedEvent = eventFailed && !!saved?.venue && saved.venue.eventId === eventId;
  const venueId = placeId ?? eventNow?.placeId ?? null;

  const [place, setPlace] = useState<Facts<PlaceFacts>>(undefined);
  const placeRetry = venueId && place?.key === venueId && place.value === null ? d?.at ?? 0 : 0;
  useEffect(() => {
    if (!venueId) return;
    let live = true;
    api
      .call("getPlace", { params: { placeId: venueId } })
      .then(({ place: p }) =>
        live &&
        setPlace({
          key: venueId,
          value: {
            address: p.address,
            lat: p.location.lat,
            lng: p.location.lng,
            phone: p.phone,
            whatsapp: p.whatsapp,
            category: p.category,
            // No parking field in the contract yet (request to B25/B09: the `safe-parking` tag).
            parking: null,
            credits: p.credits.map((c) => c.attribution ?? c.source),
            takesBookings: offersBook(p),
            walkIn: bookingWay(p.bookingMethod) === "walk_in",
          },
        }),
      )
      .catch(() => live && setPlace({ key: venueId, value: null }));
    return () => {
      live = false;
    };
     
  }, [api, venueId, placeRetry]);
  const placeSettled = !venueId || place?.key === venueId;
  // Offline or the place call failed: keep the facts from the saved card for the same place, so a
  // fresh plan never wipes the address the phone already had.
  const fetched = venueId && place?.key === venueId ? place.value : null;
  const savedVenue = saved?.venue && venueId && saved.venue.placeId === venueId ? saved.venue : null;
  const placeNow: PlaceFacts | null = fetched ?? (savedVenue ? { address: savedVenue.address, lat: savedVenue.lat, lng: savedVenue.lng, phone: savedVenue.phone, whatsapp: savedVenue.whatsapp, category: savedVenue.category, parking: savedVenue.parking, credits: savedVenue.credits, takesBookings: savedVenue.takesBookings, walkIn: savedVenue.walkIn } : null);

  const live = useMemo(() => {
    if (!d || !myId || keepSavedEvent) return null;
    return buildCard({ plan: d.plan, pitches: d.pitches, result: d.result, booking: b, saved, place: placeNow, event: eventNow, myId, now: now() });
    // now() stamps when the card was made.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d, myId, b, saved, placeNow, eventNow, keepSavedEvent]);

  const settled = !!live && booking !== undefined && placeSettled && eventSettled && !eventFailed && cached?.key === `${myId}:${planId}`;

  // Keep the latest decided card on the phone, once everything answered, and only when it changed.
  const lastSaved = useRef<string | null>(null);
  useEffect(() => {
    if (!live || !settled || !isDecided(live.status)) return;
    const sig = JSON.stringify({ ...live, savedAt: 0 });
    if (sig === lastSaved.current) return;
    lastSaved.current = sig;
    void saveCard(kv, live);
  }, [kv, live, settled]);

  const failed = !!q.error || q.offline || keepSavedEvent;
  const card = live ?? (q.notFound ? null : saved);
  const copy = !live && !!saved && !q.notFound && (failed || late > 0);
  // The phone has not said yet whether it has a copy.
  const reading = !!myId && cached?.key !== `${myId}:${planId}`;
  const loading = !live && !copy && !q.notFound && !(q.error && !saved && !reading);
  return {
    card,
    fromCache: copy,
    slow: copy && !failed,
    slowNone: loading && late > 1,
    loading,
    settled,
    q,
    myId,
  };
}
