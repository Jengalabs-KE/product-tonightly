/**
 * Posters and screenshots in the Tilly sheet (UI plan 2.4, screen T10): the plain code behind the check card.
 * It uses the poster flow that exists (`ask/poster/`): the port that reads and sends, and the fields it needs.
 * Nothing here reads an image on its own: the card asks the port, after the person's own pick.
 */
import { nightWord } from "../../../explore/hub/time";
import type { EventFields, Submission } from "@tonightly/contracts";
import { EAT_MS, localMidnight } from "../../model/time";
import type { PickedImage } from "../../poster/pick.types";
import { NEEDED, type PosterPort } from "../../poster/posterPort";

/** What reading a poster came to. `unavailable`: there is no reader, or it found nothing it could stand behind. `failed`: the try broke. */
export type PosterReading =
  | { status: "read"; submission: Submission }
  /** `submission` is the port's empty draft when it answered but read nothing: the person types the details into it. No port, no submission. */
  | { status: "unavailable"; submission?: Submission }
  | { status: "failed" };

/** True when the reader gave back at least one thing it read from the image (a default kind of event is not a reading). */
export function hasReadFields(f: EventFields): boolean {
  return Boolean(f.title || f.startsAt || f.venueName || f.priceFromMinor !== undefined);
}

/**
 * Asks the port to read one picked image. No port, a reader that reads nothing ("nothing"), or one that comes back
 * with no field at all, is `unavailable`: the sheet then shows no field, so nothing is made up.
 */
export async function readPosterImage(port: PosterPort | null, image: PickedImage): Promise<PosterReading> {
  if (!port) return { status: "unavailable" };
  try {
    const submission = await port.readPoster(image);
    // Nothing was read: keep the draft the port made so typed details can be sent, but none of its fields (no made-up field).
    if (submission.readFrom === "nothing" || !hasReadFields(submission.fields as EventFields)) return { status: "unavailable", submission: { ...submission, fields: {} } };
    return { status: "read", submission };
  } catch {
    return { status: "failed" };
  }
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** The next 21 days as chips ("Today", "Tomorrow", "Sat 14"). A date read from the poster that falls outside them is added in front, so it is never dropped. */
export function dayChips(now: number, read?: string): Array<{ date: string; label: string }> {
  const list = Array.from({ length: 21 }, (_, i) => {
    const d = new Date(localMidnight(now) + i * 86_400_000 + 12 * 3_600_000 + EAT_MS);
    const date = d.toISOString().slice(0, 10);
    return { date, label: nightWord(date, new Date(now), undefined, "Today") ?? `${WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()}` };
  });
  if (read && !list.some((d) => d.date === read)) {
    const d = new Date(`${read}T12:00:00Z`);
    if (Number.isFinite(d.getTime())) list.unshift({ date: read, label: `${WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}` });
  }
  return list;
}

/** "21:00" is a time; "9pm" is not. */
export const TIME_OK = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Whole shillings in the price box: "1500", or empty for free or unknown. Gives the amount in minor units, undefined for empty, null when it is not a number. */
export function priceMinor(text: string): number | undefined | null {
  const t = text.trim();
  if (!t) return undefined;
  if (!/^\d{1,6}$/.test(t)) return null;
  return Number(t) * 100;
}

/** The fields to send: what the person confirmed, with the start built from the day and time chosen. */
export function confirmedFields(read: EventFields, edit: { title: string; venue: string; date?: string; time: string; price: string; category?: EventFields["category"] }): EventFields {
  const price = priceMinor(edit.price);
  const out: EventFields = {
    ...read,
    title: edit.title.trim() || undefined,
    venueName: edit.venue.trim() || undefined,
    category: edit.category ?? read.category,
    startsAt: edit.date && TIME_OK.test(edit.time) ? `${edit.date}T${edit.time}:00+03:00` : undefined,
    priceFromMinor: typeof price === "number" ? price : undefined,
    currency: typeof price === "number" ? "KES" : undefined,
  };
  for (const k of Object.keys(out) as Array<keyof EventFields>) if (out[k] === undefined) delete out[k];
  return out;
}

/** The kinds of event the person can pick when the reader found none. */
export const CATEGORIES: Array<[NonNullable<EventFields["category"]>, string]> = [
  ["events", "Event"], ["nightlife", "Night out"], ["food", "Food"], ["drinks", "Drinks"], ["family", "Family"], ["culture", "Culture"], ["business", "Business"],
];

/** The four fields `confirmSubmission` needs, and what is still missing from a set. */
export const missingFields = (f: EventFields): Array<keyof EventFields> => NEEDED.filter((k) => !f[k]);
