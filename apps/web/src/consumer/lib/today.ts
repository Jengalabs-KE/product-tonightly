// What Today draws from the reply of GET /today: every row on the chosen day, and an event once on the page.
import { failedRowTitle, type ResponseOf } from "@tonightly/contracts";
import { clock } from "./format";
import { cityDay, windowRange, type WindowRange } from "./windows";

export type TodayData = ResponseOf<"getToday">;
export type TodayCardData = TodayData["rows"][number]["cards"][number];
type Chip = TodayData["chip"];

/**
 * The hours a day chip stands for. "Tonight", "Late night" and "right now" keep the whole city day in progress: the
 * server lists what is still to come today under them, an afternoon market included, and its card says "Today".
 */
export function chipRange(chip: Chip, now: Date): WindowRange {
  if (chip === "weekend") return windowRange("weekend", now);
  return windowRange("day", now, { date: cityDay(now, chip === "tomorrow" ? 1 : 0) });
}

/** The row's events that start on the chosen day. A place has no day of its own and stays. */
export function onTheDay(c: Pick<TodayCardData, "kind" | "startsAt">, range: WindowRange): boolean {
  if (c.kind !== "event") return true;
  const at = c.startsAt ? Date.parse(c.startsAt) : NaN;
  return at >= Date.parse(range.from) && at < Date.parse(range.to);
}

/** The reply with each row on the chosen day, and each event only in the first row that holds it. */
export function forTheDay(data: TodayData, now: Date): TodayData {
  const range = chipRange(data.chip, now);
  const seen = new Set<string>();
  return {
    ...data,
    rows: data.rows.map((row) => ({
      ...row,
      cards: row.cards.filter((c) => {
        if (c.kind !== "event") return true;
        if (seen.has(c.id) || !onTheDay(c, range)) return false;
        seen.add(c.id);
        return true;
      }),
    })),
  };
}

const TIME = /\b([01]\d|2[0-3]):([0-5]\d)\b/g;
/** "usually open at 18:30" → "usually open at 6:30pm": one clock style on the page. */
export const pageClock = (words: string): string => words.replace(TIME, (_, hh: string, mm: string) => clock(Date.UTC(2026, 0, 1, Number(hh), Number(mm)), "UTC"));

/**
 * What the engine's reason adds to a card. The area, the start and the price are on the card already, so they are not
 * said twice; what is left ("2 friends saved it", "near you") is kept. Undefined when nothing is left.
 */
export function reasonLeft(c: Pick<TodayCardData, "match" | "area" | "category">): string | undefined {
  const left = (c.match?.reason ?? "").split(" · ").filter((bit) => {
    const b = bit.trim();
    return b && b !== c.area && b !== `in ${c.area}` && b !== c.category && b !== "free" && !/^starts \d/.test(b) && !/^(about|from) [A-Z]/.test(b);
  });
  if (!left.length) return undefined;
  const words = pageClock(left.join(" · "));
  return words[0]!.toUpperCase() + words.slice(1);
}

/** Said once, above the rows. One row down is named; more are "some rows"; with none left the page says it did not load. */
export function failedLine(data: TodayData, banner: string): string {
  const failed = data.rows.filter((r) => r.failed);
  return failed.length === 1 && data.rows.length > 1 ? banner.replace("Some rows didn't load.", failedRowTitle(failed[0]!)) : banner;
}

/** Nothing at all to draw for the day. */
export function quietWords(chip: Chip): { title: string; body: string; action: string } {
  const when = chip === "tomorrow" ? "tomorrow" : chip === "weekend" ? "this weekend" : "right now";
  return { title: `Quiet around here ${when}.`, body: "Try another area or ask Tilly.", action: "Ask Tilly" };
}
