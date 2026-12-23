/**
 * pt5: the testers' feedback for the weekly summary, grouped by the screen it was sent from. No name,
 * account or time of day: only the words, the mood, the app version, the day and any picture.
 */
import { FEEDBACK_MOODS, FEEDBACK_SCREENS, type FeedbackScreen } from "@tonightly/contracts";

export interface FeedbackRow {
  words: string;
  screen: string;
  mood: string | null;
  platform: string;
  version: string;
  picture: string | null;
  createdAt: Date;
}

export interface FeedbackItem {
  words: string;
  mood: string | null;
  app: string;
  /** The day in Nairobi, as 2027-01-18. */
  day: string;
  /** A JPEG as base64, when the tester added one. */
  picture: string | null;
}

export interface ScreenFeedback {
  screen: string;
  items: FeedbackItem[];
}

/** The page carries pictures inside it, so it takes this many; the rest are counted as left out. */
export const PICTURES_SHOWN = 100;

const NAIROBI_MS = 3 * 3600_000;
const nameOf = (screen: string) => FEEDBACK_SCREENS[screen as FeedbackScreen] ?? FEEDBACK_SCREENS.other;
const moodOf = (mood: string | null) => FEEDBACK_MOODS.find((m) => m.key === mood)?.label ?? null;

/** Screens with the most feedback first; inside one, oldest first. */
export function byScreen(rows: readonly FeedbackRow[]): ScreenFeedback[] {
  const screens = new Map<string, FeedbackItem[]>();
  let pictures = 0;
  for (const r of rows) {
    const name = nameOf(r.screen);
    const items = screens.get(name) ?? [];
    screens.set(name, items);
    const shown = r.picture !== null && pictures < PICTURES_SHOWN;
    if (shown) pictures += 1;
    items.push({
      words: r.words,
      mood: moodOf(r.mood),
      app: `${r.platform} ${r.version}`,
      day: new Date(r.createdAt.getTime() + NAIROBI_MS).toISOString().slice(0, 10),
      picture: shown ? r.picture : null,
    });
  }
  return [...screens]
    .map(([screen, items]) => ({ screen, items }))
    .sort((a, b) => b.items.length - a.items.length || a.screen.localeCompare(b.screen));
}

/** One line of the file: the words can't open a heading, a link, a table or markup of their own. */
const plain = (words: string) => words.replace(/\s+/g, " ").replace(/[\\`*_[\]<>|#~]/g, "\\$&");

export function feedbackLines(feedback: readonly ScreenFeedback[]): string[] {
  if (feedback.length === 0) return ["No feedback this week.", ""];
  return feedback.flatMap((s) => [
    `### ${s.screen} (${s.items.length})`,
    "",
    ...s.items.map((i) => {
      const about = [i.mood, i.app, i.day, i.picture ? "picture on the page" : null].filter(Boolean).join("; ");
      return `- "${plain(i.words)}" (${about})`;
    }),
    "",
  ]);
}
