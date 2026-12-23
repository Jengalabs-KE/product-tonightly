// Everything the night page and Square up read and send, through the shared typed client. No React
// here, so every state (loading data, nothing yet, offline, error, no access) can be tested with a
// fake client. A tap sends one call: nothing here retries by itself.
import { ApiCallError, type Client, type NightAskResult, type NightView, type SeenShare, type SquareUpSplit, type SquareUpView } from "@tonightly/contracts";
import { clock } from "@/src/consumer/lib/format";
import { buildCard, isDecidedStatus, winningPitch, type NightCard, type Place } from "./card";
import type { SquareUpInput } from "./split";

/** Plain-English words for an API error. Safe to show. */
export function plainError(e: unknown): string {
  if (e instanceof ApiCallError) {
    if (e.code === "network") return "We can't reach Plansy right now. Check your connection and try again.";
    if (e.code === "rate_limited") return e.retryAfterSeconds ? `Too many tries. Wait ${Math.max(1, Math.ceil(e.retryAfterSeconds / 60))} min and try again.` : "Too many tries. Wait a moment and try again.";
    if ((e.status >= 500 && e.code !== "gone") || e.code === "internal" || e.code === "unavailable") return "That didn't work on our side. Try again in a moment.";
    return e.message;
  }
  return "That didn't work on our side. Try again in a moment.";
}

export const isOffline = (e: unknown): boolean => e instanceof ApiCallError && e.code === "network";
const isNoAccess = (e: unknown): boolean => e instanceof ApiCallError && (e.status === 404 || e.status === 403);

// The night -----------------------------------------------------------------------------------------

export type NightLoad =
  /** The card. `decided` is false while the crew is still voting (nothing to show but a note). */
  | { kind: "ready"; card: NightCard }
  /** Not in this plan, or no such plan. Carries nothing about the plan. */
  | { kind: "no_access" }
  | { kind: "error"; offline: boolean; message: string };

/**
 * The plan for the night: the Plan, and (once it is decided) the winning pitch and the place. A person
 * who is not an approved member of the Plan gets "no_access" and nothing else: the API answers 404 to
 * them, and a plan that came back without them in it is dropped here too.
 */
export async function loadNight(api: Client, planId: string, myId: string): Promise<NightLoad> {
  try {
    const { plan } = await api.call("getPlan", { params: { planId } });
    if (!plan.members.some((m) => m.userId === myId && m.joinApproved)) return { kind: "no_access" };
    if (!isDecidedStatus(plan.status)) return { kind: "ready", card: buildCard({ plan, winner: null, place: null, myId }) };
    const [{ pitches }, { result }] = await Promise.all([api.call("listPitches", { params: { planId } }), api.call("getResult", { params: { planId } })]);
    const winner = winningPitch(result, pitches);
    let place: Place | null = null;
    if (winner?.placeId) {
      // The place page only adds the address, pin and the venue's own numbers: the card works without it.
      place = await api.call("getPlace", { params: { placeId: winner.placeId } }).then((r) => r.place, () => null);
    }
    // An event has no place page here: ask it only whether it can be booked (pt4).
    const bookingNote = !winner?.placeId && winner?.eventId
      ? await api.call("getEvent", { params: { eventId: winner.eventId } }).then((r) => r.event.bookingNote ?? null, () => null)
      : place?.bookingNote ?? null;
    return { kind: "ready", card: buildCard({ plan, winner, place, bookingNote, myId }) };
  } catch (e) {
    if (isNoAccess(e)) return { kind: "no_access" };
    return { kind: "error", offline: isOffline(e), message: plainError(e) };
  }
}

export type MarksLoad = { kind: "ok"; view: NightView } | { kind: "error"; message: string };

/** Who is here and who is home safe. Words and times only: no place is ever sent or kept. */
export async function loadMarks(api: Client, planId: string): Promise<MarksLoad> {
  try {
    return { kind: "ok", view: await api.call("getNight", { params: { planId } }) };
  } catch (e) {
    return { kind: "error", message: plainError(e) };
  }
}

