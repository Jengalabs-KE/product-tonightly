import { clockLabel, dayLabel } from "./time";

/**
 * The words of every message, in the brand voice (brand/BRAND.md): sentence case, digits for
 * numbers and times, short, at most one exclamation mark, emoji only as the single optional one.
 * Planning is upbeat; bookings and money are calm and exact; on the night, brief.
 *
 * Push text shows on a locked screen, so a message never carries anything private: no budgets,
 * diets, allergies or faith rules, no one's vote, no phone numbers, no addresses. It names the
 * Plan's occasion, the time, the winning place and first names the person already sees in the app.
 */

export interface Content {
  title: string;
  body: string;
  /** Deep link the app opens (B12 owns the router; these are the paths it is asked to accept). */
  url: string;
}

export interface RenderPlan {
  id: string;
  kind: "plan" | "party";
  title: string | null;
  occasion: string | null;
  start: Date | null;
  deadline: Date | null;
  placeName: string | null;
  organiserFirstName: string | null;
  inCount: number;
  votedCount: number;
  partySize: number | null;
  /** What the plan lets a friend do about its places. */
  ask: PlanAsk;
  /** Whether this recipient may add a place. */
  canAddPlaces: boolean;
}

/**
 * `vote`: add a place and vote. `pick`: pick one of the organiser's places (Simply decide).
 * `pick_or_add`: the same, and add one. `see_plan`: nothing to choose here (one place, "I decide", or no place to pick yet).
 */
export type PlanAsk = "vote" | "pick" | "pick_or_add" | "see_plan";

const ASK: Record<PlanAsk, string> = {
  vote: "Pitch and vote",
  pick: "Pick the place that works for you",
  pick_or_add: "Pitch a spot or pick one",
  see_plan: "See the plan",
};

export interface RenderCtx {
  type: string;
  payload: Record<string, unknown>;
  now: Date;
  tz: string;
  recipientIsOrganiser: boolean;
  plan: RenderPlan | null;
  /** A place or event named by the payload (alerts). */
  place: { id: string; name: string; areaName: string | null } | null;
  event: { id: string; title: string; start: Date; placeName: string | null } | null;
  crew: { id: string; name: string } | null;
  /** A first name named by the payload (who asked to join). */
  personFirstName: string | null;
}

export const LIMITS = { title: 50, body: 178, value: 40 } as const;

const OCCASIONS: Record<string, string> = {
  dinner: "dinner",
  lunch: "lunch",
  brunch: "brunch",
  breakfast: "breakfast",
  drinks: "drinks",
  night_out: "a night out",
  party: "a party",
  birthday: "a birthday",
  date: "a plan", // never "a date" on someone's lock screen
  event: "an event",
  work: "a work outing",
  family: "a family outing",
  other: "a plan",
};

/**
 * A name or title that came from a person or a listing. Control characters and line breaks go,
 * links and phone-like numbers are cut out (a plan title must not smuggle "call +254..." onto
 * someone's lock screen), and it is kept short.
 */
export function clean(v: unknown, max: number = LIMITS.value): string {
  if (typeof v !== "string") return "";
  let s = v.normalize("NFC").replace(/[\p{Cc}\p{Cf}\u2028\u2029]/gu, " ");
  s = s.replace(/\b(?:https?:\/\/|www\.)\S+/gi, "").replace(/\b[\w.-]+\.(?:com|net|org|co|ke|io|app|link|ly|me)\b\S*/gi, "");
  s = s.replace(/\+?\d[\d\s().-]{6,}\d/g, "");
  s = s.replace(/[<>]/g, "").replace(/\s+/g, " ").trim();
  if (s.length > max) s = s.slice(0, max - 1).trimEnd() + "…";
  return s;
}

function occasion(p: RenderPlan | null): string {
  if (!p) return "your plan";
  if (p.kind === "party") return clean(p.title) || "the party";
  return OCCASIONS[p.occasion ?? ""] ?? "your plan";
}

function when(p: RenderPlan | null, now: Date, tz: string): string {
  if (!p?.start) return "";
  return `${dayLabel(p.start, now, tz)}, ${clockLabel(p.start, tz)}`;
}

function validZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

function fit(title: string, body: string, url: string): Content {
  const t = title.length > LIMITS.title ? title.slice(0, LIMITS.title - 1).trimEnd() + "…" : title;
  const b = body.length > LIMITS.body ? body.slice(0, LIMITS.body - 1).trimEnd() + "…" : body;
  return { title: t, body: b, url };
}

const planUrl = (p: RenderPlan | null, path = "") => (p ? `tonightly://plan/${p.id}${path}` : "tonightly://tonight");
/** A party has its own page: its guests are not in the plan, and the plan's page is not theirs to open. */
const partyUrl = (p: RenderPlan | null) => (p ? `tonightly://party/${p.id}` : "tonightly://tonight");
const cap = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1) : s);

type Renderer = (c: RenderCtx) => Content;

const RENDER: Record<string, Renderer> = {
  plan_invite: (c) => {
    const who = clean(c.plan?.organiserFirstName) || "A friend";
    const day = c.plan?.start ? ` ${dayLabel(c.plan.start, c.now, c.tz)}` : "";
    return fit("You're invited", `${who} started a plan for ${occasion(c.plan)}${day}. You in?`, planUrl(c.plan));
  },
  plan_join_request: (c) => {
    const who = clean(c.personFirstName) || "Someone";
    return fit("Someone wants in", `${who} asked to join your ${occasion(c.plan)} plan. Let them in?`, planUrl(c.plan, "/members"));
  },
  plan_added_name_joined: (c) => fit("Check who's coming", `Someone using a name you added to ${occasion(c.plan)} has answered as themself. The name still counts too.`, planUrl(c.plan, "/members")),
  plan_seat_offer: (c) => {
    const until = typeof c.payload.until === "string" ? ` Take it by ${clockLabel(new Date(c.payload.until), c.tz)}.` : "";
    return fit("A seat came free", `You're first in line for the ${occasion(c.plan)} plan.${until}`, planUrl(c.plan));
  },
  plan_join_approved: (c) => {
    const ask = c.plan?.ask ?? "vote";
    const next = ask === "vote" ? "Pitch a spot or vote" : ASK[ask];
    return fit("You're in", `You're in the ${occasion(c.plan)} plan. ${next}.`, planUrl(c.plan));
  },
  plan_nudge: (c) => {
    const missing = Array.isArray(c.payload.missing) ? (c.payload.missing as unknown[]) : [];
    const close = c.plan?.deadline ? ` Polls close at ${clockLabel(c.plan.deadline, c.tz)}.` : "";
    if (missing.includes("vote") && c.plan) {
      return fit("Your vote's missing", `${c.plan.votedCount} of ${c.plan.inCount} voted.${close}`, planUrl(c.plan, "/vote"));
    }
    if (missing.includes("answer_time")) {
      return fit("When works for you?", `Can you make ${occasion(c.plan)}? Tap to answer.${close}`, planUrl(c.plan));
    }
    // The API sends this to nobody who cannot add a place; a row queued before that rule still reads true.
    if (c.plan && !c.plan.canAddPlaces) {
      return fit("No places yet", `No places for ${occasion(c.plan)} yet. The organiser adds them.`, planUrl(c.plan));
    }
    return fit("Got a spot in mind?", `Pitch a place for ${occasion(c.plan)}.${close}`, planUrl(c.plan, "/pitch"));
  },
  plan_extended: (c) => {
    const close = c.plan?.deadline ? ` Polls now close at ${clockLabel(c.plan.deadline, c.tz)}.` : "";
    return fit("More time to vote", `Not enough votes yet, so voting runs a little longer.${close}`, planUrl(c.plan, "/vote"));
  },
  plan_locked: (c) => {
    if (c.payload.needsOrganiserConfirm === true && c.recipientIsOrganiser) {
      return fit("Check the result", "Not everyone voted. Have a look and confirm the pick.", planUrl(c.plan, "/result"));
    }
    const place = clean(c.plan?.placeName);
    const at = when(c.plan, c.now, c.tz);
    const body = place && at ? `It's on: ${cap(at)} at ${place}.` : place ? `It's on: ${place}.` : "It's on. See what won.";
    const size = c.plan?.partySize ? ` Table for ${c.plan.partySize}.` : "";
    return fit("It's on", body + size, planUrl(c.plan));
  },
  plan_reopened: (c) => {
    const who = clean(c.plan?.organiserFirstName) || "The organiser";
    const close = c.plan?.deadline ? ` before ${clockLabel(c.plan.deadline, c.tz)}` : "";
    const ask = c.plan?.ask ?? "vote";
    const title = ask === "vote" ? "Back to the vote" : "Open again";
    // Nothing to choose on a one-place or "I decide" plan, so no time to choose by either.
    const by = ask === "see_plan" ? "" : close;
    return fit(title, `${who} opened the plan again. ${ASK[ask]}${by}.`, planUrl(c.plan, ask === "see_plan" ? "" : "/vote"));
  },
  plan_cancelled: (c) => {
    const day = c.plan?.start ? ` ${dayLabel(c.plan.start, c.now, c.tz)}` : "";
    return fit("Plan called off", `${cap(occasion(c.plan))}${day} is called off.`, planUrl(c.plan));
  },
  plan_restored: (c) => {
    const who = clean(c.plan?.organiserFirstName) || "The organiser";
    const day = c.plan?.start ? ` ${dayLabel(c.plan.start, c.now, c.tz)}` : "";
    const booking = c.payload.bookingStaysCancelled === true ? " The venue booking stays cancelled." : "";
    return fit("Back on", `${who} brought the plan back. ${cap(occasion(c.plan))}${day} is on again.${booking}`, planUrl(c.plan));
  },
  // No name, of the old organiser or the new one: this text is kept in Activity, and either can delete their account.
  plan_new_organiser: (c) => c.recipientIsOrganiser
    ? fit("You run this plan now", `You're the new organiser for ${occasion(c.plan)}. See what's left to do.`, planUrl(c.plan))
    : fit("New organiser", `There's a new organiser for ${occasion(c.plan)}. See the plan.`, planUrl(c.plan)),
  // The group loop (plan/12 1.7). The organiser's prompts name the plan, never who voted for what.
  plan_lock_prompt: (c) => {
    // Time's up and no place can win: there is no pick to confirm (pitchId is sent as null).
    if (c.payload.prompt === "cutoff" && c.payload.pitchId === null)
      return fit("No place can win yet", `Time's up for ${occasion(c.plan)}. Open the plan to see why and what to do.`, planUrl(c.plan));
    return fit(
      "Lock the pick?",
      c.payload.prompt === "cutoff"
        ? `Time's up for ${occasion(c.plan)}. Confirm the pick and tell everyone.`
        : `The group agrees on ${occasion(c.plan)}. Lock the pick and tell everyone?`,
      planUrl(c.plan, "/result"),
    );
  },
  plan_place_changed: (c) => {
    const place = clean(c.plan?.placeName);
    const at = when(c.plan, c.now, c.tz);
    const body = place && at ? `Now at ${place}, ${at}.` : place ? `Now at ${place}.` : "The place changed. See the plan.";
    return fit("The plan changed", body, planUrl(c.plan));
  },
  plan_rsvp_prompt: (c) => {
    const n = c.plan?.inCount ?? 0;
    const place = clean(c.plan?.placeName) || "the venue";
    return fit("Final number?", `${n} ${n === 1 ? "is" : "are"} in. Give ${place} the final number?`, planUrl(c.plan, "/booking"));
  },
  // The first friend to reply, told to the organiser. Never says who voted for what.
  plan_first_reply: (c) =>
    fit("First reply", `Someone answered your ${occasion(c.plan)} plan. See who's in so far.`, planUrl(c.plan, "/members")),
  plan_new_places: (c) =>
    fit("New places to look at", `There are new places for ${occasion(c.plan)}. Take a look.`, planUrl(c.plan, "/pitch")),
  plan_keep_or_cancel: (c) =>
    fit("Keep or cancel?", `Not many are in for ${occasion(c.plan)}. Keep the plan or call it off?`, planUrl(c.plan)),
  // Private: it says nothing about whose limit it is.
  plan_limit_check: (c) =>
    fit("A quick question", `One question about ${occasion(c.plan)}, just for you. Tap to answer.`, planUrl(c.plan)),
  plan_repick_ask: (c) =>
    fit("Another place?", `Someone asked for another place for ${occasion(c.plan)}. Have a look.`, planUrl(c.plan, "/vote")),
  plan_walkin_offer: (c) =>
    fit("Walk-in places", `No table yet for ${occasion(c.plan)}. These places take walk-ins.`, planUrl(c.plan, "/walk-in")),
  plan_helper_request: (c) => {
    const who = clean(c.plan?.organiserFirstName) || "The organiser";
    return fit("Can you help book?", `${who} could use a hand booking ${occasion(c.plan)}. Can you take it?`, planUrl(c.plan, "/help-book"));
  },
  plan_repick_answer: (c) => fit("About your ask", "The organiser answered your ask for another place.", planUrl(c.plan)),
  plan_quick_repick: (c) => fit("Quick re-pick", `Vote on a few places for ${occasion(c.plan)}. It closes soon.`, planUrl(c.plan, "/vote")),
  plan_table_lost: (c) => {
    const place = clean(c.plan?.placeName);
    return fit("Table lost", `${place ? `The table at ${place}` : "The table"} fell through. Walk-in places are on the plan.`, planUrl(c.plan, "/walk-in"));
  },
  crew_weekly_prompt: (c) => {
    const crew = clean(c.crew?.name, 30);
    return fit("Same again?", `${crew ? `Out with ${crew} again` : "Out again"} this week? Repeat the last plan in one tap.`, c.crew ? `tonightly://crew/${c.crew.id}/new-plan` : "tonightly://tonight");
  },
  plan_checkin: (c) => {
    const place = clean(c.plan?.placeName);
    return fit("Made it?", `Tap "We're here" when you arrive${place ? ` at ${place}` : ""}.`, planUrl(c.plan, "/here"));
  },
  // The note's words stay in the app: the push only says there is one.
  // T37: each kind of change says what changed, never the new details (they are read in the app).
  plan_changed: (c) => {
    switch (c.payload.change) {
      case "note": return fit("A new note", `The organiser pinned a note to the ${occasion(c.plan)} plan.`, planUrl(c.plan));
      case "time": return fit("New time", `The time for ${occasion(c.plan)} changed. See the plan.`, planUrl(c.plan));
      case "place": return fit("New place", `The place for ${occasion(c.plan)} changed. See the plan.`, planUrl(c.plan));
      case "booking": return fit("Booking changed", `The booking for ${occasion(c.plan)} changed. See the plan.`, planUrl(c.plan, "/booking"));
      default: return fit("The plan changed", `Something changed for ${occasion(c.plan)}. See the plan.`, planUrl(c.plan));
    }
  },
  plan_note_updated: (c) => fit("Note changed", `The organiser changed the note on the ${occasion(c.plan)} plan.`, planUrl(c.plan)),
  plan_resize_offer: (c) => fit("Resize the booking?", `Someone can't make ${occasion(c.plan)} now. Check the table size.`, planUrl(c.plan, "/booking")),
  plan_running_late: (c) => fit("Running late", `Someone is running late for ${occasion(c.plan)}.`, planUrl(c.plan, "/members")),
  plan_option_turned_down: (c) => fit("Next best is up", `The top pick for ${occasion(c.plan)} was turned down. Have a look.`, planUrl(c.plan, "/vote")),
  // K12. The place is the booked one (payload.placeId), which can differ from the Plan's pick.
  plan_self_check: (c) => fit("Did they say yes?", `Did ${clean(c.place?.name) || "the venue"} say yes?`, planUrl(c.plan, "/booking")),
  // pf25 booking hand-offs: the desk or a new organiser. A table is only "booked" on the venue's yes.
  plan_booking_handoff: (c) => {
    const venue = clean(c.place?.name) || "the venue";
    const url = planUrl(c.plan, "/booking");
    switch (c.payload.handoff) {
      case "desk": return fit("Our desk has your booking", `A person is now handling your request to ${venue}. Nothing is booked until they say yes.`, url);
      case "desk_question": return fit("A question about your booking", `Our desk has a question about ${venue}. See the booking.`, url);
      case "desk_confirmed": return fit("You're booked", `Our desk got a yes from ${venue}. See the booking.`, url);
      case "desk_declined": return fit("Not confirmed", `${venue} can't take you. Try another time or place.`, url);
      case "desk_expired": return fit("Not confirmed in time", `${venue} didn't confirm the table. Call them, or walk in.`, url);
      case "desk_expired_yes": return fit("Check your table", `${venue} replied yes, but our desk did not confirm it in time, so we let the table go. Still want it? Call them before you go.`, url);
      // The note that lets the table go has not gone: the venue may still expect them.
      case "desk_expired_yes_not_told": return fit("Check your table", `${venue} replied yes, but our desk did not confirm it in time. Nothing is booked, and they have not been told yet. Still want it? Call them before you go.`, url);
      // It wrote back, and nobody has read it: it may be a yes, so not "didn't confirm".
      case "desk_expired_unread": return fit("Check your table", `${venue} wrote back, but our desk could not check the answer in time. Nothing is booked. Call them, or walk in.`, url);
      case "desk_venue_stop": return fit("Not confirmed", `${venue} takes no messages from us, so nothing is booked. Call them, or pick another place.`, url);
      case "plan_moved_yes": return fit("Not booked", `${venue} said yes, but your plan changed after we asked. Nothing is booked. See the booking.`, url);
      case "plan_moved_reply": return fit("The venue replied", `${venue} replied, but your plan changed after we asked. Nothing is booked. See the booking.`, url);
      case "plan_moved_unsent": return fit("Request not sent", `Your plan changed before we asked ${venue}, so we didn't send the request.`, url);
      case "not_sent_yet": return fit("Request not sent yet", `Tilly is off for now, so your request to ${venue} has not gone out. See the booking.`, url);
      case "not_sent": return fit("Request not sent", `${venue} never got your request. Call them, or walk in.`, url);
      default: return fit("You run this plan now", `The booking for ${occasion(c.plan)} is yours now. See what's left to do.`, url);
    }
  },
  // Parties. Never the address, a door code, the host's own words or a guest's answer: the page has them.
  party_join_request: (c) => fit("Someone wants to come", `${clean(c.personFirstName) || "Someone"} wants to come to ${occasion(c.plan)}. Let them in?`, partyUrl(c.plan)),
  party_rsvp: (c) => fit("A guest answered", `${clean(c.personFirstName) || "Someone"} answered for ${occasion(c.plan)}. See the guest list.`, partyUrl(c.plan)),
  party_accepted: (c) => fit("You're in", `You're on the list for ${occasion(c.plan)}. Open it to see where and when.`, partyUrl(c.plan)),
  party_declined: (c) => fit("Not this time", `The host couldn't fit you in for ${occasion(c.plan)}.`, partyUrl(c.plan)),
  party_updated: (c) => fit("The party changed", `${partyChange(c.payload.what)} for ${occasion(c.plan)}. Open it to see.`, partyUrl(c.plan)),
  party_message: (c) => fit("From the host", `There's a message for the guests of ${occasion(c.plan)}. Open it to read.`, partyUrl(c.plan)),
  party_cancelled: (c) => {
    const day = c.plan?.start ? ` ${dayLabel(c.plan.start, c.now, c.tz)}` : "";
    return fit("Party called off", `${cap(occasion(c.plan))}${day} is called off.`, partyUrl(c.plan));
  },
  plan_reminder: (c) => reminder(c, "plan"),
  party_reminder: (c) => reminder(c, "party"),
  booking_confirmed: (c) => {
    const place = clean(c.plan?.placeName) || "the venue";
    return fit("You're booked", `${place}, ${when(c.plan, c.now, c.tz) || "see the plan for the time"}.`, planUrl(c.plan, "/booking"));
  },
  booking_declined: (c) =>
    fit("Not confirmed", `${clean(c.plan?.placeName) || "The venue"} didn't confirm the table. Try another time or let Tilly find a new spot.`, planUrl(c.plan, "/booking")),
  booking_counter_offer: (c) => {
    const t = typeof c.payload.offeredAt === "string" ? clockLabel(new Date(c.payload.offeredAt), c.tz) : "another time";
    return fit("Another time?", `${clean(c.plan?.placeName) || "The venue"} can do ${t}. Accept or find another.`, planUrl(c.plan, "/booking"));
  },
  squareup_request: (c) => fit("Square up", `Your share for ${clean(c.plan?.placeName) || occasion(c.plan)} is ready. Pay now or later.`, planUrl(c.plan, "/square-up")),
  squareup_reminder: (c) => fit("Square up", `A reminder to settle your share for ${clean(c.plan?.placeName) || occasion(c.plan)}.`, planUrl(c.plan, "/square-up")),
  home_safe: (c) => fit("Home safe?", "Tap to let your crew know you got home.", planUrl(c.plan, "/home-safe")),
  // To the rest of the Plan. The first name comes in the payload (apps/api's night route puts it
  // there). Nothing else: no place, no time of arrival.
  night_home_safe: (c) => fit("Home safe", `${clean(c.payload.firstName) || "Someone"} got home safe.`, planUrl(c.plan, "/directions")),
  // A friend asks (T42). Opens the home-safe screen, where "I'm home" is one tap. Says nothing about where anyone is.
  night_home_safe_ask: (c) =>
    fit("Home safe?", `${clean(c.payload.firstName) || "Someone"} asks if you got home. Tap to say you're home safe.`, planUrl(c.plan, "/home-safe")),
  review_nudge: (c) => {
    const place = clean(c.plan?.placeName);
    return fit("How was it?", place ? `How was ${place}? Rate it in one tap.` : "How was last night? Rate it in one tap.", planUrl(c.plan, "/take"));
  },
  thursday_plan: (c) => {
    const ideas = (Array.isArray(c.payload.ideas) ? (c.payload.ideas as { title?: unknown }[]) : [])
      .map((i) => clean(i.title, 28))
      .filter(Boolean)
      .slice(0, 3);
    const crew = clean(c.crew?.name, 30);
    const head = `${ideas.length} idea${ideas.length === 1 ? "" : "s"} for this weekend${crew ? ` with ${crew}` : ""}`;
    return fit("This weekend?", `${head}: ${ideas.join(", ")}. Start a plan?`, c.crew ? `tonightly://crew/${c.crew.id}/new-plan` : "tonightly://tonight");
  },
  favourite_place_event: (c) => {
    const e = c.event;
    if (!e) return fit("Something new", "There's something new at a place you like.", "tonightly://tonight");
    // From visit history: no place name on the lock screen (it can say where someone goes).
    if (c.payload.via === "visits") {
      // Nor the event's title, which often carries the venue's name.
      return fit("New at a place you like", `Something on ${dayLabel(e.start, c.now, c.tz)} at ${clockLabel(e.start, c.tz)}. Take a look?`, `tonightly://event/${e.id}`);
    }
    const at = clean(e.placeName);
    return fit(at ? `New at ${at}` : "New at a place you like", `${clean(e.title)}, ${dayLabel(e.start, c.now, c.tz)} at ${clockLabel(e.start, c.tz)}.`, `tonightly://event/${e.id}`);
  },
  new_near_you: (c) => {
    const p = c.place;
    if (!p) return fit("New near you", "Something new opened near you.", "tonightly://explore");
    const area = clean(p.areaName);
    return fit(area ? `New in ${area}` : "New near you", `New on Plansy: ${clean(p.name)}. Take a look?`, `tonightly://place/${p.id}`);
  },
  opening_soon: (c) => {
    const p = c.place;
    return fit("Opens tomorrow", `${clean(p?.name) || "A place you saved"} opens tomorrow. Want to go?`, p ? `tonightly://place/${p.id}` : "tonightly://explore");
  },
  deal_alert: (c) => fit("A deal at a place you saved", `${clean(c.place?.name) || "A place you saved"} has an offer this week.`, c.place ? `tonightly://place/${c.place.id}` : "tonightly://explore"),
  group_memory: (c) => fit("Back again?", `Back to ${clean(c.place?.name) || "that great night"}${c.crew ? ` with ${clean(c.crew.name, 30)}` : ""}?`, c.crew ? `tonightly://crew/${c.crew.id}/new-plan` : "tonightly://tonight"),
  win_back: (c) => fit("Tonight, sorted", `${clean(c.place?.name) || "Something good"} is on tonight. Take a look?`, c.place ? `tonightly://place/${c.place.id}` : "tonightly://tonight"),
  // pt28. Alerts only: the words say nothing is held, and never who cancelled. The party size is the
  // person's own ask.
  freed_up: (c) => {
    if (c.payload.kind === "ticket") {
      const e = c.event;
      if (!e) return fit("Tickets are back", "An event you asked about is on sale again. Tickets aren't held for you.", "tonightly://explore");
      return fit("Tickets are back", `${clean(e.title)} is on sale again. Tickets aren't held for you.`, `tonightly://event/${e.id}`);
    }
    const p = c.place;
    const at = typeof c.payload.when === "string" ? new Date(c.payload.when) : null;
    const n = typeof c.payload.partySize === "number" && Number.isInteger(c.payload.partySize) ? c.payload.partySize : null;
    // The table's time in the place's own city (payload.tz, set by the database), not the reader's.
    const tz = typeof c.payload.tz === "string" && validZone(c.payload.tz) ? c.payload.tz : c.tz;
    const slot = at && Number.isFinite(at.getTime()) ? `${dayLabel(at, c.now, tz)} at ${clockLabel(at, tz)}` : "";
    const name = clean(p?.name) || "a place you asked about";
    // What we know is that a booking was cancelled, not that the venue has the table free.
    return fit("A booking was cancelled", `A booking${n ? ` for ${n}` : ""} at ${name} was cancelled${slot ? `, ${slot}` : ""}. Ask them if the table is free.`, p ? `tonightly://place/${p.id}` : "tonightly://explore");
  },
  sign_in_code: () => fit("Plansy", "Your sign-in code is on its way.", "tonightly://sign-in"),
};

