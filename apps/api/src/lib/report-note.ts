/**
 * The note on an open report. One person has one open report per item, so everything they add later
 * goes into its note. Nothing already there is ever cut: staff must be able to read every word.
 */
import { ApiError } from "./errors";

/**
 * A note this long takes no more ordinary additions. The database allows 8,000 characters, so the
 * few additions that make a report more serious (`moveUp`) always fit on top of this.
 */
export const REPORT_NOTE_FULL = 3_800;

/** Words about harm (a threat, harassment) still fit up to here. The rest is kept for `moveUp`. */
export const REPORT_NOTE_HARM_FULL = 6_000;

/** Both notes, the older first. When the note is full, the person is told: never "we have it". */
export function joinNotes(old: string | null, added: string, opts: { moveUp?: boolean; harm?: boolean; addedFirst?: boolean } = {}): string {
  if (!old) return added;
  if (!added) return old;
  const joined = opts.addedFirst ? `${added}\n${old}` : `${old}\n${added}`;
  if (!opts.moveUp && joined.length > (opts.harm ? REPORT_NOTE_HARM_FULL : REPORT_NOTE_FULL))
    throw new ApiError(409, "conflict", "Our team already has a long report from you about this and will read it. It can't hold any more, so this last message wasn't added.");
  return joined;
}

/** Whether the note already has these exact lines. Part of a line is not enough: "gun" is not in "begun". */
export function hasLines(note: string | null, lines: string): boolean {
  return `\n${note ?? ""}\n`.includes(`\n${lines}\n`);
}