export type MarkResult = { ok: true; view: NightView } | { ok: false; message: string };

export async function sendHere(api: Client, planId: string): Promise<MarkResult> {
  try {
    return { ok: true, view: await api.call("nightHere", { params: { planId } }) };
  } catch (e) {
    return { ok: false, message: plainError(e) };
  }
}

export async function sendHomeSafe(api: Client, planId: string): Promise<MarkResult> {
  try {
    return { ok: true, view: await api.call("nightHomeSafe", { params: { planId } }) };
  } catch (e) {
    return { ok: false, message: plainError(e) };
  }
}

export type AskResult = { ok: true; view: NightView; note: string; sent: boolean } | { ok: false; message: string };

/**
 * "Home safe?" to the crew (T42). One call per tap; the server keeps the 30-minute limit and says why
 * nothing went. Words only: nothing about where anyone is goes either way.
 */
export async function askCrewHomeSafe(api: Client, planId: string, tz: string): Promise<AskResult> {
  try {
    const r = await api.call("nightAskHomeSafe", { params: { planId } });
    return { ok: true, view: r.night, note: askNote(r, tz), sent: r.outcome === "sent" };
  } catch (e) {
    return { ok: false, message: plainError(e) };
  }
}

export type AskOffer = { kind: "hidden" } | { kind: "ready"; notHome: number; guests: number } | { kind: "guests"; guests: number } | { kind: "wait"; lastAt: number; nextAt: number };

/**
 * Whether to offer "Home safe?" to this person now, from what the page already has. Only someone who is
 * in, and only while someone else still in hasn't said they're home: when everyone is home it is not
 * offered. Inside the 30 minutes after the last ask, it says when the next one can go. The server
 * checks all of this again.
 */
export function askOffer(people: Pick<NightCard["people"][number], "id" | "state" | "me" | "guest">[], marks: NightView | null, now: number): AskOffer {
  if (!marks) return { kind: "hidden" };
  const me = people.find((p) => p.me);
  if (me?.state !== "in" || me.guest) return { kind: "hidden" }; // a web guest cannot ask
  const home = new Set(marks.homeSafe.map((h) => h.userId));
  const left = people.filter((p) => p.state === "in" && !p.me && !home.has(p.id));
  const guests = left.filter((p) => p.guest).length;
  const notHome = left.length - guests;
  if (notHome === 0) return guests ? { kind: "guests", guests } : { kind: "hidden" };
  const a = marks.ask;
  if (a && now < Date.parse(a.nextAt)) return { kind: "wait", lastAt: Date.parse(a.lastAt), nextAt: Date.parse(a.nextAt) };
  return { kind: "ready", notHome, guests };
}

/** What an ask did, in words. */
export function askNote(r: NightAskResult, tz: string): string {
  if (r.outcome === "sent") return `Sent to ${r.asked} friend${r.asked === 1 ? "" : "s"} with the Plansy app. It reaches them only if their Plansy notifications are on. Guests without the app aren't asked: message them yourself.`;
  if (r.outcome === "nobody_to_ask") return "Nobody with the Plansy app is left to ask. Guests without the app aren't asked: message them yourself.";
  const a = r.night.ask;
  return a
    ? `Your crew was asked at ${clock(Date.parse(a.lastAt), tz)}. Nothing more was sent. You can ask again at ${clock(Date.parse(a.nextAt), tz)}.`
    : "Your crew was asked a moment ago. Nothing more was sent.";
}

// Saved copy, for when there is no connection -------------------------------------------------------

const COPY_KEY = "tn.night.v1";
const KEEP_MS = 7 * 24 * 3600_000;

export interface SavedCard {
  card: NightCard;
  savedAt: number;
}

type Store = Pick<Storage, "getItem" | "setItem">;

