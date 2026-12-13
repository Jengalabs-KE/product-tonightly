import { z } from "zod";
import { IsoDate, IsoTime, Uuid } from "./common";

/**
 * Area advisories (plan/17 T30, docs/product/25-area-advisory.md). Staff flag an area for one or more
 * days as "warn" or "hide". On those days (Nairobi time) suggestions leave a hidden area's places and
 * events out, and keep a warned area's with the staff message. The message is written by staff and
 * shown as written; no model ever writes it.
 */

export const ADVISORY_LEVELS = ["warn", "hide"] as const;
export const AdvisoryLevel = z.enum(ADVISORY_LEVELS);
export type AdvisoryLevel = z.infer<typeof AdvisoryLevel>;

/** What a person may see of one advisory: never who raised it. */
export const AreaAdvisory = z.object({
  id: Uuid,
  areaId: Uuid,
  areaName: z.string(),
  cityId: Uuid,
  level: AdvisoryLevel,
  /** Staff-written, 10 to 200 characters, shown as written. */
  message: z.string(),
  /** First and last day it applies, Nairobi time, both included. */
  firstDay: IsoDate,
  lastDay: IsoDate,
});
export type AreaAdvisory = z.infer<typeof AreaAdvisory>;

/** On a result that stays (a "warn" area): the line the card must show. */
export const AdvisoryNote = z.object({ id: Uuid, areaId: Uuid, level: AdvisoryLevel, message: z.string() });
export type AdvisoryNote = z.infer<typeof AdvisoryNote>;

export const AdvisoryListQuery = z.strictObject({
  cityId: Uuid.optional(),
  /** The outing's time; now when left out. */
  at: IsoTime.optional(),
});

export const AdvisoryList = z.object({
  /** The moment the list is for. */
  at: IsoTime,
  advisories: z.array(AreaAdvisory),
});
