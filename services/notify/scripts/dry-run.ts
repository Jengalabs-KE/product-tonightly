/**
 * What one person would get this week. Runs the real producers and policy on a simulated clock in
 * one transaction that is always rolled back; push and WhatsApp are recorders. Nothing is sent and
 * nothing in the database changes.
 *
 *   pnpm --filter @tonightly/notify dry-run -- --user <uuid> [--from 2027-02-01] [--days 7] [--json]
 *   pnpm --filter @tonightly/notify dry-run -- --demo        # the made-up demo person (pnpm db:demo first)
 *
 * The database is tonightly_b24 unless NOTIFY_DB_URL names another tonightly_b24 database. For
 * staging, the admin console calls the same function through the API (staff only).
 */
import { configFrom } from "../src/config";
import { connect, ownDatabaseUrl } from "../src/db";
import { dryRunWeek, formatReport } from "../src/dry-run";
import { DEMO_USER } from "./seed-demo";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
}

async function main() {
  const user = process.argv.includes("--demo") ? DEMO_USER : arg("user");
  if (!user || !/^[0-9a-f-]{36}$/i.test(user)) {
    console.error("usage: dry-run --user <uuid> [--from YYYY-MM-DD] [--days 7] [--json]   (or --demo)");
    process.exit(2);
  }
  const from = arg("from") ? new Date(`${arg("from")}T12:00:00+03:00`) : process.argv.includes("--demo") ? new Date("2027-02-01T12:00:00+03:00") : new Date();
  const days = Number(arg("days") ?? 7);
  const db = connect(ownDatabaseUrl(), { max: 1, application: "b24-dry-run" });
  try {
    const rows = await db.service(null, (tx) => tx<{ key: string; value: Record<string, unknown> }[]>`
      select key, value from public.app_config where scope = 'global' and key in ('notify.limits', 'notify.schedule')`);
    const config = configFrom(rows.find((r) => r.key === "notify.limits")?.value, rows.find((r) => r.key === "notify.schedule")?.value);
    const report = await dryRunWeek(db, user, { from, days, config });
    console.log(process.argv.includes("--json") ? JSON.stringify(report, null, 2) : formatReport(report));
  } finally {
    await db.close();
  }
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
