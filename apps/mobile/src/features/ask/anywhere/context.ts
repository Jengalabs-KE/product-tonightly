/**
 * Tilly anywhere: what Tilly knows about the screen you are on, and the three questions it offers there.
 * Plain code, no model. A screen gives a name or a plan title it already has; nothing here reads a person.
 */
import type { AskRequest } from "../model/contract";

/** The screens that carry the Tilly button. Today and Explore have the Tilly bar instead. */
export type TillyScreen = "place" | "event" | "collection" | "talk" | "plan" | "crew" | "activity" | "tracker";

export const TILLY_SCREENS: readonly TillyScreen[] = ["place", "event", "collection", "talk", "plan", "crew", "activity", "tracker"];

/** What the Ask is about: a kind and an id, never a name or a sentence about the person. */
export type TillySubject = { kind: "place" | "event" | "collection" | "plan" | "topic"; id: string };

/** What a screen already has. `name` is a place name, an event title or a plan title; `id` is its id. */
export type TillyFacts = { name?: string | null; id?: string | null };

export interface TillyContext {
  screen: TillyScreen;
  /** The chip: "About Lantern House". */
  label: string;
  subject?: TillySubject;
}

/** The Ask the sheet sends: the prompt's words, and the subject's kind and id when there is one. */
export type TillyAsk = Pick<AskRequest, "text" | "mode" | "channel"> & { subject?: TillySubject };

/** The Explore set: the general set for every screen the plan gives no set for (UI plan 2.4). */
export const GENERAL_PROMPTS = ["What's on now near me", "Something outdoors on Saturday", "Date idea under 3,000"] as const;

const PROMPTS: Partial<Record<TillyScreen, readonly [string, string, string]>> = {
  place: ["Is it good for a group of 6?", "What's near it for after?", "Book for Friday 20:00"],
  event: ["Who else is going?", "Something before it nearby", "Is it still on?"],
  plan: ["Pick for us", "Somewhere cheaper", "Closer to Kilimani"],
  talk: ["Why is this busy?", "Is it worth the queue?", "Book before it fills"],
};

/** Which subject kind each screen's id means. Activity has none. */
const SUBJECT_KIND: Partial<Record<TillyScreen, TillySubject["kind"]>> = {
  place: "place", event: "event", collection: "collection", talk: "topic", plan: "plan", crew: "plan", tracker: "plan",
};

const NAME_MAX = 40;
const ASK_MAX = 200;

function clean(name: string | null | undefined): string | null {
  const t = (name ?? "").replace(/\s+/g, " ").trim();
  if (!t) return null;
  return t.length > NAME_MAX ? `${t.slice(0, NAME_MAX - 1).trimEnd()}…` : t;
}

function label(screen: TillyScreen, name: string | null): string {
  switch (screen) {
    case "place": return name ? `About ${name}` : "About this place";
    case "event": return name ? `About ${name}` : "About this event";
    case "collection": return name ? `About ${name}` : "About this collection";
    case "talk": return name ? `About ${name}` : "About what's talked about";
    case "plan": return name ? `About ${name}` : "About this plan";
    case "crew": return "About your crew";
    case "activity": return "About your Activity";
    case "tracker": return name ? `About your booking at ${name}` : "About your booking";
  }
}

/** The chip and subject for a screen, from the facts it already has. */
export function contextFor(screen: TillyScreen, facts: TillyFacts = {}): TillyContext {
  const kind = SUBJECT_KIND[screen];
  const id = (facts.id ?? "").trim();
  return { screen, label: label(screen, clean(facts.name)), ...(kind && id ? { subject: { kind, id } } : {}) };
}

/** Exactly 3 prompts for a screen. A screen with no set of its own, or no context at all, gets the general set. */
export function promptsFor(context: Pick<TillyContext, "screen"> | null | undefined): readonly string[] {
  return (context ? PROMPTS[context.screen] : undefined) ?? GENERAL_PROMPTS;
}

/**
 * THE SWITCH. Off while `AskRequest` has no `subject` field: `liveTilly` builds the POST /ask body from named
 * fields, so a subject never reaches Tilly. With it off the sheet shows no chip and only the general prompts,
 * so nothing on screen claims Tilly knows what you are looking at. The contract follow-up turns it on (README).
 */
export const SUBJECT_REACHES_TILLY = false;

/** The context the sheet may show and use: the screen's own while the subject reaches Tilly, otherwise none. */
export function visibleContext(context: TillyContext | null | undefined, reaches: boolean = SUBJECT_REACHES_TILLY): TillyContext | null {
  return reaches && context ? context : null;
}

/** The Ask to send for a prompt or a typed message. With no context (the chip's "×"), no subject. */
export function askFor(context: Pick<TillyContext, "subject"> | null | undefined, prompt: string): TillyAsk {
  const text = prompt.replace(/\s+/g, " ").trim().slice(0, ASK_MAX);
  return { text, mode: "text", channel: "app", ...(context?.subject ? { subject: { kind: context.subject.kind, id: context.subject.id } } : {}) };
}
