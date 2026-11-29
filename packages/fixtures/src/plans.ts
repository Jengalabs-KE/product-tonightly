import { createHash } from "node:crypto";
import { fixtureId } from "./ids.js";
import { fakeTill } from "./phones.js";
import { CREWS, ageOn, crewId, personId, personSeed } from "./people.js";
import { NAIROBI, areaId } from "./reference.js";
import type { Rng } from "./rng.js";
import { addMinutes, eat, fromAnchor, localDate, type Clock } from "./time.js";
import type {
  BookingEventRow,
  BookingMessageRow,
  BookingRow,
  BookingState,
  EventRow,
  FakeVenueBehaviour,
  FakeVenueScript,
  PartyDetailsRow,
  PartyRsvpRow,
  PaymentIntentRow,
  PitchRow,
  PlaceRow,
  PlanAvailabilityRow,
  PlanMemberRow,
  PlanMessageRow,
  PlanPrivateNeedsRow,
  PlanResultRow,
  PlanRow,
  PlanStatus,
  SquareUpRow,
  SquareUpShareRow,
  UserApprovalRow,
  VoteRow,
  VoteValue,
} from "./types.js";
import { reply } from "./whatsapp.js";

export interface PlansWorld {
  plans: PlanRow[];
  plan_members: PlanMemberRow[];
  plan_availability: PlanAvailabilityRow[];
  plan_private_needs: PlanPrivateNeedsRow[];
  pitches: PitchRow[];
  votes: VoteRow[];
  plan_results: PlanResultRow[];
  plan_messages: PlanMessageRow[];
  party_details: PartyDetailsRow[];
  party_rsvps: PartyRsvpRow[];
  bookings: BookingRow[];
  booking_events: BookingEventRow[];
  booking_messages: BookingMessageRow[];
  user_approvals: UserApprovalRow[];
  square_ups: SquareUpRow[];
  square_up_shares: SquareUpShareRow[];
  payment_intents: PaymentIntentRow[];
}

interface PlanSpec {
  key: string;
  why: string;
  crew: string | null;
  organiser: string;
  /** Extra people beyond the Crew (web guests, friends). */
  extra?: { key: string; via: PlanMemberRow["joined_via"] }[];
  /** People from the Crew who were not invited. */
  leaveOut?: string[];
  kind: "plan" | "party";
  occasion: string;
  title: string;
  day: number;
  window: [string, string];
  area: string;
  status: PlanStatus;
  /** Minutes from the anchor. Negative means the deadline has passed. */
  deadlineMin: number;
  categories: string[];
  pitchCount: number;
  booking?: { behaviour: FakeVenueBehaviour; outcome: "waiting" | "counter_offered" | "confirmed" | "completed" | "declined_then_confirmed" };
}

