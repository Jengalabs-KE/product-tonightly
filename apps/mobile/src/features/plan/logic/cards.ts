/**
 * The plan card: one state for each row of plan/12 section 4 that reaches the phone. `cardsFor` reads
 * the plan, the booking and the clock and returns the cards to show, most urgent first. Each card
 * says which rows of section 4 it serves (`rows`), so a test can hold one state to each row.
 *
 * Rows that do not reach the phone from this part are in `NOT_ON_THIS_PART`, each with the reason.
 * Lines for Pass, Can't, budgets and re-pick asks come from counts only (copy.ts).
 */
import { bookingWords, COPY, justPickAsk, NIGHT, PRIVATE_COUNT_LINES, REPICK } from "./copy";
import { headCountOf, holdConfirmBy, HOUR, inCount, isRsvp, isSimple, lockPrompt, standings, tableTime } from "./loop";
import type { AvailabilityList, BookingView, Pitch, Plan, Result, Totals } from "./types";

export type ActionKey =
  | "lock_leader" | "just_pick" | "book" | "next_place" | "call_script" | "walk_ins" | "take_over" | "approve" | "yes" | "no" | "another_time"
  | "still_waiting" | "wrong_number" | "im_in" | "go_anyway" | "move" | "cancel" | "keep_table" | "set_head_count" | "send_new_count"
  | "self_route" | "ask_repick" | "see_options" | "give_final_number" | "went" | "didnt_go" | "leave_take" | "same_again" | "open_vote" | "stop_hold";

export interface CardState {
  /** Rows of plan/12 section 4 this state serves. */
  rows: number[];
  kind: string;
  tone: "success" | "warning" | "dusk" | "plain";
  title: string;
  line: string;
  actions: ActionKey[];
}

export interface CardInput {
  plan: Plan;
  now: number;
  iOrganise: boolean;
  /** I am a member who has not answered, or answered "in". */
  me: { state: "invited" | "in" | "maybe" | "out" };
  pitches: readonly Pitch[];
  totals: Totals | null;
  result: Result | null;
  availability: AvailabilityList | null;
  booking: BookingView | null;
  /** The winner's name once decided, else the leader's. */
  venue: string | null;
  /** Re-pick asks and Can't counts as the API gives them: counts, never names. */
  repickAsks?: number;
  guestCants?: number;
  hiddenByLimit?: number;
  /** Runner-up places that take walk-ins. */
  walkIns?: string[];
  /** The Take for this plan was already left. */
  tookTake?: boolean;
  /** "Did you go?" was already answered. */
  answeredWent?: boolean;
}

/** Section 4 rows that do not reach the phone through this part, and why. */
export const NOT_ON_THIS_PART: Record<number, string> = {
  7: "Fork (T14) has no route yet; the phone has no \"Start my own plan\".",
  11: "The helper request (K9) has no read route; it arrives as a push.",
  14: "Move to another day (T13) has no route in packages/contracts yet.",
  25: "A late joiner's private note is not served; the free re-pick ask needs the re-pick route.",
  36: "The crew chooser and the one-hold-per-crew-night check are the API's (R12); no read route.",
  37: "Leaving or deleting with a table is Settings and the API's; the role hand-over has no route yet.",
  43: "The forwarded link is the guest page (pguest), not the app.",
};

const open = (s: string) => s === "gathering" || s === "voting" || s === "draft";

/** The "why this won" line: the API's own, else the line for the lock reason (1.9). */
export function whyLine(i: { result: Result | null; reason: string | null; winner: string | null; organiser: string | null }): string | null {
  if (i.result?.why?.line) return i.result.why.line;
  const w = i.winner ?? "this place";
  const org = i.organiser ?? "the organiser";
  const Org = i.organiser ?? "The organiser";
  switch (i.reason ?? i.result?.lockReason) {
    case "default_pick": return `Nobody voted, so this is Plansy's best fit for the group. ${Org} confirmed it.`;
    case "organiser_pick": return `${Org} picked ${w}.`;
    case "concierge_pick": return `Plansy's pick, confirmed by ${org}.`;
    case "outside": return "Decided in the group chat.";
    case "repick_swap": return "Changed after a request.";
    case "repick_vote": return "Changed after a quick re-pick.";
    case "early_agree": return `${w} won. Everyone who answered agreed.`;
    case "deadline": return `${w} won at the cutoff.`;
    default: return null;
  }
}

