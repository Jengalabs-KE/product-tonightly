/**
 * Host a party on the web (screen 37, flow F-8): the form's rules and the createParty body. Pure, so
 * the tests run without a browser. The same rules as the app (apps/mobile/src/features/party).
 */
import type { RequestOf } from "@tonightly/contracts";
import { wallToIso } from "@/src/consumer/lib/time";

export type CreatePartyBody = RequestOf<"createParty">["body"];
export type PartyTypeKey = CreatePartyBody["type"];

export const PARTY_TYPES: Array<{ key: PartyTypeKey; label: string }> = [
  { key: "birthday", label: "Birthday" },
  { key: "house_party", label: "House party" },
  { key: "dinner_party", label: "Dinner party" },
  { key: "nyama_choma", label: "Nyama choma" },
  { key: "braai", label: "Braai" },
  { key: "baby_shower", label: "Baby shower" },
  { key: "graduation", label: "Graduation" },
  { key: "office_party", label: "Office party" },
  { key: "other", label: "Other" },
];

/** Times are minutes after midnight of `day` in the city; past 1440 runs into the next day. */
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

export function newDraft(tomorrow: string): PartyDraft {
  return { title: "", type: "birthday", day: tomorrow, window: [19 * 60, 23 * 60], address: "", plusOnes: 0, adultsOnly: false, approvalNeeded: true, showGuestList: false, questions: [] };
}

const cleanQuestions = (qs: string[]) => qs.map((q) => q.trim()).filter(Boolean);

/** A message for the host, or null when the draft can be sent. Mirrors the API's checks. */
export function draftProblem(d: PartyDraft, now: Date): string | null {
  const title = d.title.trim();
  if (!title) return "Give your party a name.";
  if (title.length > 80) return "Keep the name under 80 characters.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.day)) return "Pick a day.";
  const [a, b] = d.window;
  if (b <= a) return "The party has to end after it starts.";
  if (b - a > 24 * 60) return "A party can last up to 24 hours.";
  if (Date.parse(wallToIso(d.day, a)) < now.getTime() + 30 * 60_000) return "That starts too soon for guests to answer. Pick a later time.";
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

export function createBody(d: PartyDraft): CreatePartyBody {
  const address = d.address.trim();
  return {
    title: d.title.trim(),
    type: d.type,
    planDate: d.day,
    window: { start: wallToIso(d.day, d.window[0]), end: wallToIso(d.day, d.window[1]) },
    ...(address ? { address } : {}),
    plusOnesAllowed: d.plusOnes,
    questions: cleanQuestions(d.questions),
    adultsOnly: d.adultsOnly,
    approvalNeeded: d.approvalNeeded,
    showGuestList: d.showGuestList,
  };
}

/** "19:30" ⇄ minutes. An end at or before the start is read as after midnight. */
export const toClock = (m: number) => `${String(Math.floor((m % 1440) / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
export function fromClocks(start: string, end: string): [number, number] | null {
  const p = (s: string) => (/^\d{2}:\d{2}$/.test(s) ? Number(s.slice(0, 2)) * 60 + Number(s.slice(3)) : NaN);
  const a = p(start);
  let b = p(end);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  if (b <= a) b += 1440;
  return [a, b];
}

/** The guest page for a party: <site>/party/<code>. */
export function partyLink(site: string, linkCode: string): string {
  return `${site.replace(/\/$/, "")}/party/${encodeURIComponent(linkCode)}`;
}

/** The WhatsApp text: who, what, when, the link. Never the address. */
export function partyInvite(host: string | null, title: string, when: string, link: string): string {
  return `${host ? `${host} invited you to` : "You're invited to"} ${title}, ${when}. RSVP here, no app needed: ${link}`;
}

/** Add a question to the list: trimmed, up to 5, each once. Returns the new list or a message. */
export function withQuestion(questions: string[], text: string): { questions: string[] } | { error: string } | null {
  const q = text.trim();
  if (!q || questions.length >= 5) return null;
  if (questions.some((x) => x.toLowerCase() === q.toLowerCase())) return { error: "Ask each question once." };
  return { questions: [...questions, q] };
}
