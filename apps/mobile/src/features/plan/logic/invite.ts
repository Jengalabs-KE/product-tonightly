/**
 * Invite and booking messages, in plain words. The app name people see is Plansy (founder, 30 Nov
 * 2026); code names (packages, scheme, storage keys) keep the old working name.
 */
import { formatClock } from "@tonightly/ui-native";
import { longDay, windowText, dayText, minutesOf, type Window } from "./time";
import { occasionLabel, type Occasion } from "./rules";
import type { PlanStatus } from "./types";

export const APP_NAME = "Plansy";

/** Where the guest vote page lives (B19's /p/<code>). The public domain is the founder's call. */
export const LOCAL_WEB_URL = "http://127.0.0.1:5180";
/** Blank counts as unset, the same as the privacy link, so an invite never gets a relative link. */
export function webUrlFrom(value: string | undefined): string {
  return (value?.trim() || LOCAL_WEB_URL).replace(/\/$/, "");
}
export const WEB_URL = webUrlFrom(process.env.EXPO_PUBLIC_WEB_URL);

export function planLink(linkCode: string): string {
  return `${WEB_URL}/p/${encodeURIComponent(linkCode)}`;
}

/** "Wanjiru started a plan: Dinner, Friday 7:30 – 10pm. Say if you're in and vote: <link>" (docs/product/04 step 2). */
export function inviteMessage(p: { organiser: string | null; occasion: Occasion; planDate: string | null; window: Window | null; linkCode: string | null; keycode: string | null }): string {
  const who = p.organiser ? `${p.organiser} started a plan` : "You're invited to a plan";
  const when = p.planDate ? `${longDay(p.planDate)}${p.window ? ` ${windowText(p.window, p.planDate)}` : ""}` : "";
  const what = `${occasionLabel(p.occasion)}${when ? `, ${when}` : ""}`;
  const link = p.linkCode ? ` Say if you're in and vote: ${planLink(p.linkCode)}` : "";
  const code = p.keycode ? ` Or open ${APP_NAME} and enter the code ${p.keycode}.` : "";
  return `${who}: ${what}.${link}${code}`;
}

/** Votes can still come in: people are answering the time or voting on spots. Not a draft, not decided. */
export const voteIsOpen = (status: PlanStatus): boolean => status === "gathering" || status === "voting";

/**
 * A nudge for friends who have not voted yet, sent by the organiser from their own WhatsApp
 * (plan/17 T33). It names no one and holds no number: the organiser picks the chat.
 */
export function voteReminderMessage(p: { occasion: Occasion; planDate: string | null; window: Window | null; linkCode: string }): string {
  const when = p.planDate ? ` on ${longDay(p.planDate)}${p.window ? ` ${windowText(p.window, p.planDate)}` : ""}` : "";
  return `Quick reminder: we still need your vote for ${occasionLabel(p.occasion)}${when}. It takes a minute: ${planLink(p.linkCode)}`;
}

/** The automatic opening message on Plan home, as in 2020: "Hey, does Dinner on Friday 7:30 – 10pm work for you?" */
export function openingMessage(occasion: Occasion, planDate: string | null, window: Window | null): string {
  if (!planDate || !window) return `Hey, when works for ${occasionLabel(occasion).toLowerCase()}?`;
  return `Hey, does ${occasionLabel(occasion)} on ${longDay(planDate)} ${windowText(window, planDate)} work for you?`;
}

/** Opens WhatsApp with a message ready to send (no number: the person picks a chat). */
export function whatsappShareUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

/** Opens a chat with one number. Numbers keep digits only (wa.me's format). */
export function whatsappToUrl(number: string, text: string): string {
  return `https://wa.me/${number.replace(/[^0-9]/g, "")}?text=${encodeURIComponent(text)}`;
}

export interface BookingDetails {
  venue: string;
  planDate: string;
  /** Minutes after midnight of the plan date. */
  time: number;
  window: Window | null;
  partySize: number;
  name: string;
  notes: string;
}

function whenText(d: BookingDetails): string {
  return `${dayText(d.planDate)} at ${formatClock(d.time)}`;
}

function windowNote(d: BookingDetails): string {
  return d.window ? ` (${windowText(d.window, d.planDate)} works)` : "";
}

/** What Tilly sends an opted-in venue (approved template words; docs/product/07). */
export function tillyRequest(d: BookingDetails): string {
  const notes = d.notes.trim() ? ` Notes: ${d.notes.trim()}.` : "";
  return `Hello, this is ${APP_NAME}'s booking assistant (AI) for a guest. Could you hold a table for ${d.partySize} on ${whenText(d)}${windowNote(d)} under the name ${d.name}?${notes} Please reply YES, NO, or another time.`;
}

/** The message a person sends from their own WhatsApp to a venue that has not joined. */
export function selfRequest(d: BookingDetails): string {
  const notes = d.notes.trim() ? ` ${d.notes.trim()}.` : "";
  return `Hi, I'd like to book a table for ${d.partySize} on ${whenText(d)}${windowNote(d)}, name ${d.name}.${notes} Do you have space?`;
}

/** The call script: what to say, line by line. */
export function callScript(d: BookingDetails): string[] {
  const lines = [
    `Hi, I'd like to book a table for ${d.partySize}, please.`,
    `${whenText(d)}${d.window ? `. Anything from ${windowText(d.window, d.planDate)} works` : ""}.`,
    `The name is ${d.name}.`,
  ];
  if (d.notes.trim()) lines.push(`${d.notes.trim()}.`);
  lines.push("Do you need a deposit, and until when can we cancel?");
  return lines;
}

/** Time choices inside the window, every 15 minutes (the booking time stays inside the agreed window). */
export function timesInWindow(window: Window | null, planDate: string, fallback: number): number[] {
  if (!window) return [fallback];
  const a = minutesOf(window.start, planDate);
  const b = minutesOf(window.end, planDate);
  const out: number[] = [];
  for (let m = Math.ceil(a / 15) * 15; m <= b - 30 && out.length < 24; m += 15) out.push(m);
  return out.length ? out : [a];
}