export function cardsFor(i: CardInput): CardState[] {
  const { plan, now } = i;
  const out: CardState[] = [];
  const add = (c: CardState) => out.push(c);
  const venue = i.venue ?? i.booking?.venue ?? "the venue";
  const table = tableTime(plan);
  const b = i.booking;
  const status = plan.status;
  const loop = plan.loop ?? null;

  // End states --------------------------------------------------------------------------------------
  if (status === "cancelled") {
    return [{ rows: [13], kind: "cancelled", tone: "warning", title: "Called off", line: "The organiser called this plan off. Any table was let go.", actions: [] }];
  }
  if (status === "expired") {
    return [{ rows: [38], kind: "expired", tone: "plain", title: "This plan ended", line: b ? `The plan ended with no answer. The table at ${venue} is closed.` : "The day passed with no decision.", actions: [] }];
  }

  // Booking (rows 10, 28 to 35, 39, 40, 41, 45) --------------------------------------------------------------
  if (b && status !== "happened") {
    const w = bookingWords({ state: b.state, venue, confirmBy: holdConfirmBy(plan), slot: b.slot, holdLimit: b.holdLimit, label: b.label });
    if (b.state === "cancelled_by_venue") {
      add({ rows: [30], kind: "table_lost", tone: "warning", title: w.title, line: w.line, actions: ["next_place", "call_script", "walk_ins"] });
    } else if (b.state === "released" && b.cause === "still_on_check") {
      add({ rows: [45], kind: "released_by_check", tone: "warning", title: "Table released", line: `We released the table at ${venue}: fewer than 2 people were in and nobody answered. Walk-in places are below.`, actions: ["walk_ins", "next_place"] });
    } else if (b.state === "released") {
      add({ rows: [29], kind: "released", tone: "plain", title: w.title, line: w.line, actions: [] });
    } else if (b.state === "no_show") {
      add({ rows: [39], kind: "no_show", tone: "warning", title: w.title, line: w.line, actions: [] });
    } else if (b.state === "send_failed" || b.state === "venue_opted_out") {
      add({ rows: [28, 31], kind: "cant_reach", tone: "warning", title: w.title, line: w.line, actions: ["self_route", "next_place"] });
    } else if (b.state === "deposit_info" || b.state === "needs_info") {
      add({ rows: [35], kind: "money_asked", tone: "warning", title: "The venue asked for money", line: "Pay the venue directly if you choose to. Card details never go through Plansy.", actions: ["next_place"] });
    } else if (b.holdLimit && ["held", "sent", "waiting", "read", "delivered"].includes(b.state)) {
      add({ rows: [33], kind: "hold_limit", tone: "warning", title: "They set their own limit", line: `They can hold until ${b.holdLimit}. Close voting a little before that?`, actions: ["lock_leader", "keep_table"] });
    } else if (b.intent === "hold" && (b.state === "no_reply" || b.state === "expired")) {
      add({ rows: [32, 28], kind: "hold_unanswered", tone: "warning", title: "No answer to the hold", line: `${venue} hasn't answered. Message them yourself, or carry on without a hold.`, actions: ["self_route", "keep_table"] });
    } else if (["declined", "no_reply", "expired"].includes(b.state)) {
      add({ rows: [10], kind: "next_place", tone: "warning", title: w.title, line: w.line, actions: ["next_place", "self_route"] });
    } else if (b.state === "handed_off") {
      add({ rows: [40], kind: "did_they_say_yes", tone: "warning", title: `Did ${venue} say yes?`, line: "Tap when they answer. Until then the table is not confirmed.", actions: ["yes", "no", "another_time", "still_waiting", "wrong_number"] });
    } else if (b.approvalNeeded && b.approvalNeeded.length > 0) {
      add({ rows: [41], kind: "confirm_needed", tone: "warning", title: `Confirm the table at ${venue}?`, line: "This is outside what you approved. Nothing is confirmed until you say so.", actions: ["approve"] });
    } else if (b.route === "agent" && ["sending", "sent", "delivered", "read", "waiting", "followed_up", "clarifying", "human_review"].includes(b.state)) {
      add({ rows: [34], kind: "agent_active", tone: "dusk", title: w.title, line: i.iOrganise ? `Our assistant is already asking ${venue}. Take over yourself?` : `Our assistant is asking ${venue}. We'll tell you when they answer.`, actions: i.iOrganise ? ["take_over"] : [] });
    } else if (b.state === "confirmed") {
      const booked = b.partySize ?? headCountOf(plan);
      const now_ = headCountOf(plan);
      const diff = Math.abs(now_ - booked);
      if (i.iOrganise && inCount(plan.members) < 2) {
        add({ rows: [9], kind: "too_few_left", tone: "warning", title: "Only one person is left", line: `The table at ${venue} is for ${booked}. Keep it or cancel it?`, actions: ["keep_table", "cancel"] });
      } else if (i.iOrganise && diff >= 2) {
        add({ rows: [9], kind: "head_count_send", tone: "warning", title: `Now ${now_}, booked for ${booked}`, line: `The venue should know. Send them the new number with one tap.`, actions: ["send_new_count"] });
      } else if (diff === 1) {
        add({ rows: [9], kind: "head_count_small", tone: "plain", title: w.title, line: `The head count is ${now_}; the table is for ${booked}. A change of 1 is told to the venue when you arrive.`, actions: [] });
      } else {
        add({ rows: [], kind: "booked", tone: w.tone, title: w.title, line: w.line, actions: [] });
      }
    } else if (b.state === "held") {
      add({ rows: [], kind: "held", tone: w.tone, title: w.title, line: w.line, actions: i.iOrganise ? ["stop_hold"] : [] });
    } else {
      add({ rows: [], kind: "booking_status", tone: w.tone, title: w.title, line: w.line, actions: [] });
    }
  }

  // The night (row 22) ---------------------------------------------------------------------------------------
  if (table !== null && ["locked", "booking", "booked"].includes(status) && now >= table + 3 * HOUR && !i.answeredWent) {
    add({ rows: [22], kind: "did_you_go", tone: "dusk", title: NIGHT.didYouGo, line: NIGHT.didYouGoLine(venue), actions: ["went", "didnt_go"] });
  }
  if (status === "happened") {
    if (!i.tookTake) add({ rows: [], kind: "take_nudge", tone: "dusk", title: NIGHT.takeButton, line: NIGHT.takeNudge(venue), actions: ["leave_take"] });
    add({ rows: [15], kind: "same_again", tone: "plain", title: NIGHT.sameAgain, line: NIGHT.sameAgainLine, actions: ["same_again"] });
  }

  // After the lock ---------------------------------------------------------------------------------------------
  if (["locked", "booking", "booked"].includes(status)) {
    // K13: walk-ins only from `locked` or `booking`. A `booked` plan has a table, whatever this phone's record says.
    if (table !== null && status !== "booked" && table - now <= 2 * HOUR && table > now && (!b || !["confirmed", "completed"].includes(b.state))) {
      add({ rows: [21], kind: "walk_ins", tone: "dusk", title: "Walk-in places", line: i.walkIns?.length ? `No table yet, and the time is close. Places that take walk-ins: ${i.walkIns.join(", ")}.` : "No table yet, and the time is close. You can still go and ask at the door.", actions: ["walk_ins"] });
    }
    if (i.me.state === "invited" && !i.iOrganise) {
      if (loop && isRsvp(plan) && loop.rsvpBy && now > Date.parse(loop.rsvpBy)) {
        add({ rows: [44, 8], kind: "rsvp_late", tone: "plain", title: "You can still say you're in", line: "The RSVP time has passed. Say you're in and the organiser is told.", actions: ["im_in"] });
      } else {
        add({ rows: [8], kind: "late_joiner", tone: "plain", title: "It's on", line: `The plan is set at ${venue}. Tap to say you're in. The vote is closed.`, actions: ["im_in"] });
      }
    }
    if (i.iOrganise && loop && isRsvp(plan) && loop.rsvpBy && now >= Date.parse(loop.rsvpBy) && status === "locked") {
      add({ rows: [44], kind: "rsvp_final_number", tone: "dusk", title: `${inCount(plan.members)} are in`, line: `Give ${venue} the final number?`, actions: ["give_final_number", "set_head_count"] });
    }
    if (i.iOrganise && i.repickAsks) add({ rows: [23], kind: "repick_asks", tone: "dusk", title: REPICK.ask, line: PRIVATE_COUNT_LINES.repickCount(i.repickAsks), actions: ["ask_repick", "next_place"] });
    const r = i.result;
    if (r && !b) {
      const reason = loop?.lockReason ?? r.lockReason ?? null;
      const rows = reason === "outside" ? [12] : reason === "organiser_pick" ? [6, 24] : reason === "default_pick" ? [5] : reason === "early_agree" ? [1] : reason === "deadline" ? [4] : [];
      const line = whyLine({ result: r, reason, winner: i.venue, organiser: plan.members.find((m) => m.role === "organiser")?.firstName ?? null });
      if (line) add({ rows, kind: "decided", tone: "success", title: "It's on", line, actions: i.iOrganise ? ["book"] : [] });
    }
  }

  // Open plan --------------------------------------------------------------------------------------------------
  if (open(status)) {
    const lp = lockPrompt({ plan, pitches: i.pitches, totals: i.totals, now });
    if (i.iOrganise && lp) add({ rows: [1], kind: "lock_prompt", tone: "success", title: `Lock on ${lp.pitch.target?.name ?? "this place"} now?`, line: "Everyone who answered agrees. You can still pick another place.", actions: ["lock_leader", "just_pick"] });
    const cutoff = loop?.cutoff ? Date.parse(loop.cutoff) : null;
    const stand = standings(i.pitches, i.totals);
    if (i.iOrganise && cutoff !== null && now >= cutoff && inCount(plan.members) < 2) {
      add({ rows: [20], kind: "too_few", tone: "warning", title: `Only ${inCount(plan.members)} in`, line: "Go anyway, move it, or call it off?", actions: ["go_anyway", "move", "cancel"] });
    }
    const voters = i.totals?.voters ?? 0;
    if (i.iOrganise && stand.length > 0 && voters > 0 && stand.every((s) => s.pass > s.picks)) {
      add({ rows: [18], kind: "all_pass", tone: "warning", title: "Nothing is winning", line: "Everyone passed on every place. Just pick, or see two new options.", actions: ["just_pick", "see_options"] });
    }
    if (i.iOrganise && i.guestCants) add({ rows: [42], kind: "guest_cant", tone: "dusk", title: "A guest can't do this one", line: PRIVATE_COUNT_LINES.guestCant, actions: ["keep_table", "next_place"] });
    if (i.iOrganise && i.hiddenByLimit) add({ rows: [26], kind: "limit_hides", tone: "dusk", title: "A limit is hiding places", line: PRIVATE_COUNT_LINES.limitHidesPlaces(i.hiddenByLimit), actions: [] });
    const later = i.availability?.answers.filter((a) => a.answer === "other_time").length ?? 0;
    if (i.iOrganise && later > 0) add({ rows: [3], kind: "later_note", tone: "plain", title: "A later time", line: PRIVATE_COUNT_LINES.laterCount(later), actions: ["move"] });
    if (i.iOrganise && isSimple(plan) && stand.length > 0) add({ rows: [], kind: "just_pick_hint", tone: "plain", title: COPY.justPick, line: stand[0] ? justPickAsk({ leader: stand[0].pitch.target?.name ?? "the leader", leaderIn: stand[0].picks, pick: "another place" }) : "", actions: ["just_pick"] });
  }

  // Limits hide every place (row 19) -------------------------------------------------------------------------------
  if (i.result && ["no_eligible", "nothing_passes", "all_vetoed"].includes(i.result.status)) {
    out.unshift({ rows: [19], kind: "limits_hide_all", tone: "warning", title: "Nothing fits yet", line: "Some shared settings are ruling out every place. The organiser can loosen one. Your own limits stay private.", actions: i.iOrganise ? ["see_options"] : [] });
  }
  return out;
}
