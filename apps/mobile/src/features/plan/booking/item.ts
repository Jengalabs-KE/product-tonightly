/**
 * What the booking sheet opens with, and the one call that opens it: `openBookingSheet(item)`.
 * A place page, Tilly's answer, It's on and the weekend plan (`pui14`) each build an item and call it.
 * Each screen that can open the sheet renders `<BookingSheetHost />` once; the newest host shows it.
 *
 * Nothing is sent by opening the sheet. The sheet sends only on its "Send request" tap.
 */
import { cardReasons } from "@tonightly/ui-native/v2";
import { useSyncExternalStore } from "react";
import { forgetWithPerson } from "@/src/shell/personMemory";
import type { Window } from "../logic/time";
import type { Place } from "../logic/types";

/** A reason as a sentence, or with a flag when it is about one person. */
export type BookingReason = string | { text: string; personal?: boolean };

export type BookingFrom = "place" | "tilly" | "its_on" | "weekend" | "card";

/** The plan a booking belongs to. Absent when the person is booking on their own. */
export interface BookingPlanItem {
  id: string;
  pitchId: string;
  /** The decision (result lockedAt) the organiser saw. */
  decision: string | null;
  organiser: boolean;
  day: string;
  window: Window | null;
  size: number;
  name: string;
}

export interface BookingItem {
  from: BookingFrom;
  venue: string;
  /** Our record of the venue. Null for a live find we do not hold: the sheet says it cannot book it. */
  placeId: string | null;
  /** The venue's record when the caller already has it (saves a call). Left out: the sheet loads it. */
  place?: Place | null;
  /** Picks the picture: "food", "drinks", "nightlife"... */
  category?: string;
  /**
   * The same reasons the card showed, at most 2 are drawn. A reason that is about the person ("You liked it
   * last time") is passed as `{ text, personal: true }`: it is dropped whenever the sheet belongs to a plan.
   */
  reasons?: readonly BookingReason[];
  plan?: BookingPlanItem | null;
  /** A day ("2026-12-05") and a time (minutes after midnight) to start from, such as a weekend slot's. */
  day?: string | null;
  time?: number | null;
  size?: number | null;
  name?: string | null;
  /** The organiser chose "I'll book myself". */
  self?: boolean;
  /** "Plan this with friends", offered when there is no plan. */
  onPlan?: () => void;
}

/**
 * The reasons the sheet may draw: at most 2, no empty ones, and from a plan (other people see it) no personal one.
 * This is the one place the rule is kept, so every entry gets it.
 */
export function visibleReasons(item: Pick<BookingItem, "reasons" | "plan">): string[] {
  const shared = !!item.plan;
  return (item.reasons ?? [])
    .filter((r) => !(typeof r !== "string" && r.personal && shared))
    .map((r) => (typeof r === "string" ? r : r.text))
    .filter((t) => t.trim() !== "")
    .slice(0, 2);
}

/** The card's reasons as sentences. A personal one never reaches a shared screen (`shared: true`). */
export function reasonsFor(
  reasons: Parameters<typeof cardReasons>[0],
  audience: Parameters<typeof cardReasons>[1] = {},
): string[] {
  return cardReasons(reasons, audience).map((r) => r.text);
}

interface Snap {
  item: BookingItem | null;
  /** Changes on every open, so the sheet starts fresh each time. */
  seq: number;
  /** The newest mounted host: only it draws the sheet. */
  top: symbol | null;
}

let snap: Snap = { item: null, seq: 0, top: null };
const hosts: symbol[] = [];
const subs = new Set<() => void>();

function emit(next: Partial<Snap>): void {
  snap = { ...snap, ...next };
  subs.forEach((f) => f());
}

/** Opens the booking sheet filled in with this item. Nothing is sent. */
export function openBookingSheet(item: BookingItem): void {
  emit({ item, seq: snap.seq + 1 });
}

export function closeBookingSheet(): void {
  if (snap.item) emit({ item: null });
}
forgetWithPerson(closeBookingSheet);

export function registerBookingHost(id: symbol): () => void {
  hosts.push(id);
  emit({ top: id });
  return () => {
    const at = hosts.indexOf(id);
    if (at >= 0) hosts.splice(at, 1);
    emit({ top: hosts[hosts.length - 1] ?? null });
  };
}

function subscribe(f: () => void): () => void {
  subs.add(f);
  return () => subs.delete(f);
}

export function useBookingSnap(): Snap {
  return useSyncExternalStore(subscribe, () => snap, () => snap);
}