const SPECS: readonly PlanSpec[] = [
  { key: "draft-friday-dinner", why: "Draft: organiser has not sent invites yet", crew: "friday-crew", organiser: "amani", kind: "plan", occasion: "dinner", title: "Dinner next Friday", day: 7, window: ["19:00", "22:00"], area: "westlands", status: "draft", deadlineMin: 7 * 24 * 60 - 300, categories: ["food"], pitchCount: 0 },
  { key: "gathering-campus-munchies", why: "Gathering: answers coming in; one member under 18", crew: "campus-squad", organiser: "baraka", kind: "plan", occasion: "munchies", title: "Cheap eats tonight", day: 0, window: ["18:00", "21:00"], area: "cbd", status: "gathering", deadlineMin: 240, categories: ["food"], pitchCount: 2 },
  { key: "voting-friday-tonight", why: "Voting: the main demo Plan, with a web guest and a peanut allergy", crew: "friday-crew", organiser: "amani", extra: [{ key: "dennis", via: "link" }], kind: "plan", occasion: "dinner", title: "Friday dinner and drinks", day: 0, window: ["19:00", "23:30"], area: "westlands", status: "voting", deadlineMin: 120, categories: ["food", "drinks"], pitchCount: 5 },
  { key: "locked-parklands-dinner", why: "Locked: the winner meets halal, Hindu vegetarian, Jain and no-pork rules", crew: "parklands-table", organiser: "farah", kind: "plan", occasion: "dinner", title: "Saturday dinner", day: 1, window: ["19:00", "22:00"], area: "parklands", status: "locked", deadlineMin: -30, categories: ["food"], pitchCount: 4 },
  { key: "booking-office-drinks", why: "Booking: request sent, venue has not answered", crew: "office-afterwork", organiser: "kevin", extra: [{ key: "grace", via: "whatsapp" }], kind: "plan", occasion: "drinks", title: "Thursday afterwork", day: 0, window: ["18:00", "21:00"], area: "westlands", status: "booking", deadlineMin: -60, categories: ["drinks"], pitchCount: 4, booking: { behaviour: "slow_confirm", outcome: "waiting" } },
  { key: "booking-board-counter", why: "Booking: the venue offered another time", crew: "board-dinner", organiser: "kamau", kind: "plan", occasion: "dinner", title: "Board dinner", day: 1, window: ["19:30", "22:30"], area: "westlands", status: "booking", deadlineMin: -120, categories: ["food", "hospitality"], pitchCount: 4, booking: { behaviour: "counter_offer", outcome: "counter_offered" } },
  { key: "booked-karen-brunch", why: "Booked: confirmed with a deposit paid in the sandbox", crew: "karen-parents", organiser: "mwangi", kind: "plan", occasion: "brunch", title: "Sunday brunch with the kids", day: 2, window: ["10:30", "13:30"], area: "karen", status: "booked", deadlineMin: -24 * 60, categories: ["food", "hospitality", "family"], pitchCount: 3, booking: { behaviour: "deposit_first", outcome: "confirmed" } },
  { key: "happened-friday-last-week", why: "Happened: Square up, Takes and visits afterwards", crew: "friday-crew", organiser: "nyokabi", leaveOut: ["kevin"], kind: "plan", occasion: "dinner", title: "Last Friday", day: -7, window: ["19:00", "23:00"], area: "kilimani", status: "happened", deadlineMin: -7 * 24 * 60 - 300, categories: ["food"], pitchCount: 4, booking: { behaviour: "quick_confirm", outcome: "completed" } },
  { key: "cancelled-campus-movie", why: "Cancelled by the organiser", crew: "campus-squad", organiser: "zawadi", kind: "plan", occasion: "night_out", title: "Movie night", day: -1, window: ["18:30", "22:00"], area: "cbd", status: "cancelled", deadlineMin: -2 * 24 * 60, categories: ["culture"], pitchCount: 2 },
  { key: "expired-office-quiz", why: "Expired: deadline passed with no Pitches", crew: "office-afterwork", organiser: "otieno", kind: "plan", occasion: "drinks", title: "Quiz night?", day: -14, window: ["19:00", "22:00"], area: "kilimani", status: "expired", deadlineMin: -14 * 24 * 60 - 120, categories: ["drinks"], pitchCount: 0 },
  { key: "happened-board-replan", why: "Happened after a re-plan: first venue said no, second said yes", crew: "board-dinner", organiser: "njeri", kind: "plan", occasion: "dinner", title: "Quarterly dinner", day: -21, window: ["19:30", "22:30"], area: "gigiri", status: "happened", deadlineMin: -21 * 24 * 60 - 300, categories: ["food", "hospitality"], pitchCount: 4, booking: { behaviour: "decline_full", outcome: "declined_then_confirmed" } },
  { key: "party-kevin-birthday", why: "A party: private address, RSVPs from members and web guests", crew: null, organiser: "kevin", extra: [{ key: "amani", via: "app" }, { key: "wanjiru", via: "app" }, { key: "otieno", via: "link" }, { key: "nyokabi", via: "app" }, { key: "dennis", via: "link" }, { key: "grace", via: "link" }, { key: "juma", via: "whatsapp" }], kind: "party", occasion: "party", title: "Kevin's birthday", day: 8, window: ["20:00", "02:00"], area: "kilimani", status: "gathering", deadlineMin: 6 * 24 * 60, categories: [], pitchCount: 0 },
];

export function planId(key: string): string {
  return fixtureId(`plan:${key}`);
}

const CODE_ALPHABET = "ACDEFGHJKMNPQRTUVWXY34679";

