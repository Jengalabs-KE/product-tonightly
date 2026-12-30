/**
 * The plan's booking as the server holds it (apps/api/src/modules/bookings/self, the routes the web uses).
 * Everyone in the plan reads the same booking: a table booked on the web shows on the phone, and a yes
 * tapped on the phone stays. This port wraps another one (`base`) that still does Tilly's own route.
 *
 * Booking a place other than the one the plan is on moves the plan there first ("Pick another", T20),
 * so everyone sees the new place, and the server tells the friends.
 */
import type { Booking as ServerBooking, Client, SelfBookingRouteName, SelfBookingRoutes } from "@tonightly/contracts";
import { AppState } from "react-native";
import { dayOf, isoAt, minutesOf } from "../logic/time";
import type { Booking, BookingPort, BookingRoute, BookingState, LocalBookings } from "./booking";
import { screenState, type BookingCall } from "./tillyBookings";

const ROUTE: Record<ServerBooking["route"], BookingRoute> = { message: "self_whatsapp", call: "call_self", walk_in: "walk_in", agent: "whatsapp" };

function stateOf(b: ServerBooking): BookingState {
  if (b.handoff?.withDesk) return "waiting";
  if (b.approvalNeeded) return "needs_ok";
  // "handed_off" on the organiser's own routes: they asked, and nobody has said how it went.
  if (b.state === "handed_off" && b.route !== "agent") return "asked";
  // Nothing of the organiser's own is ever "sending": an unsettled one waits for them.
  if (b.state === "draft" && b.route !== "agent") return "needs_ok";
  // This answer holds no other time to take, so there is nothing to tap.
  if (b.state === "counter_offered") return "waiting";
  return screenState(b.state);
}

/** Tilly's request before the organiser's tap went through: nothing went to the venue, so it is not a booking yet. */
const unsent = (b: ServerBooking): boolean => b.route === "agent" && b.state === "draft" && !b.approvalNeeded;
/** Tilly's requests that no venue has (yet). */
const NOT_OUT: readonly ServerBooking["state"][] = ["approved", "sending", "send_failed"];

export interface ServerBookingsDeps {
  call: BookingCall;
  api: Pick<Client, "call">;
  /** Tilly's route: the live port, or the stand-in of a test build. */
  base: BookingPort;
  /** How often a watched booking is read again. */
  pollMs?: number;
}

/** What a booking route answers. */
type Answer<N extends SelfBookingRouteName> = ReturnType<SelfBookingRoutes[N]["response"]["parse"]>;

