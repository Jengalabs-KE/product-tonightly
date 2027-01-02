/**
 * The plan's booking as the server holds it (apps/api/src/modules/bookings/self, the routes the web uses).
 * Everyone in the plan reads the same booking: a table booked on the web shows on the phone, and a yes
 * tapped on the phone stays. This port wraps another one (`base`) that still does Tilly's own route.
 *
 * Booking a place other than the one the plan is on moves the plan there first ("Pick another", T20),
 * so everyone sees the new place, and the server tells the friends.
 */
import { ApiCallError, type Booking as ServerBooking, type Client, type SelfBookingRouteName, type SelfBookingRoutes } from "@tonightly/contracts";
import { AppState } from "react-native";
import { dayOf, isoAt, minutesOf } from "../logic/time";
import { BookingMoved, mustBeRead, type Booking, type BookingPort, type BookingRoute, type BookingState, type LocalBookings } from "./booking";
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
/** The change is on the server, and the read after it failed. */
const WENT = "That went through, but we can't show it yet. It shows here when we reach Plansy again.";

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
  /** The newest change of a plan: only that one draws. */
  const newest = new Map<string, symbol>();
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
      // Of Tilly's request the server gives only when it was made here, which is not when it went.
      sentAt: b.route === "agent" ? null : at, seenAt: null, counterTime: null,
      // The venue never saw the code of a table the organiser booked themselves.
      code: b.route === "agent" && b.state === "confirmed" ? b.code : null,
      freeCancelUntil: null, replyMinutes: 20, createdAt: at, decision: null, updatedAt: at,
      handoff: b.handoff ?? null, venueWords: words.get(b.id) ?? null,
      // Tilly's own are taken back on her live port only (below).
      on: b.state, canCancel: b.route !== "agent",
      hadTable: b.state === "cancelled_by_user" && (b.route === "agent" || !!b.confirmedSlot),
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

  /** One change on the server, then what the server says now. Reads wait until it is done. `fn` may give the answer to the tap. */
  const change = async (planId: string, fn: () => Promise<Booking | void>): Promise<Booking> => {
    busy.add(planId);
    turns.set(planId, turn(planId) + 1);
    const mine = Symbol(planId);
    newest.set(planId, mine);
    // A change made after this one has the newer answer.
    const showNow = (b: Booking | null) => {
      if (newest.get(planId) === mine) show(planId, b);
    };
    try {
      const answer = await fn();
      let b: Booking | null;
      try {
        b = await get(planId);
      } catch (e) {
        // It was done: a failed read after it must not say that it was not.
        if (!(e instanceof ApiCallError)) throw e;
        if (!answer) throw new Error(WENT);
        b = answer;
      }
      if (!b) throw new Error("No booking for this plan yet.");
      showNow(b);
      return b;
    } catch (e) {
      // The page showed something older than the server has: draw what it has now, beside the words.
      if (e instanceof BookingMoved) await get(planId).then(showNow, () => undefined);
      throw e;
    } finally {
      busy.delete(planId);
      turns.set(planId, turn(planId) + 1);
    }
  };

  /** The booking a tap is about, only while it is the one the person read. */
  const own = async (planId: string, seen: Booking, what: "own" | "name") => {
    const b = await read(planId);
    if (!b) throw new Error("No booking for this plan yet.");
    mustBeRead(seen, await toBooking(b), what);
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
    async stillAsRead(planId, seen) {
      const now = await get(planId);
      if (!now) return;
      try {
        mustBeRead(seen, now, "revote");
      } catch (e) {
        // A read that set out before this one must not draw over it.
        turns.set(planId, turn(planId) + 1);
        show(planId, now);
        throw e;
      }
    },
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
    answer: (planId, said, seen) =>
      change(planId, async () => void (await d.call("answerSelfBooking", { params: { planId, bookingId: (await own(planId, seen, "own")).id }, body: { answer: said } }))),
    approve: (planId, seen) => change(planId, async () => void (await d.call("approveSelfBooking", { params: { planId, bookingId: (await own(planId, seen, "own")).id } }))),
    acceptCounter: (planId, seen) => change(planId, async () => known(await d.base.acceptCounter(planId, seen))),
    cancel: (planId, seen) =>
      change(planId, async () => {
        const now = await get(planId);
        const b = await read(planId);
        if (!b || now?.id !== b.id || (b.route === "agent" && d.base.live)) return known(await d.base.cancel(planId, seen));
        if (b.route === "agent") throw new Error("This one can't be cancelled from your phone yet.");
        mustBeRead(seen, await toBooking(b), "cancel");
        const r = (await d.call("cancelSelfBooking", { params: { planId, bookingId: b.id } })) as Answer<"cancelSelfBooking">;
        if (r.messageToSend) words.set(b.id, r.messageToSend);
      }),
    tellNameChange: (planId, seen) => change(planId, async () => void (await d.call("tellNameChange", { params: { planId, bookingId: (await own(planId, seen, "name")).id } }))),
    async newNameLine(planId) {
      const b = await read(planId);
      return b && unsent(b) && b.handoff?.newName ? b.handoff.line : null;
    },
    subscribe(planId, cb) {
      let last = "";
      let stopped = false;
      let reads = 0;
      let drawn = 0;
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
        const n = ++reads;
        try {
          const b = await get(planId);
          // Not over a change made here, nor over a read that set out later and came back sooner.
          if (began !== turn(planId) || n < drawn) return;
          drawn = n;
          draw(b);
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
