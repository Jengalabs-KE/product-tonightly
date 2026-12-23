/**
 * The weekly summary of how the test groups got on (pt5a). Served to signed-in admins only, by the
 * admin module (`GET /admin/weekly-summary`), which checks who is asking before calling this.
 */
import type { Deps } from "../../deps";
import { fileName, fileText, sections, NOTES, type Section } from "./file";
import { readWeek } from "./read";
import { summarise, type Week, type WeeklySummary } from "./summary";

export { weekOf } from "./summary";

export interface WeeklyReport {
  summary: WeeklySummary;
  /** The tables as words, so the console shows exactly what the file says. */
  sections: Section[];
  notes: string[];
  file: { name: string; text: string };
}

export async function weeklyReport(deps: Deps, actorId: string, week: Week, now: Date = new Date()): Promise<WeeklyReport> {
  const plans = await deps.db.service(actorId, (tx) => readWeek(tx, week));
  const summary = summarise(plans, week, now);
  return { summary, sections: sections(summary), notes: NOTES, file: { name: fileName(summary), text: fileText(summary) } };
}
