// The words and their fit on an "I decide" picture (plan/25). Plain functions, tested without drawing.
import { clockIn, dayIn, iDecideHeadline, type GuestIDecide } from "@tonightly/contracts";

/** Figtree ExtraBold advance widths for the characters from space to "~", in thousandths of the type size. */
const WIDTHS = [
  234, 319, 454, 632, 550, 825, 649, 266, 396, 396, 491, 636, 272, 404, 267, 452, 652, 426, 588, 561, 639, 584, 586, 564, 611, 586, 324, 326, 636, 636, 636, 518,
  993, 732, 613, 727, 705, 587, 559, 735, 749, 297, 570, 692, 545, 863, 773, 792, 614, 793, 654, 603, 599, 702, 736, 996, 709, 666, 628, 353, 452, 353, 595, 432,
  283, 540, 600, 548, 600, 560, 404, 608, 575, 276, 301, 562, 258, 881, 573, 582, 605, 598, 398, 479, 414, 573, 573, 859, 564, 599, 471, 398, 256, 398, 713,
];
const NBSP = "\u00a0";
const PUNCT: Record<string, number> = { [NBSP]: 234, "…": 754, "’": 272, "‘": 272, "–": 600 };

/** How wide a line is at a type size. An accented letter counts as its plain one; anything unknown counts wide. */
export function lineWidth(text: string, size: number): number {
  let w = 0;
  for (const raw of text) {
    const base = raw.normalize("NFD")[0]!;
    const code = base.charCodeAt(0);
    w += PUNCT[raw] ?? (base.length === 1 && code >= 32 && code < 127 ? WIDTHS[code - 32]! : 1105);
  }
  return (w * size) / 1000;
}

/** Breaks at spaces; a word longer than a line breaks inside. */
export function wrap(text: string, size: number, width: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (let word of text.split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (lineWidth(next, size) <= width) { line = next; continue; }
    if (line) lines.push(line);
    while (lineWidth(word, size) > width) {
      const chars = Array.from(word);
      let n = chars.length - 1;
      while (n > 1 && lineWidth(chars.slice(0, n).join(""), size) > width) n--;
      lines.push(chars.slice(0, n).join(""));
      word = chars.slice(n).join("");
    }
    line = word;
  }
  if (line) lines.push(line);
  return lines;
}

/** The type sizes tried, largest first, and how many lines of each fit. 72 still reads in a chat (about 18 px there). */
const STEPS = [{ size: 108, lines: 3 }, { size: 96, lines: 4 }, { size: 84, lines: 4 }, { size: 72, lines: 5 }] as const;
export const TEXT_WIDTH = 1040;

/** "at 7pm?" stays on one line. */
const glued = (facts: GuestIDecide, place?: string) => {
  const at = ` at ${clockIn(facts.start, facts.timeZone)}`;
  return iDecideHeadline(facts, place).replace(at, ` ${at.slice(1).replace(" ", NBSP)}`);
};

/** The headline, as large as it fits. Only the place's name is ever cut, so the question and the time stay. */
export function fitHeadline(facts: GuestIDecide, width = TEXT_WIDTH): { size: number; lines: string[] } {
  const full = facts.place.name?.replace(/\s+/g, " ").trim() ?? "";
  for (const s of STEPS) {
    const lines = wrap(glued(facts), s.size, width);
    if (lines.length <= s.lines) return { size: s.size, lines };
  }
  const last = STEPS[STEPS.length - 1]!;
  const chars = Array.from(full);
  for (let n = chars.length - 1; n > 0; n--) {
    // Cut at a word where one ends close by.
    let cut = chars.slice(0, n).join("");
    const space = cut.lastIndexOf(" ");
    if (space > cut.length * 0.6) cut = cut.slice(0, space);
    const lines = wrap(glued(facts, `${cut.replace(/[\s,;:.&(-]+$/, "")}…`), last.size, width);
    if (lines.length <= last.lines) return { size: last.size, lines };
  }
  return { size: last.size, lines: [clockIn(facts.start, facts.timeZone)] };
}

/** The line under the headline: the day, in the plan's city. */
export const dayLine = (facts: GuestIDecide): string => dayIn(facts.start, facts.timeZone);

/** Above the headline: who asks, only when they agreed to it, and only while they are asking. */
export function askedBy(facts: GuestIDecide, organiser: string | null): string | null {
  if (facts.phase !== "asking" || facts.calledOff || !organiser) return null;
  const name = Array.from(organiser.trim());
  return name.length ? `${name.length > 24 ? `${name.slice(0, 23).join("")}…` : name.join("")} is asking` : null;
}

/** The page title and the text beside the picture. The headline has the time; this has the day. */
export function shareText(facts: GuestIDecide): { title: string; description: string } {
  const day = dayLine(facts);
  const open = !facts.calledOff && (facts.phase === "asking" || facts.phase === "on");
  return {
    title: iDecideHeadline(facts),
    description: open
      ? `${day}. ${facts.phase === "asking" ? "Say yes, no, or suggest something." : "Say if you can make it."} No app needed.`
      : `${day}.`,
  };
}
