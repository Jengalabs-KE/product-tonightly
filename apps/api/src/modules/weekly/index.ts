/**
 * The weekly summary of how the test groups got on (pt5a). Served to signed-in admins only, by the
 * admin module (`GET /admin/weekly-summary`), which checks who is asking before calling this.
 */
import type { Deps } from "../../deps";
import { fileName, fileText, sections, NOTES, type Section } from "./file";
import { byScreen, type ScreenFeedback } from "./feedback";
import { readFeedback, readWeek } from "./read";
import { summarise, type Week, type WeeklySummary } from "./summary";

export { weekOf } from "./summary";

export interface WeeklyReport {
  summary: WeeklySummary;
  /** The tables as words, so the console shows exactly what the file says. */
  sections: Section[];
  notes: string[];
  /** pt5: the testers' own words by screen, with no names. */
  feedback: ScreenFeedback[];
  file: { name: string; text: string };
}

export async function weeklyReport(deps: Deps, actorId: string, week: Week, now: Date = new Date()): Promise<WeeklyReport> {
  const { plans, rows } = await deps.db.service(actorId, async (tx) => ({ plans: await readWeek(tx, week), rows: await readFeedback(tx, week) }));
  const summary = summarise(plans, week, now);
  const feedback = byScreen(rows);
  return { summary, sections: sections(summary), notes: NOTES, feedback, file: { name: fileName(summary), text: fileText(summary, feedback) } };
}
