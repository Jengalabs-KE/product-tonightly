import { fixtureId } from "./ids.js";
import { PEOPLE, ageOn, personId } from "./people.js";
import type { PlansWorld } from "./plans.js";
import type { Rng } from "./rng.js";
import { addMinutes, eat, fromAnchor, type Clock } from "./time.js";
import type { PlaceRow, SaveRow, TakeRow, VenueClaimRow, VenueStaffRow, VisitRow } from "./types.js";
import type { VenueWorld } from "./venues.js";
import { addDepositRule } from "./venues.js";

export interface SocialWorld {
  takes: TakeRow[];
  visits: VisitRow[];
  saves: SaveRow[];
  venue_claims: VenueClaimRow[];
  venue_staff: VenueStaffRow[];
}

const TAKE_TEXT: readonly [string, number, string[]][] = [
  ["Loved the pilau and the staff were quick. We'll be back.", 4.5, ["good-for-groups", "casual"]],
  ["Good vibe after work, but the music got loud by nine.", 3.5, ["after-work", "loud"]],
  ["They knew exactly which dishes had nuts. Felt safe.", 5, ["vegetarian-options"]],
  ["Okay food, slow service. Parking was easy.", 3, ["parking"]],
  ["Best rooftop view in the area. Cocktails a bit pricey.", 4, ["rooftop", "date-night"]],
  ["Chakula kitamu sana, bei poa.", 4.5, ["casual"]],
  ["Booked by WhatsApp and the table was ready when we got there.", 5, ["good-for-groups"]],
  ["Too crowded on a Friday. Try a weekday.", 3, ["lively"]],
  ["Great brunch, the kids loved the play corner.", 4.5, ["kids-welcome", "weekend-brunch"]],
  ["Not worth the price.", 2, []],
  ["Lovely garden, slow kitchen.", 3.5, ["garden"]],
  ["The vegan menu is short but every dish is good.", 4, ["vegan-options"]],
];

/** Venues claimed by the three venue-side people. */
export const CLAIMS: readonly { person: string; role: VenueStaffRow["role"]; status: VenueClaimRow["status"]; category: string; area: string }[] = [
  { person: "moses", role: "owner", status: "verified", category: "food", area: "kilimani" },
  { person: "aisha", role: "manager", status: "verified", category: "drinks", area: "westlands" },
  { person: "peter", role: "host", status: "pending", category: "nightlife", area: "cbd" },
];

