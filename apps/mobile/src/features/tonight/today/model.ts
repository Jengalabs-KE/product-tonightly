/** Today rows on the phone: loading the one `GET /today` call and turning a card into words. No second ranking. */
import type { ResponseOf } from "@tonightly/contracts";
import type { HubSource, Where } from "../../explore/hub/feeds";

export type TodayData = ResponseOf<"getToday">;
export type TodayCard = TodayData["rows"][number]["cards"][number];
export type TodayChipKey = TodayData["chips"][number]["key"];

/** The device position is sent only as `device`; a picked area's centre only as `area` (the API drops the device one without consent). */
export async function loadToday(s: HubSource, where: Where, chip?: TodayChipKey, areaId?: string): Promise<TodayData> {
  const point = where.lat === undefined || where.lng === undefined ? {} : { lat: where.lat, lng: where.lng, pointFrom: where.pointFrom === "area" ? ("area" as const) : ("device" as const) };
  return s.api.call("getToday", { query: { city: "nairobi", ...point, ...(chip ? { chip } : {}), ...(areaId ? { areaId } : {}) } as never });
}

/** "87% match · Open now": only when the engine ranked the card; otherwise nothing, never a made-up number. */
export function matchLine(c: Pick<TodayCard, "match">): string | null {
  return c.match ? `${Math.round(c.match.score * 100)}% match · ${c.match.reason}` : null;
}

/** One ready meta line from real fields only. */
export function metaOf(c: TodayCard): string {
  const parts: (string | null)[] = [c.category === "other" ? null : c.category.replace(/_/g, " "), c.area, c.priceFromKes === null ? null : c.priceFromKes === 0 ? "Free" : `KSh ${c.priceFromKes.toLocaleString("en-US")}${c.kind === "place" ? " a head" : ""}`];
  return parts.filter((p): p is string => !!p).join(" · ");
}