/** What changed at a party, never what it is now. */
function partyChange(what: unknown): string {
  const list = Array.isArray(what) ? what : [];
  if (list.includes("time") && list.includes("place")) return "There's a new time and place";
  if (list.includes("time")) return "There's a new time";
  if (list.includes("place")) return "There's a new place";
  if (list.includes("plus_ones")) return "How many you can bring changed";
  return "Something changed";
}

/** The T35 question a plan reminder carries (DECISIONS #49). */
export const STILL_COMING = "Still coming? Yes, no or running late.";

function reminder(c: RenderCtx, kind: "plan" | "party"): Content {
  const p = c.plan;
  const place = clean(p?.placeName);
  const time = p?.start ? clockLabel(p.start, c.tz) : "";
  const name = kind === "party" ? occasion(p) : place;
  // T35 (DECISIONS #49): a plan's one reminder to a friend also asks "Still coming?". The plan page
  // shows Yes / No / Late once this reminder has gone out. A party's reminders do not ask.
  const ask = kind === "plan" ? ` ${STILL_COMING}` : "";
  switch (c.payload.when) {
    case "day_before":
      return fit("Tomorrow", `${name && time ? `${cap(name)}, tomorrow at ${time}.` : "Your plan is tomorrow."}${ask}`, planUrl(p));
    // Sent 45 minutes before, whatever the trip: we do not know how long it takes, so it never says when to leave.
    case "leave_now":
      return fit("Nearly time", `${time ? `${place ? `${cap(place)} at ${time}` : `Your plan is at ${time}`}. ` : ""}Time to get ready.${ask}`, planUrl(p, "/directions"));
    default:
      return fit(
        kind === "party" ? "Party soon" : "See you soon",
        name && time ? `${cap(name)} at ${time}. Directions are in the app.` : "Your plan starts soon.",
        planUrl(p, "/directions"),
      );
  }
}

export function render(c: RenderCtx): Content {
  const r = RENDER[c.type];
  if (!r) throw new Error(`no template for ${c.type}`);
  return r(c);
}

export function hasTemplate(type: string): boolean {
  return type in RENDER;
}
