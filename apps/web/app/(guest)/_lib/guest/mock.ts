/**
 * LOCAL MOCK of the guest-token routes (contract.ts), until G3 builds them. Server only, loaded only
 * when GUEST_PLAN_MOCK=1 (and TONIGHTLY_ENV is local or test). Made-up plans, venues and first names.
 * It keeps the rules the real API keeps: only the SHA-256 of a token is stored; a wrong token is
 * refused even with a good link; names go only to a guest who is in; a vote of In marks the guest
 * as in; in Simple mode an In is the guest's pick and moves between options; the vote is In, Maybe
 * or Pass; locked plans take no votes but still take a join, in or out and a name; and option totals
 * follow GD-10 in the open vote (after your own vote).
 *
 * Codes: ASKGROUP1 ("I decide", plan/25: one place, yes, no or suggest), ASKWASON1 (the same, was on and is over), FRIDINNER (Simple mode), OPENVOTE1 (open vote), LOCKEDPLAN (It's on), RSVPNIGHT (RSVP only).
 */
import { createHash, randomBytes } from "node:crypto";
import { cleanFirstName, DEFAULT_GUEST_NAME, isLinkCode, isOpenStatus, VOTE_VALUES, type GuestCard, type GuestOption, type GuestState, type PlanStatus, type JoinAnswer, type Suggest, type VoteValue } from "./contract";
import { iDecideMockCard, iDecideMockInstant } from "./mock-i-decide";
import { GUEST_WORDS_MAX, GUEST_WORDS_PER_PLAN, tidyWords, wordCount, type IDecideSuggestion } from "@tonightly/contracts";
import type { GuestBackend } from "./backend";
import { fail, ok, type Outcome } from "./outcome";
import { takesAnswers } from "./present";

type Place = { id: string; name: string; meta: string };
type Seed = { in: number; maybe: number; pass: number };
type Guest = { id: string; name: string; state: GuestState; votes: Map<string, VoteValue>; pick: string | null; pitched?: boolean; asks?: number; rev?: number; suggestion?: IDecideSuggestion; words?: string; typed?: number };

/** Made-up places a guest can look for and suggest. */
const MORE = [
  { id: "p-pepper", name: "Pepper Court", meta: "Swahili · Westlands" },
  { id: "p-bluedoor", name: "Blue Door Bar", meta: "Bar · Kilimani" },
  { id: "p-mango", name: "Mango Terrace", meta: "Rooftop · Westlands" },
];
export const MOCK_ASKS_A_DAY = 10;
const CHANGED = "The time has just changed. Have a look, then answer.";

function suggestOf(plan: Plan, guest: Guest | null): Suggest {
  if (!isOpenStatus(plan.status)) return "closed";
  if (plan.shape !== "pick_place") return "organiser";
  if (guest?.state === "out") return "out";
  if (guest?.pitched) return "used";
  return plan.mode === "simple" && plan.places.length >= 3 ? "full" : "open";
}
type Plan = {
  code: string; planId: string; status: PlanStatus; mode: "simple" | "open"; shape: GuestCard["shape"];
  title: string; area: string; organiser: string; window: { start: string; end: string };
  cutoff: string | null; places: Place[]; seeds: Record<string, Seed>; members: string[]; winnerId: string | null;
  guests: Map<string, Guest>; // key: token hash
  /** plan/25: the version of the question. */
  ask?: { rev: number };
};

/** In, out, a name and joining follow the API (every mock plan is a group-loop plan): all but a happened or ended plan. */
const takesPeople = (s: PlanStatus): boolean => takesAnswers({ status: s });

const hash = (t: string) => createHash("sha256").update(t, "utf8").digest("hex");

const SAFFRON = { id: "p-saffron", name: "Saffron Yard", meta: "Indian grill · KSh 2,400" };
const LANTERN = { id: "p-lantern", name: "Lantern House", meta: "Rooftop grill · KSh 1,800" };
const KIKO = { id: "p-kiko", name: "Kiko's Kitchen", meta: "Street food · KSh 900" };
const FRI = { start: "2026-12-04T17:00:00Z", end: "2026-12-04T20:00:00Z" }; // 8pm to 11pm in Nairobi

/** A week from now at 7pm in Nairobi, so the made-up question is never over. */
const inAWeek = (hourUtc: number) => new Date(Math.floor(Date.now() / 86_400_000 + 7) * 86_400_000 + hourUtc * 3_600_000).toISOString();
const FRI_NEXT = { start: inAWeek(16), end: inAWeek(19) };

