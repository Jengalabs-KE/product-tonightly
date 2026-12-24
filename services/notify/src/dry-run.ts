import { MockPush, MockWhatsApp } from "./channels/mock";
import type { NotifyConfig } from "./config";
import type { NotifyDb, Tx } from "./db";
import { dailyAt, produceAlerts, produceReminders, produceReviewNudges, produceThursdayIdeas, type IdeasSource } from "./producers";
import { Notifier, type Outcome } from "./service";
import type { Content } from "./templates";
import { DEFAULT_TZ, localParts, startOfLocalDay } from "./time";

/**
 * What one person would get over a week: the real producers and the real policy, run on a
 * simulated clock inside one transaction that is always rolled back. The push and WhatsApp
 * channels are recorders, so nothing leaves the machine and nothing in the database changes.
 *
 * The simulation decides only rows written by its own transaction (Notifier `simulation`: the row's
 * xmin is this transaction). Rows written inside a savepoint carry a subtransaction ID and would be
 * missed, so nothing here writes notifications inside a savepoint (only the ranking reads use one).
 */

export interface DryRunItem {
  /** Simulated time of the decision. */
  at: string;
  type: string;
  result: Outcome["result"];
  channel: string | null;
  class: string | null;
  /** Why it was held back or waited, in plain words. */
  reason: string | null;
  title: string | null;
  body: string | null;
}

export interface DryRunReport {
  userId: string;
  from: string;
  to: string;
  timeZone: string;
  items: DryRunItem[];
  totals: { sent: number; held: number; byChannel: Record<string, number> };
}

export interface DryRunOptions {
  from?: Date;
  days?: number;
  config: NotifyConfig;
  ideas?: IdeasSource;
  /** False: no party reminders (the API's PARTIES setting). */
  parties?: boolean;
  /** Simulation step; the reminder producer runs every 5 minutes in the worker. */
  stepMin?: number;
  tz?: string;
}

class Rollback extends Error {
  constructor(readonly report: DryRunReport) {
    super("dry run done");
  }
}

export async function dryRunWeek(db: NotifyDb, userId: string, o: DryRunOptions): Promise<DryRunReport> {
  const tz = o.tz ?? DEFAULT_TZ;
  const from = startOfLocalDay(o.from ?? new Date(), tz);
  // At most a week: a longer simulation is a longer transaction.
  const to = new Date(from.getTime() + Math.min(Math.max(o.days ?? 7, 1), 7) * 86_400_000);
  const step = (o.stepMin ?? 5) * 60_000;
  try {
    await db.service(null, async (tx) => {
      await tx`set local lock_timeout = '2s'`;
      await tx`set local statement_timeout = '20s'`;
      // Wakes no worker; rows written here are the simulation's own (Notifier `simulation`).
      await tx`select set_config('tonightly.notify_dry_run', 'on', true)`;
      const report = await simulate(tx, userId, from, to, step, tz, o);
      throw new Rollback(report);
    });
  } catch (e) {
    if (e instanceof Rollback) return e.report;
    throw e;
  }
  throw new Error("dry run did not finish");
}

async function simulate(tx: Tx, userId: string, from: Date, to: Date, step: number, tz: string, o: DryRunOptions): Promise<DryRunReport> {
  let now = from;
  const inTx: NotifyDb = { service: (_a, fn) => fn(tx) };
  const notifier = new Notifier({ db: inTx, push: new MockPush(), whatsapp: new MockWhatsApp(), clock: () => now, config: o.config, simulation: true });
  const at = dailyAt(o.config);
  const items: DryRunItem[] = [];
  const env = () => ({ now, cfg: o.config, tz, onlyUserId: userId, ideas: o.ideas, parties: o.parties });

  for (let t = from.getTime(); t < to.getTime(); t += step) {
    now = new Date(t);
    const m = localParts(now, tz).minuteOfDay;
    const hit = (target: number) => m >= target && m < target + step / 60_000;
    await produceReminders(tx, env());
    if (hit(at.review)) await produceReviewNudges(tx, env());
    if (hit(at.alerts)) await produceAlerts(tx, env());
    if (hit(at.thursday)) await produceThursdayIdeas(tx, env());
    const { outcomes } = await notifier.drain(50, { userId });
    for (const out of outcomes) {
      if (!out.id || out.result === "skipped") continue;
      const [row] = await tx<{ type: string; channel: string | null; class: string | null; content: Content | null; lastError: string | null; suppressionReason: string | null }[]>`
        select type, channel, class, content, last_error, suppression_reason from public.notifications where id = ${out.id}`;
      if (!row) continue;
      const reason =
        out.result === "suppressed" ? `${row.suppressionReason}: ${out.why}` :
        out.result === "deferred" ? `quiet hours, until ${out.until.toISOString()}` :
        out.result === "retry" || out.result === "failed" ? out.why : null;
      items.push({
        at: now.toISOString(),
        type: row.type,
        result: out.result,
        channel: out.result === "sent" ? out.channel : row.channel,
        class: row.class,
        reason,
        title: row.content?.title ?? null,
        body: row.content?.body ?? null,
      });
    }
  }
  const sent = items.filter((i) => i.result === "sent");
  const byChannel: Record<string, number> = {};
  for (const s of sent) byChannel[s.channel ?? "none"] = (byChannel[s.channel ?? "none"] ?? 0) + 1;
  return {
    userId,
    from: from.toISOString(),
    to: to.toISOString(),
    timeZone: tz,
    items,
    totals: { sent: sent.length, held: items.filter((i) => i.result === "suppressed").length, byChannel },
  };
}

/** The report as plain text, one line per decision, grouped by day. */
export function formatReport(r: DryRunReport): string {
  const day0 = localParts(new Date(r.from), r.timeZone).date;
  const day1 = localParts(new Date(new Date(r.to).getTime() - 1), r.timeZone).date;
  const lines: string[] = [`What ${r.userId} would get, ${day0} to ${day1} (${r.timeZone})`, ""];
  let day = "";
  for (const i of r.items) {
    const p = localParts(new Date(i.at), r.timeZone);
    if (p.date !== day) {
      day = p.date;
      lines.push(new Date(i.at).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short", timeZone: r.timeZone }));
    }
    const time = `${String(p.hour).padStart(2, "0")}:${String(p.minute).padStart(2, "0")}`;
    if (i.result === "sent") lines.push(`  ${time}  ${(i.channel ?? "").padEnd(8)} ${i.type}: ${i.title} | ${i.body}`);
    else lines.push(`  ${time}  ${i.result.padEnd(8)} ${i.type}${i.reason ? ` (${i.reason})` : ""}`);
  }
  if (r.items.length === 0) lines.push("  Nothing this week.");
  lines.push("", `Sent ${r.totals.sent} (${Object.entries(r.totals.byChannel).map(([k, v]) => `${k} ${v}`).join(", ") || "none"}); held back ${r.totals.held}.`);
  return lines.join("\n");
}
