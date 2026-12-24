// Square up maths for the page. The sums are B23's (`services/payments/src/squareup.ts`,
// property-tested there): even, custom or by item, an optional tip, whole shillings that always add
// up to the bill. This file only turns what people type into B23's input and its answer into words.
// Nobody's money passes through Plansy: this is a calculator (founder decision 3).
import { DEFAULT_COUNTRY, formatPhone, normalisePhone } from "@tonightly/contracts";
import { MoneyError, formatKsh } from "./b23/money";
import { SquareUpError, squareUp, type SquareUpInput, type SquareUpResult } from "./b23/squareup";

export { formatKsh, squareUp };
export type { SquareUpInput, SquareUpResult };

export type SplitMode = "even" | "custom" | "by_item";

export const TIP_CHOICES = [0, 5, 10, 15] as const;
export type TipPercent = (typeof TIP_CHOICES)[number];

/** The most a bill may be on the page (KSh 10 million, the route's limit); anything bigger is a typo. */
export const MAX_BILL_CENTS = 10_000_000 * 100;

export interface DraftItem {
  id: string;
  label: string;
  price: string;
  quantity: number;
  /** Empty means everyone in the split. */
  sharedBy: string[];
}

export interface SplitDraft {
  mode: SplitMode;
  /** The bill total as typed ("11,680" or "11680.50"). Even and custom. */
  total: string;
  tip: TipPercent;
  /** Who is in the split, in order; the person who paid the bill comes first. */
  members: string[];
  /** Custom: fixed amounts as typed, by member. Blank means "shares what is left". */
  fixed: Record<string, string>;
  items: DraftItem[];
  /** By item: a service charge and VAT that are not in the item prices, as typed. Blank means none. */
  service?: string;
  vat?: string;
}

/** "11,680", "KSh 11 680", "11680.5" -> cents. Null when it is not an amount. */
export function parseAmount(text: string): number | null {
  const s = text.replace(/ksh|kes/gi, "").replace(/[\s,]/g, "");
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(s)) return null;
  const [whole = "0", frac = ""] = s.split(".");
  const cents = Number(whole) * 100 + Number(frac.padEnd(2, "0"));
  return Number.isSafeInteger(cents) ? cents : null;
}

/** Whole shillings only (custom fixed amounts). */
export function parseShillings(text: string): number | null {
  const c = parseAmount(text);
  if (c === null || c % 100 !== 0) return null;
  return c / 100;
}

export type SplitAnswer = { ok: true; result: SquareUpResult; input: SquareUpInput } | { ok: false; message: string; empty?: boolean };

/** Works out the split, or says in plain words what to fix. */
export function computeSplit(d: SplitDraft): SplitAnswer {
  if (d.members.length === 0) return { ok: false, message: "Pick who's in the split.", empty: true };
  const tip = d.tip > 0 ? ({ kind: "percent", percent: d.tip } as const) : ({ kind: "none" } as const);
  let input: SquareUpInput;
  if (d.mode === "by_item") {
    const items = [];
    for (const it of d.items) {
      if (!it.price.trim() && !it.label.trim()) continue;
      const cents = parseAmount(it.price);
      if (cents === null || cents === 0) return { ok: false, message: `Add a price for ${it.label.trim() || "each item"}.` };
      const sharedBy = it.sharedBy.filter((m) => d.members.includes(m));
      if (it.sharedBy.length > 0 && sharedBy.length === 0) return { ok: false, message: `Pick who shared ${it.label.trim() || "each item"}: the people you picked aren't in the split.` };
      items.push({ id: it.id, label: it.label.trim() || undefined, unitPriceCents: cents, quantity: Math.max(1, Math.floor(it.quantity) || 1), sharedBy });
    }
    if (items.length === 0) return { ok: false, message: "Add what you ordered, with prices.", empty: true };
    // Charges on top of the prices are shared in proportion to what each person had.
    const extras: { label: string; amountCents: number }[] = [];
    for (const [label, raw] of [["Service charge", d.service], ["VAT", d.vat]] as const) {
      if (!raw?.trim()) continue;
      const cents = parseAmount(raw);
      if (cents === null) return { ok: false, message: `Type the ${label === "VAT" ? label : label.toLowerCase()} as an amount, like 450.` };
      if (cents > 0) extras.push({ label, amountCents: cents });
    }
    if (items.reduce((s, i) => s + i.unitPriceCents * i.quantity, 0) + extras.reduce((s, e) => s + e.amountCents, 0) > MAX_BILL_CENTS) {
      return { ok: false, message: "That bill looks too big. Check the prices." };
    }
    input = { mode: "by_item", members: d.members, items, tip, tipSplit: "proportional", extrasSplit: "proportional", ...(extras.length ? { extras } : {}) };
  } else {
    if (!d.total.trim()) return { ok: false, message: "Type the bill total.", empty: true };
    const cents = parseAmount(d.total);
    if (cents === null || cents === 0) return { ok: false, message: "Type the bill total as a number, like 11,680." };
    if (cents > MAX_BILL_CENTS) return { ok: false, message: "That bill looks too big. Check the total." };
    if (d.mode === "even") {
      input = { mode: "even", members: d.members, totalCents: cents, tip };
    } else {
      const fixed: { memberId: string; shillings: number }[] = [];
      for (const m of d.members) {
        const raw = d.fixed[m]?.trim();
        if (!raw) continue;
        const sh = parseShillings(raw);
        if (sh === null) return { ok: false, message: "Fixed amounts are whole shillings, like 2,500." };
        fixed.push({ memberId: m, shillings: sh });
      }
      input = { mode: "custom", members: d.members, totalCents: cents, fixed, tip, tipSplit: "proportional" };
    }
  }
  try {
    return { ok: true, result: squareUp(input), input };
  } catch (e) {
    if (e instanceof SquareUpError || e instanceof MoneyError) return { ok: false, message: plainSplitError(e.message) };
    throw e;
  }
}

