import { z } from "zod";
import { IsoDate, IsoTime, Uuid } from "./common";

/**
 * "I decide" (plan/25): one person asks the group about one place. Friends say yes or no, or suggest
 * another time, another listed place, or something in their own words. The organiser decides; nobody votes. It is a group-loop Plan
 * in Simple mode with one place and a marker in its settings, not a second kind of plan.
 *
 * The words that leave Plansy (the message, the link preview) are here, so the web page, the picture
 * and later the phone app say the same thing. Plansy cannot post into a chat: the person sends it.
 */

export const IDECIDE_WALLPAPERS = ["morning-coffee", "daytime-food", "dusk-rooftop", "night-dinner", "night-out", "outdoors"] as const;
export const IDecideWallpaper = z.enum(IDECIDE_WALLPAPERS);
export type IDecideWallpaper = z.infer<typeof IDecideWallpaper>;

/** asking: answers are coming in. on: the organiser said "It's on". off: called off. over: its time has passed. */
export const IDecidePhase = z.enum(["asking", "on", "off", "over"]);
export type IDecidePhase = z.infer<typeof IDecidePhase>;

/** What the organiser changed last, after people may have answered. */
export const IDecideChange = z.enum(["time", "place"]);
export type IDecideChange = z.infer<typeof IDecideChange>;

const Count = z.number().int().min(0);

/** The question, as anyone with the link may see it. `name` is null when the place is no longer listed. */
export const IDecideFacts = z.strictObject({
  phase: IDecidePhase,
  /** The plan's version. Goes up with every change; a change must carry the one it was made on. */
  rev: Count,
  place: z.strictObject({ name: z.string().nullable(), area: z.string().nullable(), kind: z.enum(["place", "event"]) }),
  start: IsoTime,
  end: IsoTime,
  /** The plan's city time zone: every time is read in it. */
  timeZone: z.string(),
  /** An event sets its own time, so it cannot be changed. */
  timeFixed: z.boolean(),
  wallpaper: IDecideWallpaper,
  /** People who said yes to the question as it stands now, the organiser included. */
  inCount: Count,
  /** People who said yes before the last change and have not answered since. */
  inBeforeChange: Count,
  changed: IDecideChange.nullable(),
  /** The place is closed for all or part of the plan's time, by the hours we hold. Left out when it is open or not known. */
  closed: z.enum(["all", "part"]).optional(),
  /** The event behind the plan was called off. Sent only while the plan is still ahead; left out otherwise. */
  calledOff: z.boolean().optional(),
});
export type IDecideFacts = z.infer<typeof IDecideFacts>;

/** A guest's suggestion of a time or a listed place. What they type themselves is never here: see "In your own words". */
export const IDecideSuggestion = z.strictObject({
  id: Uuid,
  /** The guest's first name, "Guest" when they gave none. */
  by: z.string(),
  start: IsoTime.nullable(),
  placeName: z.string().nullable(),
});
export type IDecideSuggestion = z.infer<typeof IDecideSuggestion>;

/** The block on `plan.loop` for members. Names of people and suggestions are the organiser's alone. */
export const IDecideView = IDecideFacts.extend({
  showName: z.boolean(),
  people: z
    .array(
      z.strictObject({
        name: z.string(),
        state: z.enum(["invited", "in", "out"]),
        you: z.boolean(),
        /** They answered before the last change, and not since. */
        beforeChange: z.boolean(),
      }),
    )
    .nullable(),
  suggestions: z.array(IDecideSuggestion).nullable(),
});
export type IDecideView = z.infer<typeof IDecideView>;

// In your own words -------------------------------------------------------------------------------

/** The longest typed suggestion, in characters as `wordCount` counts them. The database checks the same. */
export const GUEST_WORDS_MAX = 140;
/** Typed suggestions per guest per plan, replaced and deleted ones included. The database checks the same. */
export const GUEST_WORDS_PER_PLAN = 5;
/**
 * Typed suggestions on one plan by all its guests together, those of guests who have gone included. It
 * holds when someone deletes their data and joins again. The one place it is set.
 */
