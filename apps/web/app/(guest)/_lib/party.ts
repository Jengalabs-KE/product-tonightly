/**
 * The party invite's data, as a PROPOSED contract.
 *
 * `packages/contracts` has no party routes yet: B31 owns them (apps/api/src/modules/parties).
 * These shapes follow the B08 tables `party_details` and `party_rsvps` and are the request in
 * STATUS.md. Until the routes exist, the page runs only on the local mock
 * (GUEST_PARTY_MOCK=1, fixture data from @tonightly/fixtures); without it the page says invites
 * are not open yet. When B31 lands, swap `partyClient` for `call("partyPreview" | "getMyParty" |
 * "rsvpParty")` from the contracts client and delete the mock.
 */

export type RsvpAnswer = "going" | "maybe" | "cant";

/** What the link shows before anyone signs in. Never the address. */
export type PartyPreview = {
  planId: string;
  title: string;
  /** "birthday", "house_party", ... */
  type: string | null;
  hostFirstName: string | null;
  planDate: string | null;
  window: { start: string; end: string } | null;
  /** The area only ("Kilimani"); the street address comes after an accepted RSVP. */
  areaName: string | null;
  adultsOnly: boolean;
  plusOnesAllowed: number;
  rsvpDeadline: string | null;
  questions: string[];
  approvalNeeded: boolean;
  /** Can a new guest RSVP? False after the RSVP deadline, when full, or when the link is off. */
  joinable: boolean;
  /** Can a guest who already answered change it? False only after the deadline or when the link is off (a full party still lets people free their spot). */
  rsvpOpen: boolean;
  goingCount: number;
};

export type MyRsvp = {
  answer: RsvpAnswer;
  accepted: boolean;
  answers: Record<string, string>;
  plusOnes: number;
};

/** For a signed-in guest: the preview, their RSVP, and the address only once accepted. */
export type PartyView = { party: PartyPreview; rsvp: MyRsvp | null; address: string | null };

export type RsvpBody = {
  answer: RsvpAnswer;
  answers: Record<string, string>;
  plusOnes: number;
  /** Required for 18+ parties when the answer is going or maybe. */
  confirmed18Plus: boolean;
};

/** Checks an RSVP before it is sent. Returns a message for the guest, or null when it is fine. */
export function rsvpProblem(p: PartyPreview, b: RsvpBody): string | null {
  if (b.answer !== "cant" && p.adultsOnly && !b.confirmed18Plus) return "This party is 18+. Confirm you're 18 or over to say you're coming.";
  if (b.plusOnes < 0 || b.plusOnes > p.plusOnesAllowed) return p.plusOnesAllowed ? `You can bring up to ${p.plusOnesAllowed}.` : "This party has no plus-ones.";
  for (const [q, a] of Object.entries(b.answers)) {
    if (!p.questions.includes(q)) return "That question isn't on this invite.";
    if (a.length > 300) return "Keep each answer under 300 characters.";
  }
  return null;
}

const PARTY_TYPES: Record<string, string> = {
  birthday: "Birthday",
  house_party: "House party",
  dinner_party: "Dinner party",
  baby_shower: "Baby shower",
  graduation: "Graduation",
  nyama_choma: "Nyama choma",
  braai: "Braai",
  office_party: "Office party",
};
export const partyTypeLabel = (t: string | null) => (t ? PARTY_TYPES[t] ?? t.replace(/_/g, " ") : "Party");