export function serverBookings(d: ServerBookingsDeps): BookingPort {
  const places = new Map<string, { pitchId: string; name: string }>();
  /** The words for the venue the server gave with a cancel, by booking. */
  const words = new Map<string, string>();
  const subs = new Map<string, Set<(b: Booking | null) => void>>();
  // Counts the changes made here, so a read that began before one never draws over it.
  const turns = new Map<string, number>();
  const turn = (planId: string) => turns.get(planId) ?? 0;
  const busy = new Set<string>();

  const read = async (planId: string) => ((await d.call("planBooking", { params: { planId } })) as Answer<"planBooking">).booking;

  const placeOf = async (planId: string, placeId: string) => {
    const k = `${planId}:${placeId}`;
    if (!places.has(k)) {
      const { pitches } = await d.api.call("listPitches", { params: { planId } });
      for (const p of pitches) if (p.placeId) places.set(`${planId}:${p.placeId}`, { pitchId: p.id, name: p.target?.name ?? "the venue" });
    }
    return places.get(k) ?? { pitchId: placeId, name: (await d.api.call("getPlace", { params: { placeId } }).catch(() => null))?.place.name ?? "the venue" };
  };

  const toBooking = async (b: ServerBooking): Promise<Booking> => {
    const place = await placeOf(b.planId, b.placeId);
    const slot = b.confirmedSlot ?? b.slot;
    const planDate = dayOf(new Date(slot));
    const at = Date.parse(b.createdAt);
    return {
      id: b.id, planId: b.planId, pitchId: place.pitchId, route: ROUTE[b.route], state: stateOf(b),
      // The server does not give the name on the table: the screens name the organiser.
      details: { venue: place.name, planDate, time: minutesOf(slot, planDate), window: null, partySize: b.partySize, name: "", notes: "" },
      sentAt: b.route === "agent" && NOT_OUT.includes(b.state) ? null : at, seenAt: null, counterTime: null,
      // The venue never saw the code of a table the organiser booked themselves.
      code: b.route === "agent" && b.state === "confirmed" ? b.code : null,
      freeCancelUntil: null, replyMinutes: 20, createdAt: at, decision: null, updatedAt: at,
      handoff: b.handoff ?? null, venueWords: words.get(b.id) ?? null,
      // Tilly's own are taken back on her live port only (below).
      on: b.state, canCancel: b.route !== "agent",
    };
  };

  /** Tilly's port knows the place, not always the plan's pitch for it (after a restart, or on a friend's phone). */
  const placed = async (b: Booking, placeId: string): Promise<Booking> =>
    b.pitchId === placeId ? { ...b, pitchId: (await placeOf(b.planId, placeId)).pitchId } : b;

  /** The same for an answer to a tap, from what was read before it. */
  const known = (b: Booking): Booking => ({ ...b, pitchId: places.get(`${b.planId}:${b.pitchId}`)?.pitchId ?? b.pitchId });

  const get = async (planId: string): Promise<Booking | null> => {
    const newest = await read(planId);
    const b = newest && !unsent(newest) ? newest : null;
    // Tilly's live port knows more about her own bookings (the steps, the venue's other time).
    if (b?.route === "agent" && d.base.live) {
      const live = await d.base.get(planId);
      return live ? placed(live, b.placeId) : toBooking(b);
    }
    const mine = d.base.live ? null : await d.base.get(planId);
    if (!b || (mine && mine.createdAt > Date.parse(b.createdAt))) return mine;
    return toBooking(b);
  };

  const show = (planId: string, b: Booking | null) => subs.get(planId)?.forEach((cb) => cb(b));

  /** One change on the server, then what the server says now. Reads wait until it is done. */
  const change = async (planId: string, fn: () => Promise<unknown>): Promise<Booking> => {
    busy.add(planId);
    turns.set(planId, turn(planId) + 1);
    try {
      await fn();
      const b = await get(planId);
      if (!b) throw new Error("No booking for this plan yet.");
      show(planId, b);
      return b;
    } finally {
      busy.delete(planId);
      turns.set(planId, turn(planId) + 1);
    }
  };

  /** The booking a tap is about. */
  const own = async (planId: string) => {
    const b = await read(planId);
    if (!b) throw new Error("No booking for this plan yet.");
    return b;
  };

  /** The plan is on this place, for everyone. Moving it tells the friends (the server does). Returns the decision. */
  const moveTo = async (planId: string, pitchId: string): Promise<string> => {
    const params = { planId };
    const { result } = await d.api.call("getResult", { params });
    if (result.winningPitchId === pitchId) return result.lockedAt;
    // Friends must not be told of a place the server would then refuse to book.
    const trust = (await d.call("bookingTrust", { params })) as Answer<"bookingTrust">;
    if (!trust.canBook) throw new Error(trust.message ?? "You can't book another table right now.");
    await d.api.call("updatePlan", { params, body: { repick: { pitchId } } });
    return (await d.api.call("getResult", { params })).result.lockedAt;
  };

  const test = d.base as Partial<LocalBookings>;
  const port: BookingPort & Partial<Pick<LocalBookings, "testMode" | "preview">> = {
    live: d.base.live,
    testMode: test.testMode,
    preview: test.preview,
    get,
    venueOptedIn: (placeId) => d.base.venueOptedIn(placeId),
    async send(planId, pitchId, details, decision) {
      // Tilly asks for the plan's own place, so the runner-up becomes it first.
      const b = await d.base.send(planId, pitchId, details, d.base.live ? await moveTo(planId, pitchId) : decision);
      turns.set(planId, turn(planId) + 1);
      show(planId, b);
      return b;
    },
    recordOwn: (planId, pitchId, details, route, outcome) =>
      change(planId, async () => {
        const { pitches } = await d.api.call("listPitches", { params: { planId } });
        const placeId = pitches.find((p) => p.id === pitchId)?.placeId;
        if (!placeId) throw new Error("That place isn't on this plan any more.");
        if (outcome === "yes") await moveTo(planId, pitchId);
        const { booking } = (await d.call("recordSelfBooking", {
          params: { planId },
          body: {
            route: route === "call_self" ? "call" : "message", placeId, slot: isoAt(details.planDate, details.time), partySize: details.partySize,
            tableName: details.name, saidYes: outcome === "yes",
          },
        })) as Answer<"recordSelfBooking">;
        if (outcome === "yes") return;
        // A no is kept too, so everyone sees that this place can't take them.
        const params = { planId, bookingId: booking.id };
        if (booking.approvalNeeded) await d.call("cancelSelfBooking", { params });
        else await d.call("answerSelfBooking", { params, body: { answer: "no" } });
      }),
    answer: (planId, said) =>
      change(planId, async () => d.call("answerSelfBooking", { params: { planId, bookingId: (await own(planId)).id }, body: { answer: said } })),
    approve: (planId) => change(planId, async () => d.call("approveSelfBooking", { params: { planId, bookingId: (await own(planId)).id } })),
    async acceptCounter(planId) {
      const b = known(await d.base.acceptCounter(planId));
      show(planId, b);
      return b;
    },
    async cancel(planId) {
      const now = await get(planId);
      const b = await read(planId);
      if (!b || now?.id !== b.id || (b.route === "agent" && d.base.live)) {
        const done = known(await d.base.cancel(planId));
        show(planId, done);
        return done;
      }
      if (b.route === "agent") throw new Error("This one can't be cancelled from your phone yet. Call them to cancel it.");
      return change(planId, async () => {
        const r = (await d.call("cancelSelfBooking", { params: { planId, bookingId: b.id } })) as Answer<"cancelSelfBooking">;
        if (r.messageToSend) words.set(b.id, r.messageToSend);
      });
    },
    tellNameChange: (planId) => change(planId, async () => d.call("tellNameChange", { params: { planId, bookingId: (await own(planId)).id } })),
    subscribe(planId, cb) {
      let last = "";
      let stopped = false;
      const draw = (b: Booking | null) => {
        const now = JSON.stringify(b);
        if (stopped || now === last) return;
        last = now;
        cb(b);
      };
      const set = subs.get(planId) ?? new Set();
      set.add(draw);
      subs.set(planId, set);
      const poll = async () => {
        if (busy.has(planId) || AppState.currentState !== "active") return;
        const began = turn(planId);
        try {
          const b = await get(planId);
          if (began === turn(planId)) draw(b);
        } catch {
          // Offline or a hiccup: the next read tries again.
        }
      };
      // Tilly's venue answers while someone watches; a table booked on another phone can wait a little.
      const t = setInterval(() => void poll(), d.pollMs ?? (d.base.live ? 5000 : 15_000));
      // The stand-in changes by itself (a test build plays the venue's answer).
      const off = d.base.live ? () => undefined : d.base.subscribe(planId, draw);
      return () => {
        stopped = true;
        clearInterval(t);
        set.delete(draw);
        off();
      };
    },
  };
  return port;
}