function seedWorld(): Map<string, Plan> {
  const mk = (p: Omit<Plan, "guests" | "planId">): Plan => ({ ...p, planId: `plan-${p.code.toLowerCase()}`, guests: new Map() });
  const plans = [
    mk({ code: "ASKGROUP1", status: "voting", mode: "simple", shape: "pick_place", title: "Dinner", area: "Westlands", organiser: "Amani", window: FRI_NEXT, cutoff: null,
      places: [{ id: "p-mlima", name: "Mlima Rooftop", meta: "Rooftop grill · Westlands" }], seeds: {}, members: ["Amani"], winnerId: null, ask: { rev: 1 } }),
    mk({ code: "ASKWASON1", status: "locked", mode: "simple", shape: "pick_place", title: "Dinner", area: "Westlands", organiser: "Amani", window: FRI, cutoff: null,
      places: [{ id: "p-mlima", name: "Mlima Rooftop", meta: "Rooftop grill · Westlands" }], seeds: {}, members: ["Amani"], winnerId: "p-mlima", ask: { rev: 1 } }),
    mk({ code: "FRIDINNER", status: "voting", mode: "simple", shape: "pick_place", title: "Dinner", area: "Westlands", organiser: "Amani", window: FRI, cutoff: "2026-12-04T15:00:00Z",
      places: [SAFFRON, LANTERN], seeds: { [SAFFRON.id]: { in: 3, maybe: 0, pass: 0 }, [LANTERN.id]: { in: 1, maybe: 0, pass: 0 } }, members: ["Wanjiru", "Kamau", "Amani", "Zara"], winnerId: null }),
    mk({ code: "OPENVOTE1", status: "voting", mode: "open", shape: "pick_place", title: "Birthday drinks", area: "Kilimani", organiser: "Wanjiru", window: FRI, cutoff: "2026-12-04T15:00:00Z",
      places: [SAFFRON, LANTERN, KIKO], seeds: { [SAFFRON.id]: { in: 2, maybe: 1, pass: 0 }, [LANTERN.id]: { in: 1, maybe: 1, pass: 1 }, [KIKO.id]: { in: 0, maybe: 0, pass: 2 } }, members: ["Wanjiru", "Brian", "Achieng"], winnerId: null }),
    mk({ code: "LOCKEDPLAN", status: "locked", mode: "simple", shape: "pick_place", title: "Dinner", area: "Westlands", organiser: "Amani", window: FRI, cutoff: null,
      places: [SAFFRON, LANTERN], seeds: { [SAFFRON.id]: { in: 4, maybe: 0, pass: 0 }, [LANTERN.id]: { in: 1, maybe: 0, pass: 0 } }, members: ["Wanjiru", "Kamau", "Amani", "Zara"], winnerId: SAFFRON.id }),
    mk({ code: "RSVPNIGHT", status: "locked", mode: "simple", shape: "rsvp", title: "Sunday brunch", area: "Karen", organiser: "Kamau", window: { start: "2026-12-06T08:00:00Z", end: "2026-12-06T11:00:00Z" }, cutoff: null,
      places: [{ id: "p-thornhill", name: "Thornhill Gardens", meta: "Brunch · KSh 1,500" }], seeds: {}, members: ["Kamau", "Imani"], winnerId: "p-thornhill" }),
  ];
  return new Map(plans.map((p) => [p.code, p]));
}

const G = globalThis as unknown as { __guestPlanMock?: Map<string, Plan> };
const world = (): Map<string, Plan> => (G.__guestPlanMock ??= seedWorld());
/** Tests start each case from the seed. */
export function resetMock(): void {
  G.__guestPlanMock = seedWorld();
}
/** Tests move a plan on (the organiser locks it after a guest has joined). */
export function setMockStatus(code: string, status: PlanStatus): void {
  const plan = world().get(code);
  if (plan) plan.status = status;
}

function find(code: string, token: string | null): Outcome<{ plan: Plan; guest: Guest | null }> {
  const plan = isLinkCode(code) ? world().get(code) : undefined;
  if (!plan) return fail("gone");
  if (token === null) return ok({ plan, guest: null });
  // A token that does not belong to this plan's guests is refused, even with a good link.
  const guest = plan.guests.get(hash(token));
  return guest ? ok({ plan, guest }) : fail("bad_token");
}

function counts(plan: Plan, placeId: string): { in: number; maybe: number; pass: number } {
  const c = { ...(plan.seeds[placeId] ?? { in: 0, maybe: 0, pass: 0 }) };
  for (const g of plan.guests.values()) {
    if (g.state === "out") continue;
    const v = plan.mode === "simple" ? (g.pick === placeId ? "in" : undefined) : g.votes.get(placeId);
    if (v) c[v] += 1;
  }
  return c;
}

function inCount(plan: Plan): number {
  return plan.members.length + [...plan.guests.values()].filter((g) => g.state === "in").length;
}