function code(rng: Rng, n: number): string {
  let s = "";
  for (let i = 0; i < n; i++) s += CODE_ALPHABET[rng.int(0, CODE_ALPHABET.length - 1)];
  return s;
}

function hash(x: unknown): string {
  return createHash("sha256").update(JSON.stringify(x)).digest("hex");
}

/** Does a place break a member's hard limits? Only facts we hold count. */
export function breaksLimits(p: PlaceRow, personKey: string, onDate = "2027-02-05"): string[] {
  const s = personSeed(personKey);
  const out: string[] = [];
  const rules = [...s.diet, ...s.faith];
  for (const r of rules) {
    if (r === "no_alcohol") continue; // a place that serves alcohol can still serve someone who does not drink
    const needs = r === "hindu_vegetarian" || r === "jain" ? "vegetarian" : r;
    if (!p.diet_support.includes(needs)) out.push(`diet_${r}`);
  }
  if (s.allergies.length && p.allergen_data === "unknown") out.push("allergen_unknown");
  if (p.age_limit !== null && ageOn(s.born, onDate) < p.age_limit) out.push("age");
  return out;
}

export function buildPlans(
  places: PlaceRow[],
  events: EventRow[],
  scripts: FakeVenueScript[],
  rng: Rng,
  clock: Clock,
): PlansWorld {
  const w: PlansWorld = {
    plans: [], plan_members: [], plan_availability: [], plan_private_needs: [], pitches: [], votes: [],
    plan_results: [], plan_messages: [], party_details: [], party_rsvps: [], bookings: [], booking_events: [],
    booking_messages: [], user_approvals: [], square_ups: [], square_up_shares: [], payment_intents: [],
  };
  const live = places.filter((p) => p.listing_status === "live" && p.status === "open");
  const usedScripts = new Set<string>();
  let waSeq = 1;

  for (const spec of SPECS) {
    const id = planId(spec.key);
    const date = localDate(clock, spec.day);
    const start = eat(date, spec.window[0]);
    let end = eat(date, spec.window[1]);
    if (end <= start) end = addMinutes(end, 24 * 60);
    const deadline = addMinutes(clock.anchor.toISOString(), spec.deadlineMin);
    const created = addMinutes(deadline, -rng.int(6, 30) * 60);

    const crew = spec.crew ? CREWS.find((c) => c.key === spec.crew)! : null;
    const memberKeys = [
      spec.organiser,
      ...(crew?.members ?? []).filter((m) => m !== spec.organiser && !(spec.leaveOut ?? []).includes(m)),
      ...(spec.extra ?? []).map((e) => e.key),
    ].filter((k, i, a) => a.indexOf(k) === i);

    const plan: PlanRow = {
      id,
      fixture_key: `plan:${spec.key}`,
      crew_id: spec.crew ? crewId(spec.crew) : null,
      organiser_id: personId(spec.organiser),
      kind: spec.kind,
      occasion: spec.occasion,
      title: spec.title,
      city_id: NAIROBI.id,
      area_id: areaId(spec.area),
      date,
      proposed_window: { start, end },
      agreed_window: ["locked", "booking", "booked", "happened"].includes(spec.status) ? { start, end: addMinutes(start, 150) } : null,
      deadline,
      extended: spec.key === "locked-parklands-dinner",
      status: spec.status,
      settings: {
        anonymous_pitches: false,
        anonymous_votes: spec.crew !== "board-dinner",
        tilly_picks: true,
        pitch_limit: 3,
        anyone_with_link: spec.kind === "party" || Boolean(spec.extra?.some((e) => e.via === "link")),
        approval_needed: spec.kind === "party",
      },
      link_code: code(rng, 8),
      keycode: String(rng.int(100_000, 999_999)),
      max_members: 40,
    };
    w.plans.push(plan);

    // Members, availability and private needs.
    const answeredShare = spec.status === "draft" ? 0 : spec.status === "gathering" ? 0.6 : 1;
    const states: Record<string, PlanMemberRow["state"]> = {};
    memberKeys.forEach((k, i) => {
      const extra = spec.extra?.find((e) => e.key === k);
      const answered = i === 0 || rng.next() < answeredShare;
      const out = spec.status !== "draft" && i > 0 && answered && rng.chance(0.1);
      const state: PlanMemberRow["state"] = spec.status === "draft" && i > 0 ? "invited" : !answered ? "invited" : out ? "out" : rng.chance(0.1) && spec.status === "gathering" ? "maybe" : "in";
      states[k] = state;
      w.plan_members.push({
        id: fixtureId(`pm:${spec.key}:${k}`),
        plan_id: id,
        user_id: personId(k),
        role: i === 0 ? "organiser" : "member",
        state,
        joined_via: extra?.via ?? "app",
        join_approved: spec.kind === "party" ? k !== "juma" : true,
        answered_at: answered ? addMinutes(created, rng.int(5, 200)) : null,
      });
      if (!answered || spec.kind === "party") return;
      const answer = state === "out" ? "cant" : rng.chance(0.2) ? "other_time" : "works";
      w.plan_availability.push({
        id: fixtureId(`avail:${spec.key}:${k}`),
        plan_id: id,
        user_id: personId(k),
        answer,
        ranges: answer === "works" ? [{ start, end }] : answer === "other_time" ? [{ start: addMinutes(start, 60), end }] : [],
      });
      const seed = personSeed(k);
      if (state !== "out") {
        const startArea = seed.starts[0]!;
        w.plan_private_needs.push({
          id: fixtureId(`needs:${spec.key}:${k}`),
          plan_id: id,
          user_id: personId(k),
          budget_cap_minor: Math.round((seed.spend * (rng.chance(0.5) ? 1 : 1.3)) / 100) * 100 * 100,
          not_tonight: seed.faith.includes("no_alcohol") ? ["club"] : rng.chance(0.2) ? [rng.pick(["club", "loud", "smoking-area"])] : [],
          // Rounded to about 500 m: three decimals of a degree, snapped to 0.005.
          start_point: rng.chance(0.4) ? roundedPoint(startArea) : null,
          start_area_id: areaId(startArea),
        });
      }
    });

    // Pitches.
    const inKeys = memberKeys.filter((k) => states[k] === "in");
    const pool = live
      .filter((p) => spec.categories.includes(p.category))
      .sort((a, b) => a.id.localeCompare(b.id));
    const nearby = pool.filter((p) => p.area === spec.area);
    const choices = rng.sample(nearby.length >= spec.pitchCount ? nearby : pool, spec.pitchCount);
    // Replace one pitch with a matching event for the Friday demo Plan.
    const pitches: PitchRow[] = choices.map((p, i) => {
      const byTilly = i >= spec.pitchCount - 2 && spec.pitchCount >= 3;
      const by = byTilly ? "tilly" : personId(memberKeys[i % memberKeys.length]!);
      const flags: Record<string, boolean> = {};
      for (const k of inKeys) for (const f of breaksLimits(p, k, date)) flags[f] = true;
      return {
        id: fixtureId(`pitch:${spec.key}:${p.slug}`),
        plan_id: id,
        target_type: "place",
        target_id: p.id,
        pitched_by: by,
        source: byTilly ? "tilly" : rng.pick(["search", "feed", "saved", "link_paste"] as const),
        reason: byTilly ? `Fits everyone's budget and is about ${rng.int(8, 25)} minutes for most of you` : null,
        hard_limit_flags: flags,
        status: "active",
      };
    });
    if (spec.key === "voting-friday-tonight") {
      const ev = events.find((e) => e.category === "nightlife" && e.status === "scheduled" && e.starts_at.slice(0, 10) === date && e.place_id);
      if (ev) {
        pitches.push({ id: fixtureId(`pitch:${spec.key}:${ev.fixture_key}`), plan_id: id, target_type: "event", target_id: ev.id, pitched_by: personId("kevin"), source: "feed", reason: null, hard_limit_flags: {}, status: "active" });
      }
      if (pitches[0]) pitches[0].status = "replaced";
    }
    w.pitches.push(...pitches);

    // Votes.
    const votingDone = ["locked", "booking", "booked", "happened"].includes(spec.status);
    if (spec.status === "voting" || votingDone) {
      const active = pitches.filter((p) => p.status === "active");
      for (const k of inKeys) {
        if (spec.status === "voting" && rng.chance(0.35)) continue; // not voted yet
        let loved = false;
        for (const p of active) {
          let v: VoteValue = rng.weighted<VoteValue>([["love", 2], ["in", 4], ["maybe", 3], ["pass", 2]]);
          if (v === "love" && loved) v = "in";
          if (v === "love") loved = true;
          w.votes.push({ id: fixtureId(`vote:${spec.key}:${k}:${p.target_id}`), plan_id: id, pitch_id: p.id, user_id: personId(k), value: v, via: spec.extra?.some((e) => e.key === k) ? "list" : rng.pick(["list", "swipe"] as const), cast_at: addMinutes(created, rng.int(30, 300)) });
        }
      }
    }

    // Result.
    let winner: PitchRow | undefined;
    if (votingDone) {
      const active = pitches.filter((p) => p.status === "active");
      const score = (p: PitchRow) => {
        const map: Record<VoteValue, number> = { love: 1, in: 0.8, maybe: 0.55, pass: 0 };
        const vs = w.votes.filter((v) => v.pitch_id === p.id);
        return vs.length ? vs.reduce((s, v) => s + map[v.value], 0) / vs.length : 0;
      };
      const ranked = [...active].sort((a, b) => score(b) - score(a) || a.id.localeCompare(b.id));
      winner = ranked[0];
      if (winner) {
        w.plan_results.push({
          id: fixtureId(`result:${spec.key}`),
          plan_id: id,
          winning_pitch_id: winner.id,
          runner_up_pitch_ids: ranked.slice(1, 3).map((p) => p.id),
          score_parts: Object.fromEntries(ranked.map((p) => [p.id, { votes: round2(score(p)), taste: round2(0.5 + rng.next() * 0.4), travel: round2(0.4 + rng.next() * 0.5), budget: round2(0.6 + rng.next() * 0.4), bookability: 0.9 }])),
          reasons_shown: ["Most of you loved it or said yes", "Inside everyone's budget", "Short trip for most of the group"],
          locked_how: spec.deadlineMin < 0 && spec.key !== "locked-parklands-dinner" ? "deadline" : "extension",
          tie_break: null,
          engine_version: "huddle-engine@0.1.0",
          weights_version: "weights-2027-01",
          locked_at: deadline,
        });
      }
    }

    // Messages.
    const msg = (author: PlanMessageRow["author"], text: string, at: string, kind: PlanMessageRow["kind"] = "text", card: string | null = null) =>
      w.plan_messages.push({ id: fixtureId(`msg:${spec.key}:${w.plan_messages.length}`), plan_id: id, author, kind, text, card_ref: card, at });
    msg("system", `${personSeed(spec.organiser).first_name} started the Plan`, created, "status");
    if (spec.status !== "draft") {
      msg("tilly", "Tap when you're free tonight, then add a place. Your budget and limits stay private.", addMinutes(created, 1));
      msg(personId(memberKeys[1] ?? spec.organiser), rng.pick(["I'm in!", "Niko ready", "Somewhere not too far please", "Can we do somewhere with parking?"]), addMinutes(created, 40));
    }
    if (winner) msg("tilly", "It's decided. Tap to see why it won.", deadline, "card", winner.id);
    if (spec.status === "cancelled") msg("system", "The organiser cancelled this Plan", addMinutes(deadline, -60), "status");
    if (spec.status === "expired") msg("system", "Nobody added a place before the deadline, so this Plan closed", deadline, "status");

    // Party details.
    if (spec.kind === "party") {
      w.party_details.push({
        plan_id: id,
        host_id: personId(spec.organiser),
        type: "birthday",
        visibility: "invite_only",
        private_address: "House 12, Fixture Court, Kilimani (shown after an accepted RSVP)",
        plus_ones_allowed: 1,
        max_guests: 25,
        rsvp_deadline: addMinutes(start, -24 * 60),
        questions: ["Any food we should know about?", "Bringing a plus-one?"],
        adults_only: true,
      });
      memberKeys.slice(1).forEach((k, i) => {
        const answer = (["going", "going", "maybe", "going", "cant", "going", "going"] as const)[i % 7]!;
        w.party_rsvps.push({
          id: fixtureId(`rsvp:${spec.key}:${k}`),
          plan_id: id,
          user_id: personId(k),
          answer,
          accepted: k !== "juma",
          answers: { "Any food we should know about?": personSeed(k).diet.join(", ") || "Nothing", "Bringing a plus-one?": i % 3 === 0 ? "Yes" : "No" },
          plus_ones: i % 3 === 0 ? 1 : 0,
        });
      });
    }

    // Booking.
    if (spec.booking && winner) {
      const behaviour = spec.booking.behaviour;
      const taken = new Set(pitches.map((p) => p.target_id));
      const free = (s: FakeVenueScript) => s.behaviour === behaviour && !usedScripts.has(s.place_id) && !taken.has(s.place_id);
      const fits = (s: FakeVenueScript) => spec.categories.includes(places.find((p) => p.id === s.place_id)?.category ?? "");
      const script = scripts.find((s) => free(s) && fits(s)) ?? scripts.find(free);
      if (!script) throw new Error(`no fake venue with behaviour ${behaviour}`);
      usedScripts.add(script.place_id);
      // The winning Pitch points at the scripted venue, so the booking and the result agree.
      const venue = places.find((p) => p.id === script.place_id)!;
      winner.target_id = venue.id;
      winner.target_type = "place";
      const partySize = inKeys.length;
      const requestedSlot = start;
      const attempts: { place: PlaceRow; outcome: BookingState; replyIds: string[] }[] = [];
      if (spec.booking.outcome === "declined_then_confirmed") {
        const second = scripts.find((s) => s.behaviour === "quick_confirm" && !usedScripts.has(s.place_id) && !taken.has(s.place_id))!;
        usedScripts.add(second.place_id);
        attempts.push({ place: venue, outcome: "declined", replyIds: ["decline-full"] });
        attempts.push({ place: places.find((p) => p.id === second.place_id)!, outcome: "completed", replyIds: ["confirm-plain"] });
        const replan = w.pitches.find((p) => p.plan_id === id && p.id !== winner!.id && p.status === "active");
        if (replan) replan.target_id = second.place_id;
      } else {
        const outcome: BookingState = spec.booking.outcome === "waiting" ? "waiting" : spec.booking.outcome;
        attempts.push({ place: venue, outcome, replyIds: script.steps.map((s) => s.reply_id).slice(0, outcome === "waiting" ? 0 : 1) });
      }

      attempts.forEach((a, ai) => {
        const bookingId = fixtureId(`booking:${spec.key}:${ai + 1}`);
        const sentAt = spec.booking!.outcome === "waiting" ? addMinutes(clock.anchor.toISOString(), -20) : addMinutes(deadline, 5 + ai * 30);
        const approvalId = fixtureId(`approval:${spec.key}:${ai + 1}`);
        const details = { venue: a.place.name, date, time: spec.window[0], window: spec.window, party_size: partySize, name: personSeed(spec.organiser).first_name, notes: "" };
        w.user_approvals.push({ id: approvalId, user_id: personId(spec.organiser), action: "booking_send", target_id: bookingId, details_shown: details, details_hash: hash(details), expires_at: addMinutes(sentAt, 10), used_at: addMinutes(sentAt, -1) });

        const confirmed = ["confirmed", "completed"].includes(a.outcome);
        const countered = a.outcome === "counter_offered";
        w.bookings.push({
          id: bookingId,
          plan_id: id,
          place_id: a.place.id,
          requested_by: personId(spec.organiser),
          attempt: (ai + 1) as 1 | 2,
          route: "whatsapp",
          state: a.outcome,
          requested_slot: requestedSlot,
          acceptable_window: { start: addMinutes(start, -30), end: addMinutes(start, 90) },
          party_size: partySize,
          table_name: personSeed(spec.organiser).first_name,
          notes: spec.key === "booked-karen-brunch" ? "Two high chairs please" : spec.key === "voting-friday-tonight" ? "One guest has a peanut allergy" : "",
          code: `TNL-${code(rng, 4)}`,
          confirmed_slot: confirmed ? requestedSlot : null,
          confirmed_by: confirmed ? "venue" : null,
          deposit_asked_minor: behaviour === "deposit_first" && ai === 0 ? 100_000 * partySize : null,
          hard_stop_at: addMinutes(requestedSlot, -60),
          message_count: 1 + a.replyIds.length,
          state_version: 3 + a.replyIds.length,
        });

        const ev = (from: BookingState | null, to: BookingState, cause: BookingEventRow["cause"], at: string, detail = "") =>
          w.booking_events.push({ id: fixtureId(`bev:${spec.key}:${ai}:${w.booking_events.length}`), booking_id: bookingId, from_state: from, to_state: to, cause, detail, at });
        ev(null, "draft", "agent", addMinutes(sentAt, -3));
        ev("draft", "approved", "user", addMinutes(sentAt, -1), approvalId);
        ev("approved", "sending", "agent", sentAt);
        ev("sending", "sent", "agent", addMinutes(sentAt, 0.1));
        ev("sent", "read", "venue", addMinutes(sentAt, 2));
        ev("read", "waiting", "agent", addMinutes(sentAt, 2));

        w.booking_messages.push({ id: fixtureId(`bmsg:${spec.key}:${ai}:out`), booking_id: bookingId, direction: "outbound", template: "booking_request_v1", wa_message_id: `wamid.FIXTURE.${waSeq++}`, status: "read", parsed_answer: null, parse_confidence: null, text: null, at: sentAt });
        let last: BookingState = "waiting";
        a.replyIds.forEach((rid, ri) => {
          const r = reply(rid);
          const at = addMinutes(sentAt, script.steps[ri]?.after_min ?? 5);
          w.booking_messages.push({ id: fixtureId(`bmsg:${spec.key}:${ai}:in${ri}`), booking_id: bookingId, direction: "inbound", template: "freeform", wa_message_id: `wamid.FIXTURE.${waSeq++}`, status: "read", parsed_answer: r.expected.class, parse_confidence: r.expected.human_review ? 0.55 : 0.93, text: r.text, at });
          const to: BookingState = r.expected.class === "confirm" ? "confirmed" : r.expected.class === "decline" ? "declined" : r.expected.class === "counter" ? "counter_offered" : r.expected.class === "deposit" ? "deposit_info" : "human_review";
          ev(last, to, "venue", at, rid);
          last = to;
        });
        if (behaviour === "deposit_first" && ai === 0) {
          // Deposit paid in the sandbox, then the venue confirms.
          const payAt = addMinutes(sentAt, 15);
          w.user_approvals.push({ id: fixtureId(`approval:${spec.key}:deposit`), user_id: personId(spec.organiser), action: "payment_start", target_id: bookingId, details_shown: { amount_minor: 100_000 * partySize, payee: a.place.name }, details_hash: hash({ b: bookingId, amount: 100_000 * partySize }), expires_at: addMinutes(payAt, 10), used_at: payAt });
          w.payment_intents.push(intent(`deposit:${spec.key}`, "deposit", spec.organiser, "venue_till", fakeTill(w.payment_intents.length + 1), 100_000 * partySize, "succeeded", fixtureId(`approval:${spec.key}:deposit`), bookingId, rng));
          ev(last, "confirmed", "venue", addMinutes(payAt, 4), "deposit received");
          last = "confirmed";
        }
        if (countered) {
          w.user_approvals.push({ id: fixtureId(`approval:${spec.key}:counter`), user_id: personId(spec.organiser), action: "counter_accept", target_id: bookingId, details_shown: { new_time: "20:45" }, details_hash: hash({ b: bookingId, t: "20:45" }), expires_at: addMinutes(clock.anchor.toISOString(), 25), used_at: null });
        }
        if (a.outcome === "completed") ev("confirmed", "completed", "timer", addMinutes(requestedSlot, 6 * 60));
      });
    }

    // A decided winner never breaks a diet or age rule (the engine filters those out first).
    // The fixture place is given the diets the group needs; unknown allergen data stays flagged,
    // which the engine allows with a penalty (open product question in TRACKER.md).
    if (winner && winner.target_type === "place") {
      const place = places.find((p) => p.id === winner!.target_id)!;
      for (const k of inKeys) {
        const s = personSeed(k);
        for (const r of [...s.diet, ...s.faith]) {
          if (r === "no_alcohol") continue;
          const need = r === "hindu_vegetarian" || r === "jain" ? "vegetarian" : r;
          if (!place.diet_support.includes(need)) place.diet_support.push(need);
        }
      }
      if (inKeys.some((k) => breaksLimits(place, k, date).includes("age"))) place.age_limit = null;
      const flags: Record<string, boolean> = {};
      for (const k of inKeys) for (const f of breaksLimits(place, k, date)) flags[f] = true;
      winner.hard_limit_flags = flags;
    }

    // Square up after a Plan that happened.
    if (spec.status === "happened") {
      const payers = inKeys;
      const total = rng.int(12, 30) * 1_000 * 100;
      const tip = 1_000 * 100;
      const sq: SquareUpRow = { id: fixtureId(`squareup:${spec.key}`), plan_id: id, created_by: personId(spec.organiser), total_minor: total, tip_minor: tip, mode: "even", pay_to: "organiser", status: spec.key === "happened-board-replan" ? "settled" : "open" };
      w.square_ups.push(sq);
      const each = Math.floor((total + tip) / payers.length / 100) * 100;
      payers.forEach((k, i) => {
        const amount = i === 0 ? total + tip - each * (payers.length - 1) : each;
        const state: SquareUpShareRow["state"] = i === 0 ? "confirmed" : sq.status === "settled" ? "confirmed" : (["confirmed", "marked_paid", "owed", "owed", "waived"] as const)[i % 5]!;
        w.square_up_shares.push({ id: fixtureId(`share:${spec.key}:${k}`), square_up_id: sq.id, user_id: personId(k), amount_minor: amount, state, reminders_sent: state === "owed" ? Math.min(2, i) : 0 });
        if (i > 0 && i <= 3) {
          const st = (["succeeded", "cancelled", "timed_out"] as const)[(i - 1) % 3]!;
          w.payment_intents.push(intent(`share:${spec.key}:${k}`, "bill_share", k, "organiser", personId(spec.organiser), amount, st, null, sq.id, rng));
        }
      });
    }
  }
  return w;
}

