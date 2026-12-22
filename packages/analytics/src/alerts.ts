/**
 * One name per alert (docs/product/22, part 5, "One name per alert"; row pbp96).
 *
 * The alert service (`services/notify/src/catalogue.ts`) and the tracking plan grew their own names. This map
 * says, for every alert the catalogue can send, which name `alert_sent`, `alert_opened`, `alert_muted` and
 * `alert_unmuted` carry. A test reads the catalogue and fails when a catalogue alert has no tracked name here,
 * so a new alert cannot ship without one, and measures per type (open rate, mute rate) can always be joined.
 *
 * New alert types use the same name in both places. Only the old ones differ.
 */
import type { AlertType } from "./plan.js";

/** Catalogue type → tracked name. */
export const ALERT_NAME_MAP = {
  thursday_plan: "thursday_plan",
  favourite_place_event: "new_event_favourite",
  new_near_you: "new_opening_nearby",
  opening_soon: "opening_soon",
  // A plan message in the catalogue (`base: "plan"`), but doc 22 lists it with the alerts and it was tracked as one.
  review_nudge: "review_nudge",
  group_memory: "group_memory",
  win_back: "win_back",
  // `price_drop` means something else, so the offer alert gets its own name.
  deal_alert: "deal_alert",
  // The new types: the same name in the catalogue and here.
  watch_match: "watch_match",
  taste_match: "taste_match",
  saved_trending: "saved_trending",
  take_counted: "take_counted",
  freed_up: "freed_up",
} as const satisfies Record<string, AlertType>;

export type CatalogueAlertType = keyof typeof ALERT_NAME_MAP;

/** The tracked name for a catalogue type, or `undefined` when the type is not an alert (plan messages and the like). */
export function trackedAlertName(catalogueType: string): AlertType | undefined {
  return Object.hasOwn(ALERT_NAME_MAP, catalogueType) ? ALERT_NAME_MAP[catalogueType as CatalogueAlertType] : undefined;
}
