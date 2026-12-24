/**
 * The one-time clean-up of what withdrawals made before the consent fixes left behind
 * (docs/ops/CONSENT-CLEANUP.md). For whoever has admin rights on the server; no deploy and no job runs it.
 * Prints counts only, never who.
 *
 *   node apps/api/dist/consent-cleanup.js            lists the counts, changes nothing
 *   node apps/api/dist/consent-cleanup.js --delete   deletes what the list counts
 */
import { parseArgs } from "node:util";
import { loadConfig } from "./config";
import { connect } from "./lib/db";
import { consentCleanup } from "./modules/consents/cleanup";

const USAGE = "Use: no option to list the counts, or --delete to delete.";

async function main(): Promise<void> {
  let del = false;
  try {
    del = parseArgs({ options: { delete: { type: "boolean", default: false } } }).values.delete;
  } catch {
    throw new Error(USAGE);
  }
  const db = connect(loadConfig().databaseUrl);
  try {
    const { lines, done } = await consentCleanup(db, { delete: del });
    console.log("Still kept for people whose latest answer is a no:");
    for (const l of lines) console.log(`  ${l.type.padEnd(18)} ${l.what.padEnd(40)} people ${String(l.people).padStart(6)}   rows ${String(l.rows).padStart(6)}`);
    if (!done) console.log("Nothing was changed. Add --delete to delete these.");
    else {
      console.log(`Done: ${done.cleared} cleared, ${done.newerYes} left alone (a newer yes), ${done.failed} failed.`);
      console.log("WhatsApp numbers and recordings go when the worker has run its queue. Then list again: every count must be 0.");
      if (done.failed) process.exitCode = 1;
    }
  } finally {
    await db.close();
  }
}

main().catch((e: unknown) => {
  // A database error can carry values; only our own sentence is shown.
  console.error(e instanceof Error && e.message === USAGE ? USAGE : "That didn't work. Check that the database is up and has the newest migrations.");
  process.exitCode = 1;
});
