import { localDayKey, type CityTime } from "./agents";

/** The city's local day as YYYY-MM-DD (Nairobi is UTC+3 all year). */
export function localDay(now: Date, tz: CityTime): string {
  return localDayKey(now, tz);
}
