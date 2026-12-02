/**
 * Party rules on the phone (B31 contract, docs/product/09 "Private parties", flow F-8). Pure
 * functions, so the screens stay thin and the tests run without a screen.
 */
import type { RequestOf, ResponseOf } from "@tonightly/contracts";
import type { IconName } from "@tonightly/ui-native";
import { WEB_URL, whatsappShareUrl } from "../../plan/logic/invite";
import { addDays, dayChoices, isoAt, longDay, windowText } from "../../plan/logic/time";

export type PartyView = ResponseOf<"getMyParty">;
export type MyParty = ResponseOf<"listMyParties">["parties"][number];
export type CreatePartyBody = RequestOf<"createParty">["body"];
export type PartyTypeKey = CreatePartyBody["type"];

export const PARTY_TYPES: Array<{ key: PartyTypeKey; label: string; icon: IconName }> = [
  { key: "birthday", label: "Birthday", icon: "sparkle" },
  { key: "house_party", label: "House party", icon: "music-notes" },
  { key: "dinner_party", label: "Dinner party", icon: "fork-knife" },
  { key: "nyama_choma", label: "Nyama choma", icon: "fork-knife" },
  { key: "braai", label: "Braai", icon: "sun-horizon" },
  { key: "baby_shower", label: "Baby shower", icon: "heart" },
  { key: "graduation", label: "Graduation", icon: "star" },
  { key: "office_party", label: "Office party", icon: "buildings" },
  { key: "other", label: "Other", icon: "moon-stars" },
];

export const partyTypeLabel = (t: string): string => PARTY_TYPES.find((p) => p.key === t)?.label ?? "Party";

/** What the host fills in. Times are minutes after midnight of `day` (past 1440 runs into the next day). */
export interface PartyDraft {
  title: string;
  type: PartyTypeKey;
  day: string;
  window: [number, number];
  address: string;
  plusOnes: number;
  adultsOnly: boolean;
  approvalNeeded: boolean;
  showGuestList: boolean;
  questions: string[];
}

/** Defaults set so the host only has to name it: tomorrow, 7 to 11pm, the host lets each guest in. */
export function newDraft(today: string): PartyDraft {
  return {
    title: "",
    type: "birthday",
    day: addDays(today, 1),
    window: [19 * 60, 23 * 60],
    address: "",
    plusOnes: 0,
    adultsOnly: false,
    approvalNeeded: true,
    showGuestList: false,
    questions: [],
  };
}

/** The day chips: tonight, tomorrow and the next four days. */
export const partyDays = dayChoices;

const cleanQuestions = (qs: string[]) => qs.map((q) => q.trim()).filter(Boolean);

/** A message for the host, or null when the draft can be sent. Mirrors the API's own checks. */
export function draftProblem(d: PartyDraft, now: Date): string | null {
  const title = d.title.trim();
  if (!title) return "Give your party a name.";
  if (title.length > 80) return "Keep the name under 80 characters.";
  const [a, b] = d.window;
  if (b <= a) return "The party has to end after it starts.";
  if (b - a > 24 * 60) return "A party can last up to 24 hours.";
  if (Date.parse(isoAt(d.day, a)) < now.getTime() + 30 * 60_000) return "That starts too soon for guests to answer. Pick a later time.";
  const address = d.address.trim();
  if (address && address.length < 5) return "Write the full address, or leave it empty for now.";
  if (address.length > 300) return "Keep the address under 300 characters.";
  if (d.plusOnes < 0 || d.plusOnes > 5) return "Guests can bring up to 5 each.";
  const qs = cleanQuestions(d.questions);
  if (qs.length > 5) return "Ask up to 5 questions.";
  if (qs.some((q) => q.length < 2 || q.length > 120)) return "Each question needs 2 to 120 characters.";
  if (new Set(qs.map((q) => q.toLowerCase())).size !== qs.length) return "Ask each question once.";
  return null;
}

/** The createParty body. The address is sent once and sealed by the API at once. */
export function createBody(d: PartyDraft): CreatePartyBody {
  const address = d.address.trim();
  return {
    title: d.title.trim(),
    type: d.type,
    planDate: d.day,
    window: { start: isoAt(d.day, d.window[0]), end: isoAt(d.day, d.window[1]) },
    ...(address ? { address } : {}),
    plusOnesAllowed: d.plusOnes,
    questions: cleanQuestions(d.questions),
    adultsOnly: d.adultsOnly,
    approvalNeeded: d.approvalNeeded,
    showGuestList: d.showGuestList,
  };
}

/** The guest page for this party on the web (B19's /party/<code>). The public domain is the founder's call. */
export function partyLink(linkCode: string): string {
  return `${WEB_URL}/party/${encodeURIComponent(linkCode)}`;
}

/** "Amani invited you to Amani's birthday, Saturday 7 – 11pm. RSVP here, no app needed: <link>". Never the address. */
export function partyInvite(p: { host: string | null; title: string; planDate: string; window: { start: string; end: string } }, linkCode: string): string {
  const who = p.host ? `${p.host} invited you to` : "You're invited to";
  return `${who} ${p.title}, ${longDay(p.planDate)} ${windowText(p.window, p.planDate)}. RSVP here, no app needed: ${partyLink(linkCode)}`;
}

export const partyWhatsapp = (text: string): string => whatsappShareUrl(text);

/** One line about where the party stands, for the host's card and the list. */
export function statusLine(status: "open" | "over" | "cancelled", counts?: { going: number; maybe: number; waiting: number; plusOnes: number } | null): string {
  if (status === "cancelled") return "Called off";
  if (status === "over") return "Over";
  if (!counts) return "Open for RSVPs";
  const parts = [`${counts.going + counts.plusOnes} going`];
  if (counts.maybe) parts.push(`${counts.maybe} maybe`);
  if (counts.waiting) parts.push(`${counts.waiting} waiting for you`);
  return parts.join(" · ");
}