export const GUEST_WORDS_ALL_GUESTS = 40;
/** Days after the plan's date on which a typed suggestion is deleted (private.retention_sweep). */
export const GUEST_WORDS_KEEP_DAYS = 30;
/** Years a report is kept, with its copy of the words: the rule for every report (private.retention_sweep). */
export const REPORT_KEEP_YEARS = 3;

const LINE_BREAKS = /[\t\n\v\f\r\u0085\u2028\u2029]+/g;
/** Control, format (direction marks, zero-width) and other characters that show nothing. The emoji selector U+FE0F stays. */
const UNSEEN = /[\p{Cc}\p{Cf}\p{Cs}\p{Co}]|\u034F|\u115F|\u1160|\u17B4|\u17B5|\u2800|\u3164|\uFFA0|[\uFE00-\uFE0E]|[\u{E0100}-\u{E01EF}]/gu;
/** Marks piled on one letter, which would run over the lines around it. */
const PILED = /(\p{M}{4})\p{M}+/gu;

/** What is kept of typed words: one line of characters that can be seen. The page and the API both use this. */
export function tidyWords(raw: string): string {
  const s = raw.replace(LINE_BREAKS, " ").replace(UNSEEN, "").normalize("NFC").replace(PILED, "$1").replace(/\s+/g, " ").trim();
  return /[\p{L}\p{N}\p{P}\p{S}]/u.test(s) ? s : "";
}
/** Characters, not UTF-16 units: an emoji is one, as in the database (char_length). */
export const wordCount = (tidied: string): number => [...tidied].length;

/** POST /guest/plans/:linkCode/words. The API tidies it, then checks the length, and says why in words. */
export const GuestWordsBody = z.strictObject({ text: z.string().max(2000) });

/** A guest's typed suggestion, as the organiser alone sees it. */
export const IDecideWords = z.strictObject({
  id: Uuid,
  /** The guest's first name, "Guest" when they gave none. */
  by: z.string(),
  /** Plain text. Show it as text: no links, no formatting. */
  text: z.string(),
  /** The organiser put it out of sight. */
  hidden: z.boolean(),
});
export type IDecideWords = z.infer<typeof IDecideWords>;
export const IDecideWordsList = z.strictObject({ words: z.array(IDecideWords) });
export const HideWordsBody = z.strictObject({ hidden: z.boolean() });

/** The app's own report reasons (apps/api takes/contract `ReportReason`) that fit one typed line. */
export const WORDS_REPORT_REASONS = [
  { key: "hate", label: "Hate or bullying" },
  { key: "threat", label: "Threats" },
  { key: "sexual", label: "Sexual content" },
  { key: "personal_data", label: "Shares a phone number or private details" },
  { key: "safety", label: "Someone's safety" },
  { key: "illegal", label: "Something illegal" },
  { key: "spam", label: "Spam" },
  { key: "other", label: "Something else" },
] as const;
export const ReportWordsBody = z.strictObject({ reason: z.enum(WORDS_REPORT_REASONS.map((r) => r.key)) });

/** The block on the guest card. */
export const GuestIDecide = IDecideFacts.extend({
  /** Where it is, once it is on: only for a guest who said yes. */
  where: z.strictObject({ address: z.string().nullable(), lat: z.number().nullable(), lng: z.number().nullable() }).optional(),
  /** The guest answered before the last change: ask again. */
  askAgain: z.boolean(),
  /** No room for another yes. */
  full: z.boolean(),
  mySuggestion: IDecideSuggestion.nullable(),
  /** "In your own words". Left out by an API without it. Only ever this guest's own text. */
  words: z
    .strictObject({
      /** This plan takes a typed suggestion now: it is asking, someone decides it, and its guests have not typed all it takes. */
      open: z.boolean(),
      /** How many more this guest may type on this plan: what is left of their own, or of the plan's if that is less. */
      left: z.number().int().min(0).max(GUEST_WORDS_PER_PLAN),
      mine: z.string().nullable(),
    })
    .optional(),
});
export type GuestIDecide = z.infer<typeof GuestIDecide>;

/** A day and a clock time, read in the plan's city. The API turns it into an instant. */
export const LocalTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "a time like 19:00");
export const IDecideWhen = z.strictObject({ day: IsoDate, time: LocalTime });
export type IDecideWhen = z.infer<typeof IDecideWhen>;

