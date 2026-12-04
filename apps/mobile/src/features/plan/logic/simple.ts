/**
 * Simple mode's create flow (plan/12 1.0): 4 steps, at most 6 taps to share.
 * Step 1 what and when. Step 2 options ("Use these 3", pick 2 or 3, or "Let Tilly pick"). Step 3 share.
 * Step 4, Book, is on the plan once it has a winner. The API fixes the cutoff (K1), so Simple mode sends no deadline.
 */
import type { RequestOf } from "@tonightly/contracts";
import { COPY, SIMPLE_STEPS } from "./copy";
import { APP_NAME, planLink } from "./invite";
import { occasionLabel, type Occasion } from "./rules";
import { isoAt, longDay, windowText, type Window } from "./time";

export type CreateBody = RequestOf<"createPlan">["body"];
export type SimpleStep = 1 | 2 | 3;

export const MAX_TAPS_TO_SHARE = 6;
export const STEP_LABELS = SIMPLE_STEPS;

export interface SimpleInput {
  occasion: Occasion;
  day: string;
  /** Minutes after midnight. */
  win: [number, number];
  crewId?: string | null;
  cityId?: string | null;
  memberIds?: string[];
}

/** "Use these 3" (or 2): Simple mode with the places the organiser kept. */
export function simpleBody(i: SimpleInput, options: string[]): CreateBody {
  return {
    preset: "simple",
    occasion: i.occasion,
    planDate: i.day,
    proposedWindow: { start: isoAt(i.day, i.win[0]), end: isoAt(i.day, i.win[1]) },
    options: options.slice(0, 3),
    ...(i.crewId ? { crewId: i.crewId } : {}),
    ...(i.cityId ? { cityId: i.cityId } : {}),
    ...(i.memberIds?.length ? { memberIds: i.memberIds } : {}),
  };
}

/** "Let Tilly pick": one place, an RSVP plan (shape D), locked when shared. The organiser's tap is the confirm. */
export function tillyBody(i: SimpleInput, placeId: string): CreateBody {
  const b = simpleBody(i, [placeId]);
  return { ...b, preset: undefined, shape: "rsvp" };
}

/** Simple mode needs 2 or 3 options to share; one place is "Let Tilly pick". */
export const optionsReady = (n: number): boolean => n >= 2 && n <= 3;

/** The one message the organiser shares: the options as plain words, then the link. */
export function simpleShareMessage(p: { organiser: string | null; occasion: Occasion; day: string; window: Window | null; options: string[]; linkCode: string | null; keycode: string | null }): string {
  const who = p.organiser ? `${p.organiser} started a plan` : "A plan";
  const when = `${longDay(p.day)}${p.window ? ` ${windowText(p.window, p.day)}` : ""}`;
  const places = p.options.length > 1 ? ` Pick the one that works: ${p.options.join(", ")}.` : p.options[0] ? ` At ${p.options[0]}. Say if you're in.` : "";
  const link = p.linkCode ? ` ${planLink(p.linkCode)}` : "";
  const code = p.keycode ? ` Or open ${APP_NAME} and enter ${p.keycode}.` : "";
  return `${who}: ${occasionLabel(p.occasion)}, ${when}.${places}${link}${code}`;
}

/** "Let Tilly pick" (shape D): the one message, "At <place>. Say if you're in." No vote wording. Used by New Plan and Members. */
export function rsvpShareMessage(p: { organiser: string | null; occasion: Occasion; day: string; window: Window | null; place: string; linkCode: string | null; keycode: string | null }): string {
  const { place, ...rest } = p;
  return simpleShareMessage({ ...rest, options: [place] });
}

export { COPY };
