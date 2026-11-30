/**
 * The night card for one plan, kept current and kept on the phone.
 *
 * - Live: B14's plan bundle (`usePlan`: polling or Realtime), B14's booking, and the winning place
 *   or event (`getPlace`, `getEvent`), all through packages/contracts.
 * - Offline (E12): the last card saved on this phone for this account opens with no network, even
 *   after the app was closed (flight mode). The screen says when it was saved.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useSession, useShell } from "@/src/shell/Shell";
import { currentBooking } from "../../plan/data/booking";
import { useBooking } from "../../plan/data/bookingPort";
import { usePlan, type UsePlan } from "../../plan/data/usePlan";
import { isDecided } from "../../plan/logic/rules";
import { buildCard, winningPitch, type EventFacts, type NightCard, type PlaceFacts } from "../logic/card";
import { loadCard, saveCard } from "./store";

export interface UseNight {
  card: NightCard | null;
  /** The card on screen is the saved copy (no fresh plan yet). */
  fromCache: boolean;
  /** Still looking (no live plan and no saved copy yet). */
  loading: boolean;
  q: UsePlan;
  myId: string | null;
}

type Facts<T> = { key: string; value: T | null } | undefined;

export function useNight(planId: string, opts: { now?: () => number } = {}): UseNight {
  const now = opts.now ?? Date.now;
  const q = usePlan(planId);
  const booking = useBooking(planId);
  const { api, kv } = useShell();
  const s = useSession();
  const myId = s.status === "signedIn" ? s.user.id : null;

  // The saved copy, read once per account and plan.
  const [cached, setCached] = useState<{ key: string; card: NightCard | null } | undefined>(undefined);
  useEffect(() => {
    if (!myId) return;
    let live = true;
    const key = `${myId}:${planId}`;
    loadCard(kv, myId, planId, now()).then((card) => live && setCached({ key, card })).catch(() => live && setCached({ key, card: null }));
    return () => {
      live = false;
    };
    // now() is read once per load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kv, myId, planId]);

  const d = q.data;
  const win = d ? winningPitch(d.result, d.pitches) : null;
  const placeId = win?.placeId ?? null;
  const eventId = win?.eventId ?? null;

  // The event (when the winner is one), then its venue.
  const [event, setEvent] = useState<Facts<EventFacts>>(undefined);
  useEffect(() => {
    if (!eventId) return;
    let live = true;
    api
      .call("getEvent", { params: { eventId } })
      .then(({ event: e }) => live && setEvent({ key: eventId, value: { title: e.title, startsAt: e.startsAt, endsAt: e.endsAt, placeId: e.placeId, venueText: e.venueText, timeZone: e.timeZone } }))
      .catch(() => live && setEvent({ key: eventId, value: null }));
    return () => {
      live = false;
    };
  }, [api, eventId]);
  const eventNow = eventId && event?.key === eventId ? event.value : null;
  const venueId = placeId ?? eventNow?.placeId ?? null;

  const [place, setPlace] = useState<Facts<PlaceFacts>>(undefined);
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
          },
        }),
      )
      .catch(() => live && setPlace({ key: venueId, value: null }));
    return () => {
      live = false;
    };
  }, [api, venueId]);
  const saved = myId && cached?.key === `${myId}:${planId}` ? cached.card : null;
  // Offline or the place call failed: keep the facts from the saved card for the same place, so a
  // fresh plan never wipes the address the phone already had.
  const fetched = venueId && place?.key === venueId ? place.value : null;
  const savedVenue = saved?.venue && venueId && saved.venue.placeId === venueId ? saved.venue : null;
  const placeNow: PlaceFacts | null = fetched ?? (savedVenue ? { address: savedVenue.address, lat: savedVenue.lat, lng: savedVenue.lng, phone: savedVenue.phone, whatsapp: savedVenue.whatsapp, category: savedVenue.category, parking: savedVenue.parking, credits: savedVenue.credits } : null);

  const lockedAt = d?.result?.lockedAt ?? null;
  const b = currentBooking(booking, lockedAt);
  const live = useMemo(() => {
    if (!d || !myId) return null;
    return buildCard({ plan: d.plan, pitches: d.pitches, result: d.result, booking: b, place: placeNow, event: eventNow, myId, now: now() });
    // now() stamps when the card was made.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d, myId, b, placeNow, eventNow]);

  // Keep the latest decided card on the phone. Only when it changed (ignoring the stamp).
  const lastSaved = useRef<string | null>(null);
  useEffect(() => {
    if (!live || !isDecided(live.status)) return;
    const sig = JSON.stringify({ ...live, savedAt: 0 });
    if (sig === lastSaved.current) return;
    lastSaved.current = sig;
    void saveCard(kv, live);
  }, [kv, live]);

  const card = live ?? saved;
  return {
    card,
    fromCache: !live && !!saved,
    loading: !card && (q.loading || cached === undefined || (!q.data && !q.error && !q.notFound)),
    q,
    myId,
  };
}