const oneTarget = (b: { placeId?: string; eventId?: string }) => (b.placeId === undefined) !== (b.eventId === undefined);

/** POST /plans/i-decide. An event brings its own time; `when` is for a place, or an event that runs for days. */
export const CreateIDecideBody = z
  .strictObject({
    placeId: Uuid.optional(),
    eventId: Uuid.optional(),
    when: IDecideWhen.optional(),
    /** The organiser agrees to show their first name on the link. */
    showName: z.boolean(),
  })
  .refine(oneTarget, "Send one of placeId or eventId.")
  .refine((b) => b.placeId === undefined || b.when !== undefined, { message: "say the day and the time", path: ["when"] });

export const IDecideRevBody = z.strictObject({ rev: Count });
export const IDecideTimeBody = z.strictObject({ rev: Count, when: IDecideWhen });
export const IDecidePlaceBody = z.strictObject({ rev: Count, placeId: Uuid });
/** POST /guest/plans/:linkCode/suggest: one or the other. A new one replaces the guest's last. */
export const GuestSuggestBody = z
  .strictObject({ when: IDecideWhen.optional(), placeId: Uuid.optional() })
  .refine((b) => (b.when === undefined) !== (b.placeId === undefined), "Send a time or a place.");

/** How long after the start an I decide plan is taken to last, when nothing says. */
export const IDECIDE_LENGTH_HOURS = 3;

// The switch --------------------------------------------------------------------------------------

/**
 * I_DECIDE: "on" or "off". Not set: on everywhere but production. Any other value is off, so a typo
 * never turns it on. It gates new asks and the buttons; links already sent keep working.
 */
export function iDecideOn(env: Record<string, string | undefined>): boolean {
  const v = (env.I_DECIDE ?? "").trim();
  if (v !== "") return v === "on";
  // A built site that was never told where it runs counts as production.
  return (env.TONIGHTLY_ENV || (env.NODE_ENV === "production" ? "production" : "local")) !== "production";
}

/**
 * I_DECIDE_WORDS: "on" or "off", for typed suggestions alone. The same rule as I_DECIDE, and never on
 * without it. Off: no new words. Words already sent can still be read, hidden, removed, reported and deleted.
 */
export function iDecideWordsOn(env: Record<string, string | undefined>): boolean {
  if (!iDecideOn(env)) return false;
  const v = (env.I_DECIDE_WORDS ?? "").trim();
  return v !== "" ? v === "on" : iDecideOn({ ...env, I_DECIDE: "" });
}

// The wallpaper -----------------------------------------------------------------------------------

/** The hour (0 to 23) on the city's clock. */
export function hourIn(iso: string, timeZone: string): number {
  const h = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", hourCycle: "h23" }).formatToParts(new Date(iso)).find((p) => p.type === "hour");
  return Number(h?.value ?? 0) % 24;
}

/** One of six drawings, by the kind of place and the time of day. Never a picture of the venue. */
export function wallpaperFor(a: { kind: "place" | "event"; category: string | null; subcategory?: string | null; hour: number }): IDecideWallpaper {
  const { hour: h } = a;
  const day = h >= 5 && h < 17;
  const c = a.category ?? "";
  if (/rooftop/i.test(a.subcategory ?? "") && h >= 16 && h < 22) return "dusk-rooftop";
  if (a.kind === "event" || c === "nightlife" || c === "events") return day ? "outdoors" : "night-out";
  if (c === "culture" || c === "getaways" || c === "family" || c === "wellness") return h >= 5 && h < 19 ? "outdoors" : "night-out";
  if (c === "drinks" && !day) return h >= 17 && h < 21 ? "dusk-rooftop" : "night-out";
  if (h >= 5 && h < 11) return "morning-coffee";
  if (h >= 11 && h < 17) return "daytime-food";
  if (h >= 17 && h < 19) return "dusk-rooftop";
  return "night-dinner";
}

// The words ---------------------------------------------------------------------------------------