/** Keeps the card on this browser so the plan opens with no connection. Only what the person already sees. */
export function saveCard(card: NightCard, now: number, store: Store | null = safeStore()): void {
  if (!store) return;
  try {
    const all = readAll(store);
    all[`${card.myId}:${card.planId}`] = { card, savedAt: now } satisfies SavedCard;
    for (const [k, v] of Object.entries(all)) if (now - v.savedAt > KEEP_MS) delete all[k];
    store.setItem(COPY_KEY, JSON.stringify(all));
  } catch {
    // Storage full or off: the page still works online.
  }
}

export function readSavedCard(myId: string, planId: string, now: number, store: Store | null = safeStore()): SavedCard | null {
  if (!store) return null;
  const s = readAll(store)[`${myId}:${planId}`];
  if (!s || !s.card || s.card.planId !== planId || s.card.myId !== myId || typeof s.savedAt !== "number" || now - s.savedAt > KEEP_MS) return null;
  return s;
}

function readAll(store: Store): Record<string, SavedCard> {
  try {
    const raw = store.getItem(COPY_KEY);
    const v = raw ? (JSON.parse(raw) as unknown) : null;
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, SavedCard>) : {};
  } catch {
    return {};
  }
}

function safeStore(): Store | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

/** "Saved 2 h ago". */
export function savedAgo(savedAt: number, now: number): string {
  const m = Math.max(1, Math.round((now - savedAt) / 60_000));
  if (m < 60) return `Saved ${m} min ago`;
  const h = Math.round(m / 60);
  return h < 48 ? `Saved ${h} h ago` : `Saved ${Math.round(h / 24)} days ago`;
}

const TRAVEL_KEY = "tn.night.travel.v1";

/** The trip time a person picked, kept on this browser for this plan. */
export function loadTravel(myId: string, planId: string, store: Store | null = safeStore()): number | null {
  if (!store) return null;
  try {
    const v = JSON.parse(store.getItem(TRAVEL_KEY) ?? "{}") as Record<string, unknown>;
    const n = v[`${myId}:${planId}`];
    return typeof n === "number" && n >= 1 && n <= 120 ? Math.round(n) : null;
  } catch {
    return null;
  }
}

export function saveTravel(myId: string, planId: string, min: number, store: Store | null = safeStore()): void {
  if (!store) return;
  try {
    const v = JSON.parse(store.getItem(TRAVEL_KEY) ?? "{}") as Record<string, unknown>;
    store.setItem(TRAVEL_KEY, JSON.stringify({ ...(v && typeof v === "object" ? v : {}), [`${myId}:${planId}`]: min }));
  } catch {
    // not saved: the choice still counts for this visit
  }
}

// Square up -----------------------------------------------------------------------------------------

export type SquareUpLoad = { kind: "ready"; squareUp: SquareUpView | null } | { kind: "no_access" } | { kind: "error"; offline: boolean; message: string };

export async function loadSquareUp(api: Client, planId: string): Promise<SquareUpLoad> {
  try {
    const { squareUp } = await api.call("getSquareUp", { params: { planId } });
    return { kind: "ready", squareUp };
  } catch (e) {
    if (isNoAccess(e)) return { kind: "no_access" };
    return { kind: "error", offline: isOffline(e), message: plainError(e) };
  }
}

/** The contract's split for what the person who paid typed (B23's input, minus anything the routes don't take). */
export function toContractSplit(input: SquareUpInput): SquareUpSplit {
  const tip = input.tip ?? { kind: "none" as const };
  if (input.mode === "even") return { mode: "even", members: [...input.members], totalCents: input.totalCents, tip };
  if (input.mode === "custom") {
    return { mode: "custom", members: [...input.members], totalCents: input.totalCents, tip, tipSplit: input.tipSplit, fixed: input.fixed.map((f) => ({ memberId: f.memberId, shillings: f.shillings })) };
  }
  return {
    mode: "by_item",
    members: [...input.members],
    tip,
    tipSplit: input.tipSplit,
    extrasSplit: input.extrasSplit,
    items: input.items.map((i) => ({ id: i.id, label: i.label, unitPriceCents: i.unitPriceCents, quantity: i.quantity, sharedBy: [...i.sharedBy] })),
    extras: input.extras ? input.extras.map((e) => ({ label: e.label, amountCents: e.amountCents })) : undefined,
  };
}

