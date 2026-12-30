// The rules of a plan kept in this browser, without the schema library, for the pages that list kept plans.
// In @tonightly/contracts (kept-plans.ts) they stand beside the schemas, so taking one of them brings every plan
// schema and the checking library into the first load: about 40 KB of the first-screen budget (apps/web/scripts).
// These are copies. lightKept.test.ts holds them to the originals: what the schema refuses, this refuses.
// Change the original first.
import type { KeptPlan } from "@tonightly/contracts";

export const KEPT_PLANS_MAX = 5;

export const OCCASIONS: readonly KeptPlan["occasion"][] = [
  "breakfast", "brunch", "lunch", "dinner", "munchies", "drinks", "coffee", "night_out", "event", "party", "date", "birthday", "team_outing",
];
export const MODES: readonly KeptPlan["mode"][] = ["simple", "open"];

const DAY = "(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|02-(?:0[1-9]|1\\d|2[0-8])))";
const DATE = new RegExp(`^${DAY}$`);
const TIME = new RegExp(`^${DAY}T(?:[01]\\d|2[0-3]):[0-5]\\d:[0-5]\\d(?:\\.\\d+)?(?:Z|[+-](?:[01]\\d|2[0-3]):[0-5]\\d)$`);
const UUID = /^(?:[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|0{8}-0{4}-0{4}-0{4}-0{12}|f{8}-f{4}-f{4}-f{4}-f{12})$/;
const ID = /^[A-Za-z0-9-]{4,40}$/;

type Fields = Record<string, unknown>;
const matches = (re: RegExp, x: unknown): x is string => typeof x === "string" && re.test(x);
/** In whole characters, as the schema counts: an emoji is one. */
const upTo80 = (x: unknown): x is string => typeof x === "string" && [...x].length <= 80;
/** An object with no field but these. */
const only = (x: unknown, fields: readonly string[]): x is Fields =>
  typeof x === "object" && x !== null && !Array.isArray(x) && Object.keys(x).every((k) => fields.includes(k));

const TARGETS = ["placeId", "eventId", "activityId"] as const;
/** Exactly one of a place, an event or a thing to do. */
const isCard = (x: unknown): x is KeptPlan["cards"][number] =>
  only(x, TARGETS) && TARGETS.every((k) => x[k] === undefined || matches(UUID, x[k])) && TARGETS.filter((k) => x[k]).length === 1;

const isWindow = (x: unknown): x is KeptPlan["window"] =>
  only(x, ["start", "end"]) && matches(TIME, x.start) && matches(TIME, x.end) && Date.parse(x.end) > Date.parse(x.start);

const FIELDS = ["id", "title", "targetName", "occasion", "mode", "tillyPicks", "planDate", "window", "cards", "savedAt", "sentAt"];

export function parseKeptPlan(x: unknown): KeptPlan | null {
  if (!only(x, FIELDS)) return null;
  const title = typeof x.title === "string" ? x.title.trim() : x.title;
  const ok =
    matches(ID, x.id) &&
    (title === undefined || (upTo80(title) && title !== "")) &&
    (x.targetName === undefined || upTo80(x.targetName)) &&
    OCCASIONS.includes(x.occasion as KeptPlan["occasion"]) &&
    MODES.includes(x.mode as KeptPlan["mode"]) &&
    typeof x.tillyPicks === "boolean" &&
    matches(DATE, x.planDate) &&
    isWindow(x.window) &&
    Array.isArray(x.cards) && x.cards.length <= 3 && x.cards.every(isCard) &&
    matches(TIME, x.savedAt) &&
    (x.sentAt === undefined || matches(TIME, x.sentAt));
  return ok ? ({ ...x, ...(title === undefined ? {} : { title }) } as unknown as KeptPlan) : null;
}

export function keptPlanTitle(p: Pick<KeptPlan, "title" | "targetName">, occasionWord: string): string {
  return p.title ?? (p.targetName ? `Plan with ${p.targetName}` : occasionWord);
}

export function keptPlanPassed(p: Pick<KeptPlan, "window">, now: Date): boolean {
  return Date.parse(p.window.start) <= now.getTime();
}
