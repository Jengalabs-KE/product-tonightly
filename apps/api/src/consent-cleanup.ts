/**
 * The one-time clean-up of what withdrawals made before the consent fixes left behind
 * (docs/ops/CONSENT-CLEANUP.md). For whoever has admin rights on the server; no deploy and no job runs it.
 * Prints counts only, never who.
 *
 *   node apps/api/dist/consent-cleanup.js            lists the counts, changes nothing
 *   node apps/api/dist/consent-cleanup.js --delete   deletes what the list counts
 *
 * WA_PHONE_HASH_PEPPER, the gateway's own setting, finds people who came in only by a 1:1 plan on WhatsApp.
 * Without it they are not counted, and it says so.
 */
import { parseArgs } from "node:util";
import { loadConfig } from "./config";
import { connect } from "./lib/db";
import { consentCleanup } from "./modules/consents/cleanup";
import { PhoneHasher } from "./modules/whatsapp/lib";

const USAGE = "Use: no option to list the counts, or --delete to delete.";

async function main(): Promise<void> {
  let del = false;
  try {
    del = parseArgs({ options: { delete: { type: "boolean", default: false } } }).values.delete;
  } catch {
    throw new Error(USAGE);
  }
  const db = connect(loadConfig().databaseUrl);
  const pepper = process.env.WA_PHONE_HASH_PEPPER?.trim();
  const hasher = pepper ? new PhoneHasher(pepper) : null;
  try {
    const { lines, ownNumbers, done } = await consentCleanup(db, { delete: del, ...(hasher ? { hashPhone: (p: string) => hasher.hash(p) } : {}) });
    console.log("Still kept for people whose latest answer is a no:");
    for (const l of lines) console.log(`  ${l.type.padEnd(18)} ${l.what.padEnd(40)} people ${String(l.people).padStart(6)}   rows ${String(l.rows).padStart(6)}`);
    if (!ownNumbers) console.log("Not counted: people who came in only by a 1:1 plan on WhatsApp. Set WA_PHONE_HASH_PEPPER to count them.");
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