/** B23's errors, in the words people see. */
export function plainSplitError(msg: string): string {
  if (/more than the bill/.test(msg)) return "The fixed amounts add up to more than the bill.";
  if (/is not covered/.test(msg)) return "Everyone has a fixed amount, but they don't add up to the bill. Leave someone blank to share the rest.";
  if (/at most/.test(msg)) return "A split can have up to 40 people.";
  return "Those numbers don't add up. Check the bill and try again.";
}

/** The line under the big number: "Even by 4", "Custom amounts" or "By item". */
export function modeLine(r: SquareUpResult, people: number): string {
  const tip = r.tipShillings > 0 ? ` with a ${formatKsh(r.tipShillings)} tip` : "";
  if (r.mode === "even") return `Your share of ${formatKsh(r.totalShillings)}, split evenly by ${people}${tip}`;
  if (r.mode === "custom") return `Your share of ${formatKsh(r.totalShillings)}, custom amounts${tip}`;
  return `What you had of ${formatKsh(r.totalShillings)}, by item${tip}`;
}

/** The message the person who paid sends to the group on WhatsApp. Names and amounts only. */
export function splitMessage(p: { venue: string | null; collector: string; payTo: string; lines: Array<{ name: string; amount: number; collector: boolean }>; total: number }): string {
  const head = `Square up${p.venue ? ` for ${p.venue}` : ""}: ${formatKsh(p.total)} in all.`;
  const owed = p.lines.filter((l) => !l.collector && l.amount > 0).map((l) => `${l.name} ${formatKsh(l.amount)}`);
  const pay = owed.length ? ` ${owed.join(", ")}.` : "";
  return `${head}${pay} Please send it to ${p.collector} on M-Pesa: ${p.payTo}. Then tap "I've paid" in Plansy.`;
}

/** A polite reminder (at most two per person, B23 MAX_REMINDERS). */
export function reminderMessage(p: { name: string; amount: number; collector: string; payTo: string; venue: string | null }): string {
  return `Hi ${p.name}, a reminder to send your ${formatKsh(p.amount)}${p.venue ? ` for ${p.venue}` : ""} to ${p.collector} on M-Pesa: ${p.payTo}. Thanks!`;
}

export const MAX_REMINDERS = 2;

export type ShareState = "owed" | "marked_paid" | "confirmed" | "waived";

/** How each share reads on the list. */
export function shareLine(state: ShareState, who: { collector: boolean; me: boolean; collectorName: string; paidIn?: "mpesa" | "cash" | null }): { text: string; tone: "success" | "warning" | "muted" } {
  if (who.collector) return { text: "Paid the bill", tone: "muted" };
  const cash = who.paidIn === "cash" ? " in cash" : "";
  switch (state) {
    case "confirmed":
      return { text: `Paid${cash} · ${who.me ? "confirmed" : `${who.collectorName} confirmed`}`, tone: "success" };
    case "marked_paid":
      return { text: `Says paid${cash} · waiting for ${who.collectorName} to confirm`, tone: "warning" };
    case "waived":
      return { text: "Let off", tone: "muted" };
    default:
      return { text: "Not paid yet", tone: "muted" };
  }
}

