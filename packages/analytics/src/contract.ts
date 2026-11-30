/**
 * The wire shape between the apps and the API for tracked events.
 *
 * `packages/contracts` (B09) is not on `main` yet, so this follows plan/01 (section 3.6: every
 * screen calls `track()`, events land in `events_raw` through the API) and is written to be moved
 * there unchanged: B09 re-exports these types from `packages/contracts` and adds the one route line
 * `POST /v1/events` → `select private.track_events(<signed-in user or null>, <events>)`.
 *
 * The client never sends who it is. The API takes the account from the session (or none for a
 * signed-out visitor) and the database swaps it for the pseudonymous ID.
 */
import type { EventName } from "./plan.js";

export const TRACK_PATH = "/v1/events";
/** Most events in one request. The database refuses a bigger batch whole. */
export const MAX_BATCH = 50;

export type Platform = "ios" | "android" | "web" | "whatsapp";
export type PropValue = boolean | number | string;

/** One event as sent. Field names match `events_raw` columns. */
export interface TrackedEvent {
  /** Random UUID made on the device. A retry with the same ID and time is stored once. */
  id: string;
  name: EventName;
  /** ISO 8601 time on the device. More than 7 days old or 1 day ahead is refused. */
  occurred_at: string;
  session_id?: string;
  platform: Platform;
  app_version?: string;
  city_id?: string;
  /** Area level only. There is no field for a point. */
  area_id?: string;
  /** One of `SCREENS` in plan.ts, such as `plan/vote`; never a path with IDs or text in it. */
  screen?: string;
  place_id?: string;
  event_id?: string;
  plan_id?: string;
  properties: Record<string, PropValue>;
}

export interface TrackBatchRequest {
  events: TrackedEvent[];
}

/** What the database answers. `reasons` counts refusals by code (see `RejectReason`). */
export interface TrackBatchResponse {
  accepted: number;
  duplicates: number;
  rejected: number;
  reasons: Partial<Record<RejectReason, number>>;
}

export type RejectReason =
  | "bad_shape"
  | "bad_id"
  | "unknown_event"
  | "server_only"
  | "bad_time"
  | "too_old"
  | "in_future"
  | "bad_platform"
  | "bad_field"
  | "unknown_property"
  | "bad_property"
  | "missing_property";
