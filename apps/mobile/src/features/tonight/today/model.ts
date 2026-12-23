/** Today rows on the phone: loading the one `GET /today` call and turning a card into words. No second ranking. */
import type { ResponseOf } from "@tonightly/contracts";
import { formatClock } from "@tonightly/ui-native";
import { cityParts } from "../../explore/hub/time";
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

/**
 * How many rows `GET /today` will send, known before it answers: eight, and a ninth ("Open now") on Right now or late
 * at night. The order and the rows are the server's (packages/ranking today.ts); a test holds the two together.
 */
export function expectedRows(chip: TodayChipKey | undefined, at: Date): number {
  const { hh } = cityParts(at);
  return chip === "late" || chip === "right_now" || (!chip && (hh >= 22 || hh < 5)) ? 9 : 8;
}

/** "87% match · Open now": only when the engine ranked the card; otherwise nothing, never a made-up number. */
export function matchLine(c: Pick<TodayCard, "match">): string | null {
  return c.match ? `${Math.round(c.match.score * 100)}% match · ${c.match.reason}` : null;
}

/** "Sold out · Checked 3 hours ago": the card's warnings and its last check. Always said, never dropped. */
export function careLine(c: Pick<TodayCard, "kind" | "flags" | "checkedAt">, now: Date): string {
  return [...flagBadges(c.flags).map((b) => b.text), checked(c.checkedAt, c.kind, now).text].join(" · ");
}

/** One ready meta line from real fields only. An event starts with its day and time. */
export function metaOf(c: TodayCard): string {
  const parts: (string | null)[] = [c.kind === "event" ? (c.startsAt ? startText(c.startsAt) : "Time not listed") : null, c.category === "other" ? null : c.category.replace(/_/g, " "), c.area, c.priceFromKes === null ? null : c.priceFromKes === 0 ? "Free" : `KSh ${c.priceFromKes.toLocaleString("en-US")}${c.kind === "place" ? " a head" : ""}`];
  return parts.filter((p): p is string => !!p).join(" · ");
}

/** "Fri 4 Dec, 8pm", in the city's time. */
function startText(iso: string): string {
  const day = dayOf(new Date(iso), DEFAULT_TZ);
  return `${dayText(day)}, ${formatClock(minutesOf(iso, day, DEFAULT_TZ))}`;
}