function cardOf(plan: Plan, guest: Guest | null): GuestCard {
  const voted = guest !== null && (guest.pick !== null || guest.votes.size > 0);
  const options: GuestOption[] = plan.shape === "rsvp" ? [] : plan.places.map((p) => {
    const mine = guest && guest.state !== "out" ? (plan.mode === "simple" ? (guest.pick === p.id ? "in" : null) : guest.votes.get(p.id) ?? null) : null;
    return {
      pitchId: p.id, name: p.name, meta: p.meta, photoUrl: null,
      // Simple mode shows how many picked each place (prototype); the open vote only after your own vote (GD-10).
      counts: plan.mode === "simple" || voted ? counts(plan, p.id) : null,
      mine, picked: plan.mode === "simple" && guest?.pick === p.id && guest.state !== "out",
    };
  });
  const win = plan.winnerId ? plan.places.find((p) => p.id === plan.winnerId) ?? null : null;
  const isIn = guest?.state === "in";
  return {
    planId: plan.planId, status: plan.status, mode: plan.mode, shape: plan.shape, title: plan.title, area: plan.area,
    date: plan.window.start.slice(0, 10), window: plan.window, cutoff: plan.cutoff, organiser: plan.organiser,
    inCount: inCount(plan), options,
    winner: win ? { pitchId: win.id, name: win.name, meta: win.meta, photoUrl: null, why: plan.shape === "rsvp" ? null : "Most people picked it." } : null,
    you: guest ? { firstName: guest.name, state: guest.state } : null,
    // Names only for a guest who is in. A stranger, or a guest who is out, gets none.
    names: isIn ? [...plan.members, ...[...plan.guests.values()].filter((g) => g.state === "in").map((g) => g.name)] : null,
    plusGuests: 0,
    suggest: suggestOf(plan, guest),
    ...(plan.ask ? { iDecide: iDecideMockCard({ status: plan.status, window: plan.window, area: plan.area, place: plan.places[0]!.name, rev: plan.ask.rev, inCount: inCount(plan), guest }) } : {}),
  };
}

