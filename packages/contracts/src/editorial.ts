import { z } from "zod";
import { Uuid } from "./common";
import { PlaceCard } from "./places";
import type { RouteDef } from "./routes";

/**
 * The editorial lane (ps29, docs/product/24-editorial-lane.md): 10 to 20 places per area each month,
 * picked by a curator, each with a reason. `GET /editorial` gives the current month's published picks
 * for an area, in the curator's order. No published month gives an empty list: never filler, never
 * last month's picks. There is no paid slot.
 */

/** The launch city's time zone. The API uses the area's own city time zone; this is the fallback. */
export const EDITORIAL_TIME_ZONE = "Africa/Nairobi";

/** The calendar month `now` falls in, in `timeZone`, as "YYYY-MM-01". The month turns at local midnight. */
export function editorialMonth(now: Date, timeZone: string = EDITORIAL_TIME_ZONE): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit" }).formatToParts(now);
  return `${parts.find((p) => p.type === "year")?.value}-${parts.find((p) => p.type === "month")?.value}-01`;
}

export const EditorialQuery = z.strictObject({ areaId: Uuid });

export const EditorialPick = z.object({
  /** 1 is shown first. */
  position: z.number().int().positive(),
  /** The curator's line under the place, 10 to 200 characters. */
  reason: z.string(),
  place: PlaceCard,
});

export const EditorialResponse = z.object({
  areaId: Uuid,
  /** The month shown, "YYYY-MM-01", in the area's city time zone. */
  month: z.string().regex(/^\d{4}-\d{2}-01$/),
  items: z.array(EditorialPick),
});

const r = <const T extends RouteDef>(def: T): T => def;

export const editorialRoutes = {
  getEditorial: r({ method: "GET", path: "/editorial", access: "public", limit: "read", query: EditorialQuery,
    response: EditorialResponse, status: 200,
    summary: "This month's hand-picked places for an area, each with its reason. Empty when the month is not published." }),
} as const;
