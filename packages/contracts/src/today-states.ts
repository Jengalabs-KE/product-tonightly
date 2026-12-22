// PF21: the four data states of Today (U1 `today-stale`, `today-paused`, `today-error`, `today-empty`),
// decided once for web and phone from what GET /today really sent. A state is claimed only from data
// that carries its source and time; with none, nothing extra is said.

import { atWords, clock, isTrendStale } from "./data-rules";
import type { TodayResponse, TodayRow } from "./discovery";

/** Rows whose cards and counts come from the hourly trend run. */
export const TODAY_TREND_ROWS: ReadonlyArray<TodayRow["key"]> = ["trending_near", "social", "new_rising"];
/** Rows that are the person's own saves and visits: they say nothing about an area. */
const OWN_ROWS: ReadonlyArray<TodayRow["key"]> = ["visited", "want_to_go"];
/** A picked area with fewer distinct places and events than this counts as quiet. */
export const QUIET_AREA_CARDS = 3;

export const TRENDS_SOURCE_WORDS = "activity on Plansy and public mentions";

export type TodayTrendsState =
  | { state: "none" }
  | { state: "fresh"; rowKey: TodayRow["key"]; line: string }
  | { state: "stale"; rowKey: TodayRow["key"]; line: string; tag: string }
  | { state: "paused"; rowKey: TodayRow["key"]; title: string; body: string; action: string };

export type TodayStates = {
  /** Something did not load: said once, with the time of what is on screen. */
  errorBanner: string | null;
  trends: TodayTrendsState;
  quiet: { title: string; body: string; action: string } | null;
  /** The rows to draw: in a quiet area the empty ones are left out; paused trend rows are left out. */
  rows: TodayRow[];
};

export const failedRowTitle = (row: Pick<TodayRow, "key" | "title">): string => `${row.key === "whats_on" ? "Events" : row.title} didn't load.`;

function ago(from: string, now: Date): string {
  const hours = Math.floor((now.getTime() - Date.parse(from)) / 3_600_000);
  if (hours < 24) return `${hours} hours ago`;
  const days = Math.floor(hours / 24);
  return days === 1 ? "1 day ago" : `${days} days ago`;
}

function trendsState(data: TodayResponse, now: Date): TodayTrendsState {
  const t = data.trends;
  if (!t) return { state: "none" };
  const trendRows = data.rows.filter((r) => TODAY_TREND_ROWS.includes(r.key));
  const first = trendRows[0];
  if (!first) return { state: "none" };
  if (t.paused) {
    return { state: "paused", rowKey: first.key, title: "Trends are paused", body: "Trend counts are switched off for now. Places and events still show.", action: "See places instead" };
  }
  const withCards = trendRows.find((r) => r.cards.length > 0);
  if (!withCards || !t.countedAt) return { state: "none" };
  if (isTrendStale(t.countedAt, now)) {
    return {
      state: "stale",
      rowKey: withCards.key,
      line: `Counts from ${atWords(t.countedAt, now)}. Trends refresh every hour. From ${TRENDS_SOURCE_WORDS}.`,
      tag: `Counts from ${ago(t.countedAt, now)}`,
    };
  }
  const day = atWords(t.countedAt, now);
  return { state: "fresh", rowKey: withCards.key, line: `Counted ${day === clock(t.countedAt) ? "today at " : ""}${day} from ${TRENDS_SOURCE_WORDS}.` };
}

export function buildTodayStates(input: {
  data: TodayResponse;
  now: Date;
  /** The picked area's name; null or missing for the whole city, where each empty row keeps its own line. */
  areaName?: string | null;
  /** The phone picks a point, not a boundary: say "near Karen", not "in Karen". */
  near?: boolean;
  /** The last refresh failed and `data` is what was already on screen. */
  refreshFailed?: boolean;
}): TodayStates {
  const { data, now, areaName } = input;
  const failed = data.rows.filter((r) => r.failed);
  const at = atWords(data.at, now);
  const errorBanner = input.refreshFailed
    ? `We couldn't refresh. What you see is from ${at}.`
    : !failed.length
      ? null
      : failed.length === data.rows.length
        ? "Today's rows didn't load."
        : `Some rows didn't load. What you see is from ${at}.`;
  const trends = trendsState(data, now);

  const publicRows = data.rows.filter((r) => !OWN_ROWS.includes(r.key));
  const listed = new Set(publicRows.flatMap((r) => r.cards.map((c) => `${c.kind}:${c.id}`))).size;
  // A row that did not load is not an empty one: never call an area quiet then.
  const quiet = !areaName || !publicRows.length || failed.length || input.refreshFailed || listed >= QUIET_AREA_CARDS
    ? null
    : {
        title: `Not much listed ${input.near ? "near" : "in"} ${areaName} for this time`,
        body: `This is what our listings held at ${at}.`,
        action: input.near ? "Explore places" : "Show all of Nairobi",
      };
  const rows = data.rows.filter((r) => !(trends.state === "paused" && TODAY_TREND_ROWS.includes(r.key)) && !(quiet && !r.cards.length));
  return { errorBanner, trends, quiet, rows };
}
