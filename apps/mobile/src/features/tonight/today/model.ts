/** Today rows on the phone: loading the one `GET /today` call and turning a card into words. No second ranking. */
import type { ResponseOf } from "@tonightly/contracts";
import { addDays, clock, nightOf, plainTimes } from "../../explore/hub/time";
import { newInReason } from "../../explore/hub/cards";
import { checked, flagBadges } from "../../explore/hub/words";
import { DEFAULT_TZ, dayOf, dayText, minutesOf } from "../../plan/logic/time";
import type { HubSource, Where } from "../../explore/hub/feeds";

export type TodayData = ResponseOf<"getToday">;
export type TodayCard = TodayData["rows"][number]["cards"][number];
export type TodayChipKey = TodayData["chips"][number]["key"];

/** The device position is sent only as `device`; a picked area's centre only as `area` (the API drops the device one without consent). */
export async function loadToday(s: HubSource, where: Where, chip?: TodayChipKey, areaId?: string): Promise<TodayData> {
  const point = where.lat === undefined || where.lng === undefined ? {} : { lat: where.lat, lng: where.lng, pointFrom: where.pointFrom === "area" ? ("area" as const) : ("device" as const) };
  return s.api.call("getToday", { query: { city: "nairobi", ...point, ...(chip ? { chip } : {}), ...(areaId ? { areaId } : {}) } as never });
}

/** How many rows are held while Today loads (F20): two fill a phone's first screen, and the server may send few. */
export const HELD_ROWS = 2;

/** An event on the day the chip is about (a night runs to 5am). The weekend is Friday to the Sunday of this week, never the next. */
function onDay(chip: TodayChipKey, startsAt: string, at: Date): boolean {
  const night = nightOf(new Date(startsAt)), today = nightOf(at);
  if (chip === "tomorrow") return night === addDays(today, 1);
  if (chip === "weekend") {
    const weekday = (d: string) => new Date(`${d}T12:00:00Z`).getUTCDay();
    return [5, 6, 0].includes(weekday(night)) && night >= today && night <= addDays(today, (7 - weekday(today)) % 7);
  }
  return night === today;
}

/**
 * The rows as this page draws them (F6, F7): an event is on the page once, in "What's on" before any other row; every
 * row with events keeps to the chosen day; and a row left with no cards is not drawn. A failed row stays, to be named.
 */
export function rowsToDraw(data: TodayData): TodayData["rows"] {
  const at = new Date(data.at);
  const eventsOf = (r?: TodayData["rows"][number]) => (r?.cards ?? []).flatMap((c) => (c.kind === "event" ? [c.id] : []));
  const listed = new Set(eventsOf(data.rows.find((r) => r.key === "whats_on")));
  const seen = new Set<string>();
  return data.rows.map((r) => (r.key === "whats_on" ? r : { ...r, cards: r.cards.filter((c) => {
    if (c.kind !== "event") return true;
    if (listed.has(c.id) || seen.has(c.id) || (c.startsAt && !onDay(data.chip, c.startsAt, at))) return false;
    seen.add(c.id);
    return true;
  }) })).filter((r) => r.failed || r.cards.length > 0);
}

/**
 * The engine's reason, only when it ranked the card, less what the card's own line says already (F7). No percentage
 * (U33): a 0 to 1 score read "0% match".
 */
export function matchLine(c: Pick<TodayCard, "match"> & Partial<TodayCard>): string | null {
  return c.match?.reason ? newInReason(plainTimes(c.match.reason), c.name === undefined ? [] : [metaOf(c as TodayCard).replace(/, (?=\d+(:\d\d)?[ap]m)/, " · ")]) : null;
}

export const isSoldOut = (c: Pick<TodayCard, "flags">): boolean => c.flags.includes("sold_out");

/** "Hours not checked yet · Checked 3 hours ago": the card's warnings and its last check. Always said; "Sold out" is on the photo. */
export function careLine(c: Pick<TodayCard, "kind" | "flags" | "checkedAt">, now: Date): string {
  return [...flagBadges(c.flags.filter((f) => f !== "sold_out")).map((b) => b.text), checked(c.checkedAt, c.kind, now).text].join(" · ");
}

/** One ready meta line from real fields only. An event starts with its day and time. */
export function metaOf(c: TodayCard): string {
  const parts: (string | null)[] = [c.kind === "event" ? (c.startsAt ? startText(c.startsAt) : "Time not listed") : null, c.category === "other" ? null : c.category.replace(/_/g, " "), c.area, c.priceFromKes === null ? null : c.priceFromKes === 0 ? "Free" : `KSh ${c.priceFromKes.toLocaleString("en-US")}${c.kind === "place" ? " a head" : ""}`];
  return parts.filter((p): p is string => !!p).join(" · ");
}

/** "Fri 4 Dec, 8pm", in the city's time. */
function startText(iso: string): string {
  const day = dayOf(new Date(iso), DEFAULT_TZ);
  return `${dayText(day)}, ${clock(minutesOf(iso, day, DEFAULT_TZ))}`;
}