export function mockBackend(): GuestBackend {
  return {
    card: async (code, token) => {
      const f = find(code, token);
      return f.ok ? ok(cardOf(f.value.plan, f.value.guest)) : f;
    },
    join: async (code, firstName, first?: JoinAnswer) => {
      const f = find(code, null);
      if (!f.ok) return f;
      const { plan } = f.value;
      if (!takesPeople(plan.status)) return fail("closed");
      if (plan.guests.size >= 40) return fail("closed", "This plan is full.");
      if (first && !plan.ask) return fail("bad_request");
      if (first && first.rev !== plan.ask!.rev) return fail("refused", CHANGED);
      const token = randomBytes(24).toString("base64url");
      const guest: Guest = { id: `guest-${plan.guests.size + 1}`, name: cleanFirstName(firstName) ?? DEFAULT_GUEST_NAME, state: first?.state ?? "invited", votes: new Map(), pick: null };
      plan.guests.set(hash(token), guest);
      return ok({ token, card: cardOf(plan, guest) });
    },
    vote: async (code, token, pitchId, value) => {
      const f = find(code, token);
      if (!f.ok) return f;
      const { plan, guest } = f.value;
      if (!guest) return fail("bad_token");
      // As the API: an RSVP plan has one place (409 conflict, shown with the API's message); then the vote closes at the lock.
      if (plan.shape === "rsvp") return fail("unavailable", "This plan has one place: just say you're in.");
      if (!isOpenStatus(plan.status)) return fail("closed");
      if (!plan.places.some((p) => p.id === pitchId) || !VOTE_VALUES.includes(value)) return fail("bad_request");
      if (plan.mode === "simple") {
        if (value !== "in") return fail("bad_request", "In Simple mode you pick one place with I'm in.");
        guest.pick = pitchId;
      } else {
        guest.votes.set(pitchId, value);
      }
      if (value === "in") guest.state = "in";
      return ok(cardOf(plan, guest));
    },
    answer: async (code, token, state, rev) => {
      const f = find(code, token);
      if (!f.ok) return f;
      const { plan, guest } = f.value;
      if (!guest) return fail("bad_token");
      if (state !== "in" && state !== "out") return fail("bad_request");
      if (!takesPeople(plan.status)) return fail("closed");
      if (rev !== undefined && plan.ask && rev !== plan.ask.rev) return fail("refused", CHANGED);
      // Out clears the pick, also after the lock; the guest is not counted while out.
      if (state === "out") guest.pick = null;
      guest.state = state;
      return ok(cardOf(plan, guest));
    },
    rename: async (code, token, firstName) => {
      const f = find(code, token);
      if (!f.ok) return f;
      const { plan, guest } = f.value;
      if (!guest) return fail("bad_token");
      if (!takesPeople(plan.status)) return fail("closed");
      const name = cleanFirstName(firstName);
      if (!name) return fail("bad_request", "Type a first name, up to 40 characters.");
      guest.name = name;
      return ok(cardOf(plan, guest));
    },
    spots: async (code, token, q) => {
      const f = find(code, token);
      if (!f.ok) return f;
      if (!f.value.guest) return fail("bad_token");
      const needle = q.trim().toLowerCase();
      return ok({ spots: MORE.filter((p) => p.name.toLowerCase().includes(needle)).map((p) => ({ placeId: p.id, name: p.name, meta: p.meta })) });
    },
    pitch: async (code, token, target) => {
      const f = find(code, token);
      if (!f.ok) return f;
      const { plan, guest } = f.value;
      if (!guest) return fail("bad_token");
      if (!isOpenStatus(plan.status)) return fail("closed", "This Plan is decided or closed. Changes are off.");
      if (guest.pitched) return fail("refused", "You can suggest one place.");
      const place = "placeId" in target ? MORE.find((p) => p.id === target.placeId) : undefined;
      if (!place) return fail("refused", "That place or event isn't listed.");
      if (plan.places.some((p) => p.id === place.id)) return fail("refused", "Someone already pitched that. Vote for it instead.");
      if (suggestOf(plan, guest) !== "open") return fail("refused", "On this plan you can't add a place now.");
      plan.places.push(place);
      guest.pitched = true;
      return ok(cardOf(plan, guest));
    },
    suggest: async (code, token, body) => {
      const f = find(code, token);
      if (!f.ok) return f;
      const { plan, guest } = f.value;
      if (!guest) return fail("bad_token");
      if (!plan.ask) return fail("refused", "On this plan you can't suggest something else.");
      if (!isOpenStatus(plan.status)) return fail("closed", "This Plan is decided or closed. Changes are off.");
      const place = "placeId" in body ? MORE.find((p) => p.id === body.placeId) : undefined;
      if ("placeId" in body && !place) return fail("refused", "That place isn't listed.");
      guest.suggestion = { id: "00000000-0000-4000-8000-000000000001", by: guest.name, start: "when" in body ? iDecideMockInstant(body.when) : null, placeName: place?.name ?? null };
      delete guest.words;
      return ok(cardOf(plan, guest));
    },
    sayWords: async (code, token, raw) => {
      const f = find(code, token);
      if (!f.ok) return f;
      const { plan, guest } = f.value;
      if (!guest) return fail("bad_token");
      if (!plan.ask) return fail("refused", "On this plan you can't suggest something else.");
      if (!isOpenStatus(plan.status)) return fail("closed", "It's on, so suggestions are closed.");
      const text = tidyWords(raw);
      if (text === "") return fail("bad_request", "Type something first.");
      if (wordCount(text) > GUEST_WORDS_MAX) return fail("bad_request", `Keep it to ${GUEST_WORDS_MAX} characters.`);
      if (text === guest.words) return ok(cardOf(plan, guest));
      if ((guest.typed ?? 0) >= GUEST_WORDS_PER_PLAN) return fail("refused", `You have typed ${GUEST_WORDS_PER_PLAN} suggestions on this plan, and that is the most.`);
      guest.typed = (guest.typed ?? 0) + 1;
      guest.words = text;
      delete guest.suggestion;
      return ok(cardOf(plan, guest));
    },
    deleteWords: async (code, token) => {
      const f = find(code, token);
      if (!f.ok) return f;
      const { plan, guest } = f.value;
      if (!guest) return fail("bad_token");
      delete guest.words;
      return ok(cardOf(plan, guest));
    },
    // The mock plans have no "most people", so nobody is ever in line.
    takeSeat: async (code, token) => {
      const f = find(code, token);
      if (!f.ok) return f;
      return f.value.guest ? fail("refused", "No seat is offered to you right now.") : fail("bad_token");
    },
    leaveLine: async (code, token) => {
      const f = find(code, token);
      if (!f.ok) return f;
      return f.value.guest ? fail("refused", "You're not in line for this plan.") : fail("bad_token");
    },
    ask: async (code, token, question) => {
      const f = find(code, token);
      if (!f.ok) return f;
      const { plan, guest } = f.value;
      if (!guest) return fail("bad_token");
      if (plan.status === "happened") return fail("closed", "This plan has happened.");
      guest.asks = (guest.asks ?? 0) + 1;
      if (guest.asks > MOCK_ASKS_A_DAY) return fail("limit", "That's your questions for Tilly today. Ask again tomorrow.");
      if (/\bbook/i.test(question)) return ok({ kind: "refused", message: "Tilly can't book from a shared plan.", picks: [] });
      return ok({
        kind: "picks",
        message: `Around ${plan.area} for your time:`,
        picks: MORE.slice(0, 2).map((p) => ({ kind: "place" as const, refId: p.id, name: p.name, meta: p.meta, cautions: [] })),
      });
    },
  };
}
