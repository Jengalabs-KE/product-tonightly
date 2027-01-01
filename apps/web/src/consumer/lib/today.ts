// What Today draws from the reply of GET /today: every row on the chosen day, and an event once on the page.
import { failedRowTitle, type ResponseOf } from "@tonightly/contracts";
import { cityParts, clock } from "./format";
import { WINDOW_SETTINGS, cityDay, windowRange, type WindowRange } from "./windows";
import { wallToIso } from "./time";

export type TodayData = ResponseOf<"getToday">;
export type TodayCardData = TodayData["rows"][number]["cards"][number];
type Chip = TodayData["chip"];

/**
 * The hours a day chip stands for. "Tonight", "Late night" and "right now" keep the whole city day in progress: the
 * server lists what is still to come today under them, an afternoon market included, and its card says "Today".
 *
 * "Tomorrow" and "This weekend" follow the server, whose day turns at midnight, not at 5am: at 1:30am on Saturday its
 * tomorrow is Sunday, and at 1am on Monday its weekend is the coming one. The night still ends at 5am.
 *
 * Between midnight and 5am "Tomorrow" starts at 5am of the coming day, so that day's events in "Our picks" are under
 * a button too.
 */
export function chipRange(chip: Chip, at: Date): WindowRange {
  const { timeZone, dayStartHour } = WINDOW_SETTINGS;
  if (chip !== "tomorrow" && chip !== "weekend") return windowRange("day", at, { date: cityDay(at) });
  const small = cityParts(at, timeZone).hh < dayStartHour;
  // The same date by the server's day: between midnight and 5am, the morning that comes.
  const morning = small ? new Date(wallToIso(cityDay(at, 1), dayStartHour * 60, timeZone)) : at;
  const date = cityDay(morning, 1);
  const range = chip === "tomorrow" ? windowRange("day", at, { date }) : windowRange("weekend", morning);
  if (!small) return range;
  // After midnight nothing else on the page holds the coming day, or the first hours of a weekend that is on.
  if (chip === "tomorrow") return { ...range, from: morning.toISOString() };
  return Date.parse(range.from) > morning.getTime() ? range : { ...range, from: at.toISOString() };
}

/** The row's events that start on the chosen day. A place has no day of its own and stays, and so does an event with no time listed. */
export function onTheDay(c: Pick<TodayCardData, "kind" | "startsAt">, range: WindowRange): boolean {
  if (c.kind !== "event" || !c.startsAt) return true;
  const at = Date.parse(c.startsAt);
  return at >= Date.parse(range.from) && at < Date.parse(range.to);
}

/** The reply with each row on the chosen day, and each event only in the first row that holds it. The day is the one the server answered for. */
export function forTheDay(data: TodayData): TodayData {
  const range = chipRange(data.chip, new Date(data.at));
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

/** The events sent that the chosen day leaves out, each once. The page names them, so none goes without a word. */
export function leftOut(sent: TodayData, drawn: TodayData): TodayCardData[] {
  const seen = new Set(drawn.rows.flatMap((r) => r.cards.map((c) => c.id)));
  return sent.rows.flatMap((r) => r.cards).filter((c) => {
    if (c.kind !== "event" || seen.has(c.id)) return false;
    seen.add(c.id);
    return true;
  });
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

/** Said once, above the rows, with the name of each row that did not load. With none left the page says it did not load. */
export function failedLine(data: TodayData, banner: string): string {
  const failed = data.rows.filter((r) => r.failed);
  const names = failed.map((r) => failedRowTitle(r).replace(" didn't load.", ""));
  const last = names.pop();
  return last ? banner.replace("Some rows didn't load.", `${names.length ? `${names.join(", ")} and ` : ""}${last} didn't load.`) : banner;
}

/** Nothing at all to draw for the day. With events sent for other days it is not quiet here, and the page says so. */
export function quietWords(chip: Chip, otherDays = false): { title: string; body: string; action: string } {
  const when = chip === "tomorrow" ? "tomorrow" : chip === "weekend" ? "this weekend" : "right now";
  if (otherDays) return { title: `Nothing listed for ${when === "right now" ? "tonight" : when}.`, body: "The events at other times are named above. You can also ask Tilly.", action: "Ask Tilly" };
  return { title: `Quiet around here ${when}.`, body: "Try another area or ask Tilly.", action: "Ask Tilly" };
}