export function buildSocial(venues: VenueWorld, plans: PlansWorld, rng: Rng, clock: Clock): SocialWorld {
  const w: SocialWorld = { takes: [], visits: [], saves: [], venue_claims: [], venue_staff: [] };
  const today = fromAnchor(clock, 0).slice(0, 10);
  const live = venues.places.filter((p) => p.listing_status === "live" && p.status === "open").sort((a, b) => a.id.localeCompare(b.id));
  const optedIn = new Set(venues.venue_messaging_optins.map((o) => o.place_id));

  // Claims. Pick a live venue in the right area and category that is not a scripted fake venue.
  for (const c of CLAIMS) {
    const place = live.find((p) => p.category === c.category && p.area === c.area && !optedIn.has(p.id)) ?? live.find((p) => p.category === c.category)!;
    const uid = personId(c.person);
    w.venue_claims.push({
      id: fixtureId(`claim:${place.slug}`),
      place_id: place.id,
      user_id: uid,
      method: c.status === "verified" ? "code" : "documents",
      status: c.status,
      verified_at: c.status === "verified" ? fromAnchor(clock, -rng.int(10, 60)) : null,
      terms_version: "venue-terms-2027-01",
    });
    if (c.status === "verified") {
      place.claimed_by = uid;
      w.venue_staff.push({ id: fixtureId(`vstaff:${place.slug}:${c.person}`), place_id: place.id, user_id: uid, role: c.role });
      if (place.whatsapp_number) {
        venues.venue_messaging_optins.push({ id: fixtureId(`optin:${place.slug}`), place_id: place.id, channel: "whatsapp", whatsapp_number: place.whatsapp_number, opted_in_at: fromAnchor(clock, -5), how_given: "claim_flow", evidence_ref: `claim:${place.slug}`, opted_out_at: null, paused: false });
      }
      addDepositRule(venues, place, 500);
    }
  }

  // Deposit rules for the scripted "deposit first" venues come from the plans module's bookings.
  for (const b of plans.bookings) {
    if (b.deposit_asked_minor) {
      const place = venues.places.find((p) => p.id === b.place_id)!;
      if (!venues.deposit_rules.some((d) => d.place_id === place.id)) addDepositRule(venues, place, 1_000);
    }
  }

  // Takes from Plans that happened: verified by booking (v2).
  const used = new Set<string>();
  for (const plan of plans.plans.filter((p) => p.status === "happened")) {
    const booking = plans.bookings.find((b) => b.plan_id === plan.id && b.state === "completed");
    if (!booking) continue;
    const members = plans.plan_members.filter((m) => m.plan_id === plan.id && m.state === "in");
    for (const m of members) {
      w.visits.push({ id: fixtureId(`visit:${plan.id}:${m.user_id}`), user_id: m.user_id, target_type: "place", target_id: booking.place_id, plan_id: plan.id, date: plan.date, evidence: "booking", shared: true });
      if (rng.chance(0.7)) {
        const [text, overall, tags] = rng.pick(TAKE_TEXT);
        used.add(`${m.user_id}:${booking.place_id}`);
        w.takes.push(take(m.user_id, booking.place_id, plan.id, text, overall, tags, "v2", `booking:${booking.id}`, addMinutes(eat(plan.date, "10:00"), 24 * 60), rng));
      }
    }
  }

  // About 120 more Takes spread over live venues.
  const authors = PEOPLE.filter((p) => p.kind === "member" && !p.staff);
  let guard = 0;
  while (w.takes.length < 130 && guard++ < 2_000) {
    const a = rng.pick(authors);
    const place = rng.pick(live);
    if (place.age_limit !== null && ageOn(a.born, today) < place.age_limit) continue;
    const key = `${personId(a.key)}:${place.id}`;
    if (used.has(key)) continue;
    used.add(key);
    const [text, overall, tags] = rng.pick(TAKE_TEXT);
    const level = rng.weighted<TakeRow["verification_level"]>([["v0", 4], ["v1", 3], ["v2", 2], ["v3", 1]]);
    const t = take(personId(a.key), place.id, null, text, overall, tags, level, level === "v1" ? "location_check:pass" : level === "v0" ? null : "booking:fixture", fromAnchor(clock, -rng.int(1, 120)), rng);
    // The suspended account's Takes are held for moderation.
    if (a.status === "suspended") t.status = "hidden_pending";
    w.takes.push(t);
    if (level !== "v0") w.visits.push({ id: fixtureId(`visit:${key}`), user_id: personId(a.key), target_type: "place", target_id: place.id, plan_id: null, date: t.posted_at.slice(0, 10), evidence: level === "v1" ? "location_check" : "self", shared: rng.chance(0.7) });
  }
  // One safety report.
  const safetyPlace = live.find((p) => p.category === "nightlife" && !used.has(`${personId("nyokabi")}:${p.id}`))!;
  w.takes.push({ ...take(personId("nyokabi"), safetyPlace.id, null, "Bouncers were rough with a friend at the door. Felt unsafe leaving at 2am.", 1.5, [], "v1", "location_check:pass", fromAnchor(clock, -3), rng), is_safety_report: true });

  // Update stats from Takes.
  for (const s of venues.place_stats) {
    const ts = w.takes.filter((t) => t.target_id === s.place_id && t.status === "live");
    for (const t of ts) s.take_counts[t.verification_level] = (s.take_counts[t.verification_level] ?? 0) + 1;
    if (ts.length) s.tonightly_rating = Math.round((ts.reduce((x, t) => x + t.overall, 0) / ts.length) * 10) / 10;
  }

  // Saves.
  const savedKeys = new Set<string>();
  for (const a of authors) {
    for (const p of rng.sample(live, rng.int(1, 5))) {
      const k = `${a.key}:${p.id}`;
      if (savedKeys.has(k)) continue;
      savedKeys.add(k);
      w.saves.push({ id: fixtureId(`save:${k}`), user_id: personId(a.key), target_type: "place", target_id: p.id, collection: rng.pick([null, "Date night", "With the crew", "Try soon"]) });
    }
  }
  return w;
}

function take(
  author: string,
  placeId: string,
  planId: string | null,
  text: string,
  overall: number,
  tags: string[],
  level: TakeRow["verification_level"],
  evidence: string | null,
  at: string,
  rng: Rng,
): TakeRow {
  const crit = () => Math.max(1, Math.min(5, Math.round((overall + (rng.next() - 0.5)) * 2) / 2));
  return {
    id: fixtureId(`take:${author}:${placeId}`),
    author_id: author,
    target_type: "place",
    target_id: placeId,
    plan_id: planId,
    overall,
    criteria: { food: crit(), service: crit(), vibe: crit(), value: crit() },
    text,
    language: /[Cc]hakula|bei/.test(text) ? "sw" : "en",
    tags,
    verification_level: level,
    verification_evidence: evidence,
    weight: { v0: 0.5, v1: 0.8, v2: 1, v3: 1.2 }[level],
    status: "live",
    is_safety_report: false,
    posted_at: at,
  };
}

export type { PlaceRow };
