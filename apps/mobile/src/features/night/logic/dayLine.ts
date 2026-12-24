/** The day above the night's title, by the same rule as every other page (`nightWord`). */
import { cityParts, nightOf, nightWord } from "../../explore/hub/time";
import { dayText } from "../../plan/logic/time";

export function overlineDay(planDate: string, now: Date, tz?: string): string {
  if (planDate !== nightOf(now, tz)) return dayText(planDate);
  // "Today" in the daytime; before 5am the night in progress is "Tonight", with its date.
  return nightWord(planDate, now, tz, cityParts(now, tz).hh < 5 ? "Tonight" : "Today")!;
}