/** "Test Kitchen is closed at that time, by the hours we have." Null when it is open or not known. */
export function iDecideClosedLine(f: Pick<IDecideFacts, "closed" | "place">): string | null {
  if (!f.closed) return null;
  return `${f.place.name ?? "This place"} is closed ${f.closed === "all" ? "at that time" : "for part of that time"}, by the hours we have.`;
}

/** "7pm", "7:30pm", "12am", on the city's clock. */
export function clockIn(iso: string, timeZone: string): string {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", minute: "2-digit", hour12: true }).formatToParts(new Date(iso)).map((x) => [x.type, x.value]),
  );
  return `${p.hour}${p.minute === "00" ? "" : `:${p.minute}`}${(p.dayPeriod ?? "").toLowerCase()}`;
}

/** "Fri 25 Dec". The date, never "tonight": a chat is read later. */
export function dayIn(iso: string, timeZone: string): string {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone, weekday: "short", day: "numeric", month: "short" }).formatToParts(new Date(iso)).map((x) => [x.type, x.value]),
  );
  return `${p.weekday} ${p.day} ${(p.month ?? "").slice(0, 3)}`;
}

/** "2026-12-25" and "19:00", for the date and time boxes. */
export function whenIn(iso: string, timeZone: string): IDecideWhen {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date(iso)).map((x) => [x.type, x.value]),
  );
  return { day: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}

type Said = Pick<IDecideFacts, "phase" | "place" | "start" | "timeZone" | "inCount" | "changed" | "calledOff">;

/** "1 is in", "5 are in". */
export const inWords = (n: number): string => `${n} ${n === 1 ? "is" : "are"} in`;

const placeOr = (f: Said, other: string) => f.place.name?.replace(/\s+/g, " ").trim() || other;

/** The headline of the page and the picture. `place` can be a shortened name. */
export function iDecideHeadline(f: Said, place?: string): string {
  const at = clockIn(f.start, f.timeZone);
  const name = place ?? f.place.name?.replace(/\s+/g, " ").trim();
  if (f.calledOff) return name ? `This event was called off: ${name} at ${at}` : `This event was called off: the ${at} plan`;
  switch (f.phase) {
    case "asking":
      return name ? `Who wants to go to ${name} at ${at}?` : `Who wants to go out at ${at}?`;
    case "on":
      return name ? `It's on: ${name} at ${at}` : `It's on at ${at}`;
    case "off":
      return name ? `It's off: ${name} at ${at}` : `It's off: the ${at} plan`;
    case "over":
      return name ? `${name} at ${at}: this one is over` : "This one is over";
  }
}

/** The message the organiser sends, link last. `how` says what has just happened. */
export function iDecideMessage(f: Said, url: string, how: "ask" | "on" | "changed" | "off" | "back"): string {
  const name = placeOr(f, "our plan");
  const day = dayIn(f.start, f.timeZone);
  const at = clockIn(f.start, f.timeZone);
  // A count of one is only the organiser, and says nothing worth sending.
  const count = f.inCount > 1 ? ` ${inWords(f.inCount)}.` : "";
  // Whatever just happened to the plan, an event that is not happening is the news.
  if (f.calledOff && how !== "off") return `This event was called off: ${name}, ${day}, ${at}. ${url}`;
  switch (how) {
    case "ask":
      return `${f.place.name ? `Who wants to go to ${name}` : "Who wants to go out"}, ${day} at ${at}? Say yes, no, or suggest something: ${url}`;
    case "on":
      return `It's on: ${name}, ${day}, ${at}.${count} ${url}`;
    case "changed":
      return `${f.changed === "place" ? "New place" : "New time"}: ${name}, ${day}, ${at}. Can you make it? ${url}`;
    case "off":
      return `It's off: ${name}, ${day}, ${at}. ${url}`;
    case "back":
      return f.phase === "on" ? `It's back on: ${name}, ${day}, ${at}.${count} ${url}` : `Asking again: ${name}, ${day}, ${at}. Can you make it? ${url}`;
  }
}

/** The link in a message. The first ask has the plain link; an update has its own, so the chat draws a new picture. */
export const iDecidePath = (linkCode: string, rev?: number): string =>
  `/p/${encodeURIComponent(linkCode)}${rev === undefined ? "" : `/u/${rev}`}`;