/** pwfix7: what the payer is told after "It hasn't arrived", before they send anything again. */
export const notArrivedWords = (collector: string, how: "mpesa" | "cash"): string =>
  how === "cash" ? `${collector} says the cash hasn't arrived. Check with them before you pay again.`
    : `${collector} says it hasn't arrived. Check your M-Pesa message before you send it again.`;

/** One share of a Square up whose payer is gone (pf37a): what was said and confirmed, with nobody left to confirm the rest. */
export function closedLine(l: { state: ShareState; due: number; paidIn?: "mpesa" | "cash" | null }): string {
  const cash = l.paidIn === "cash" ? " in cash" : "";
  if (l.state === "confirmed") return `Paid${cash}`;
  if (l.state === "marked_paid") return `Says paid${cash}, not confirmed`;
  if (l.state === "waived") return "Let off";
  return l.due > 0 ? "Not paid yet" : "Nothing to pay";
}

/** pxleftshare: a member who deleted their account. Their part stays in the bill; nothing says who it was. */
export const LEFT_NAME = "Someone who left";
const NO_ONE = "00000000-0000-0000-0000-000000000000";

/** The line of the person who paid the bill. Once they are gone it holds an all-zero ID. */
export const paidTheBill = (lineId: string, collectorId: string | null): boolean => lineId === (collectorId ?? NO_ONE);

/** What the lines call someone who deleted their account. The person who paid has the name the page uses for them. */
export const leftName = (lineId: string): string => (paidTheBill(lineId, null) ? "A former member" : LEFT_NAME);

/** Tells the person who paid that somebody deleted their account with a part still open. Null when nobody did. */
export function leftNote(parts: readonly { left: boolean; state: ShareState; due: number }[]): string | null {
  const open = parts.filter((p) => p.left && p.due > 0 && (p.state === "owed" || p.state === "marked_paid"));
  if (open.length === 0) return null;
  const sum = (list: typeof open) => formatKsh(list.reduce((n, p) => n + p.due, 0));
  const said = open.filter((p) => p.state === "marked_paid");
  const one = open.length === 1;
  const start = one
    ? `Someone in this split deleted their account. Their ${sum(open)} is still in the bill.`
    : `${open.length} people in this split deleted their accounts. Their parts, ${sum(open)} in all, are still in the bill.`;
  if (said.length === 0) return `${start} Ask ${one ? "them for it" : "them"} yourself, or let them off.`;
  if (said.length === open.length)
    return one
      ? `${start} They said they paid it. Check if it arrived, then confirm it or let them off.`
      : `${start} They said they paid. Check if it arrived, then confirm each part or let them off.`;
  return `${start} ${sum(said)} of it was marked as paid: check if it arrived, then confirm it. Ask for the rest yourself, or let them off.`;
}

// Phone numbers ---------------------------------------------------------------------------------------

// The one reader shared with sign-in, contact matching and the phone app (`@tonightly/contracts`).
export { DEFAULT_COUNTRY, formatPhone, normalisePhone };

/** Splits are only as good as the people in them: a split of `ids` the Plan really has, paid-for-by first. */
export function orderMembers(paidBy: string, chosen: readonly string[]): string[] {
  return [paidBy, ...chosen.filter((m) => m !== paidBy)];
}

// Reading a Square up from the route -----------------------------------------------------------------

/** The names to show: the plan's members, plus the guests by link, whose names come on their own lines. */
export function withGuestNames(names: Record<string, string>, lines: readonly { userId: string; name?: string | null; left?: boolean }[]): Record<string, string> {
  const out = { ...names };
  for (const l of lines) {
    if (l.left) out[l.userId] = leftName(l.userId);
    else if (l.name && !out[l.userId]) out[l.userId] = l.name;
  }
  return out;
}

export interface LineLike {
  userId: string;
  due: number;
  state: ShareState;
  remindersSent: number;
}

/** What the person who paid is still owed: shares not yet confirmed or let off, not their own. */
export function outstanding(v: { collectorId: string | null; lines: readonly LineLike[] }): number {
  return v.lines.filter((l) => l.userId !== v.collectorId && (l.state === "owed" || l.state === "marked_paid")).reduce((s, l) => s + l.due, 0);
}

/** Has anyone but the person who paid said they paid? (After that the split can't start over.) */
export function anyonePaid(v: { collectorId: string | null; lines: readonly LineLike[] }): boolean {
  return v.lines.some((l) => l.userId !== v.collectorId && l.due > 0 && (l.state === "marked_paid" || l.state === "confirmed"));
}

export const canRemind = (l: Pick<LineLike, "state" | "remindersSent">): boolean => l.state === "owed" && l.remindersSent < MAX_REMINDERS;
