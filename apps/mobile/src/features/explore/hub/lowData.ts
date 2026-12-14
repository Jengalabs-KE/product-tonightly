/**
 * Low-data mode (A18). There is one switch, one key and one reader: Settings writes it and every
 * screen (Today, Explore, place, event, Takes) reads it through `useLowData` from
 * `features/settings/lowData`. This file only re-exports it so the hub's imports keep working.
 */
export { LOW_DATA_KEY, useLowData } from "../../settings/lowData";