export type SquareUpResult2 = { ok: true; squareUp: SquareUpView } | { ok: false; message: string };

async function squareUpCall(run: () => Promise<{ squareUp: SquareUpView | null }>, gone = "There's no Square up for this plan any more."): Promise<SquareUpResult2> {
  try {
    const { squareUp } = await run();
    return squareUp ? { ok: true, squareUp } : { ok: false, message: gone };
  } catch (e) {
    return { ok: false, message: plainError(e) };
  }
}

/** The person who paid the bill shares each person's amount and their own M-Pesa number. One call. */
export function createSquareUp(api: Client, planId: string, input: SquareUpInput, payToNumber: string, venueName: string | null): Promise<SquareUpResult2> {
  return squareUpCall(
    () => api.call("createSquareUp", { params: { planId }, body: { split: toContractSplit(input), payToNumber, shareNumber: true, venueName: venueName ? venueName.slice(0, 120) : null } }),
    "That didn't save. Try again.",
  );
}

export type ShareAction = "mark_paid" | "confirm" | "not_received" | "waive" | "remind" | "paid_cash";

/** A guest who came by the plan link: not a member, but can be in a split. */
export interface LinkGuest {
  id: string;
  name: string;
  state: "invited" | "in";
}

export type LinkGuestsLoad = { kind: "ok"; guests: LinkGuest[] } | { kind: "error"; message: string };

/**
 * The plan's link guests, for the organiser's split. The route answers the organiser of a group plan
 * only, so a refusal means "none to add"; a failure is said, so nobody is left out without knowing.
 */
export async function loadLinkGuests(api: Client, planId: string): Promise<LinkGuestsLoad> {
  try {
    const { guests } = await api.call("listPlanGuests", { params: { planId } });
    return {
      kind: "ok",
      guests: guests.flatMap((g) => (g.approved && g.state !== "out" ? [{ id: g.guestId, name: g.firstName, state: g.state }] : [])),
    };
  } catch (e) {
    if (e instanceof ApiCallError && (e.status === 400 || e.status === 403 || e.status === 404)) return { kind: "ok", guests: [] };
    return { kind: "error", message: plainError(e) };
  }
}

/** `seen`: the bill and amount on the payer's screen; if they changed, nothing is saved. The payer marks their own share paid ("I've paid", or "paid in cash"); the person who paid confirms, says not received, lets off or notes a reminder. */
export function sendShareAction(api: Client, planId: string, userId: string, action: ShareAction, seen?: SeenShare): Promise<SquareUpResult2> {
  return squareUpCall(() => api.call("squareUpShare", { params: { planId, userId }, body: seen ? { action, seen } : { action } }));
}

export function notePosted(api: Client, planId: string): Promise<SquareUpResult2> {
  return squareUpCall(() => api.call("squareUpPosted", { params: { planId } }));
}

export async function discardSquareUp(api: Client, planId: string): Promise<{ ok: true } | { ok: false; message: string }> {
  try {
    await api.call("discardSquareUp", { params: { planId } });
    return { ok: true };
  } catch (e) {
    return { ok: false, message: plainError(e) };
  }
}

/** Says the split in the plan chat (names and amounts only). Failing is not fatal: the person who paid sees "Post again". */
export async function postToChat(api: Client, planId: string, text: string): Promise<boolean> {
  try {
    await api.call("postMessage", { params: { planId }, body: { body: text } });
    return true;
  } catch {
    return false;
  }
}
