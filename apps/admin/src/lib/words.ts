/**
 * Plain words for the codes the database keeps. A code with no entry is shown as it is, with spaces
 * for underscores, so a new one is never hidden.
 */
type Words = Readonly<Record<string, string>>;

export function inWords(words: Words, code: unknown): string {
  if (code === null || code === undefined || code === "") return "—";
  const key = String(code);
  return Object.hasOwn(words, key) ? words[key]! : key.replaceAll("_", " ");
}

// Takedown requests -------------------------------------------------------------------------------

export const TAKEDOWN_CHANNEL: Words = {
  listing_button: "the button on a listing",
  email: "email",
  site_form: "the website form",
  whatsapp: "WhatsApp",
  legal: "a legal letter",
  venue_page: "the venue's page",
};

/** What is asked: the request's type, or (when it has none) how much it covers. */
export const TAKEDOWN_ASK: Words = {
  remove_listing: "remove a listing",
  correct: "correct a fact",
  stop_reading: "stop reading their pages",
  remove_content: "remove content",
  remove_my_data: "remove my data",
  other: "something else",
  item: "one listing",
  source: "a whole source",
  venue: "a venue",
  all_from_domain: "everything from one website",
};

export const TAKEDOWN_STATE: Words = {
  received: "not decided yet",
  hidden: "hidden",
  removed: "removed",
  corrected: "corrected",
  rejected: "rejected",
  escalated: "with the founder",
};

export const TAKEDOWN_ASKER: Words = {
  venue: "the venue",
  organiser: "the organiser",
  creator: "the person who made it",
  person: "a person it is about",
  other: "someone else",
};

// Bookings ----------------------------------------------------------------------------------------

export const BOOKING_STATE: Words = {
  draft: "draft",
  approved: "approved, not sent yet",
  sending: "being sent",
  sent: "sent",
  delivered: "delivered",
  read: "read by the venue",
  waiting: "waiting for the venue",
  followed_up: "asked the venue again",
  clarifying: "waiting for the venue to confirm",
  needs_info: "question for the organiser",
  counter_offered: "another time offered",
  deposit_info: "deposit asked",
  human_review: "needs a person",
  confirmed: "confirmed",
  declined: "declined",
  no_reply: "no answer",
  expired: "expired",
  send_failed: "could not send",
  withdrawn: "withdrawn",
  cancelled_by_user: "cancelled by the organiser",
  cancelled_by_venue: "cancelled by the venue",
  venue_opted_out: "venue opted out",
  completed: "completed",
  no_show: "group did not come",
};

/** Who or what moved a booking on. */
export const BOOKING_CAUSE: Words = {
  user: "the organiser",
  venue: "the venue",
  timer: "time ran out",
  agent: "the booking agent",
  staff: "staff",
};

// Cost --------------------------------------------------------------------------------------------

export const BREAKER_STATE: Words = {
  ok: "ok",
  warn_70: "near the cap",
  tripped: "stopped at the cap",
};

export const SERVICE: Words = {
  tier_s: "small model",
  tier_l: "large model",
  model_small: "small model",
  model_large: "large model",
  stt: "speech to text",
  search: "web search",
  pages: "page reading",
  social: "social data",
  whatsapp: "WhatsApp",
  discovery_extraction: "reading facts from pages",
  discovery_runs: "discovery runs",
};