function intent(
  key: string,
  purpose: PaymentIntentRow["purpose"],
  payer: string,
  payeeType: PaymentIntentRow["payee_type"],
  payeeRef: string,
  amount: number,
  state: PaymentIntentRow["state"],
  approvalId: string | null,
  target: string,
  rng: Rng,
): PaymentIntentRow {
  const resultCode = state === "succeeded" ? 0 : state === "cancelled" ? 1032 : state === "timed_out" ? 1037 : null;
  return {
    id: fixtureId(`intent:${key}`),
    purpose,
    payer_id: personId(payer),
    payee_type: payeeType,
    payee_ref: payeeRef,
    amount_minor: amount,
    currency: "KES",
    provider: "fake",
    approval_id: approvalId,
    idempotency_key: fixtureId(`idem:${key}`),
    state,
    merchant_request_id: `FX-MR-${rng.int(10_000, 99_999)}`,
    checkout_request_id: `ws_CO_FIXTURE_${rng.int(100_000, 999_999)}`,
    result_code: resultCode,
    receipt_hash: state === "succeeded" ? createHash("sha256").update(`receipt:${key}`).digest("hex") : null,
    refund_rule_shown: purpose === "deposit" ? { full_refund_until_hours_before: 24, half_refund_until_hours_before: 4 } : {},
    target_id: target,
  };
}

function roundedPoint(areaSlug: string): { lat: number; lng: number } {
  // Area centre snapped to a 0.005-degree grid (about 550 m): never an exact address.
  const snap = (x: number) => Math.round(x / 0.005) * 0.005;
  const centres: Record<string, [number, number]> = {
    westlands: [-1.2649, 36.8028], kilimani: [-1.2905, 36.784], karen: [-1.3197, 36.7073], cbd: [-1.2864, 36.8172],
    lavington: [-1.2795, 36.772], kileleshwa: [-1.278, 36.787], gigiri: [-1.2335, 36.8045], parklands: [-1.261, 36.818], "south-b-c": [-1.315, 36.83],
  };
  const [lat, lng] = centres[areaSlug] ?? [-1.2864, 36.8172];
  return { lat: Number(snap(lat).toFixed(3)), lng: Number(snap(lng).toFixed(3)) };
}

function round2(x: number): number {
  return Math.round(x * 100) / 100;
}

/** Plan stages the fixtures cover; tests assert each appears at least once. */
export const PLAN_SPECS = SPECS;
