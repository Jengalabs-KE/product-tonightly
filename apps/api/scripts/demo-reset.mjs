#!/usr/bin/env node
// Clears the demo people and their plans from staging, and nothing that belongs to anyone else (pt3).
//
// A person runs it on the server (docs/ops/DEMO-PLANS.md). An agent never runs it against staging.
//
//   node apps/api/scripts/demo-reset.mjs --db tonightly_staging            what it would do
//   node apps/api/scripts/demo-reset.mjs --db tonightly_staging --apply    do it
//
// The work and the check are in the database (private.demo_reset): it starts from the accounts marked
// "demo", never from names or titles, and undoes any removal that would change a row belonging to
// someone else, such as a tester who joined a demo plan, with an account or as a guest by its link. Those are listed as kept.
import { pathToFileURL } from "node:url";
import { checkDbName, DemoError, psqlRunner } from "./demo-plans.mjs";

export function parseArgs(argv) {
  const out = { container: "supabase_db_tonightly", apply: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--apply") out.apply = true;
    else if (a === "--db" || a === "--container") {
      const value = argv[++i];
      if (value === undefined || value.startsWith("--")) throw new DemoError(`${a} needs a value.`);
      out[a.slice(2)] = value;
    } else throw new DemoError(`Unknown option ${a}.`);
  }
  checkDbName(out.db);
  return out;
}

/** Repeatable read: what others write meanwhile can't blur the check. A dry run does it all, then undoes it. */
export const resetSql = (apply) =>
  `begin isolation level repeatable read;
select coalesce(json_agg(t), '[]'::json) from private.demo_reset() t;
${apply ? "commit" : "rollback"};`;

/** `sql` runs the statements and returns what they print. Returns one row per demo plan and person. */
export async function demoReset({ sql, db, apply = false }) {
  checkDbName(db);
  return JSON.parse((await sql(resetSql(apply))) || "[]");
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const rows = await demoReset({ sql: psqlRunner(args.container, args.db), db: args.db, apply: args.apply });
  for (const r of rows) process.stdout.write(`- ${r.what} ${r.name}: ${args.apply ? r.outcome : r.outcome.replace(/^removed$/, "would be removed").replace(/^kept/, "would be kept")}\n`);
  if (!rows.length) process.stdout.write("No demo people here. Nothing to do.\n");
  else process.stdout.write(args.apply ? "Done.\n" : "Dry run: nothing was changed. Add --apply to do it.\n");
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main().catch((e) => {
    process.stderr.write(`${e instanceof DemoError ? e.message : `Stopped: ${e?.message ?? e}`}\n`);
    process.exit(1);
  });
}
