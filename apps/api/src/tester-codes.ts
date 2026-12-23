/**
 * Makes, lists and cancels tester invite codes from the server (docs/ops/TESTER-CODES.md), for whoever
 * has admin rights on it. The phone number is asked for, never given on the command line, so it stays
 * out of the shell's history. The code is printed once and nothing is logged.
 *
 *   node apps/api/dist/tester-codes.js make --label "Group A, 2" --ends 2027-01-31
 *   node apps/api/dist/tester-codes.js list
 *   node apps/api/dist/tester-codes.js cancel <id>
 */
import { createInterface } from "node:readline/promises";
import { parseArgs } from "node:util";
import { loadConfig } from "./config";
import { ApiError } from "./lib/errors";
import { silentLogger } from "./lib/providers";
import { cancelTesterCode, createTesterCode, listTesterCodes } from "./modules/auth/testers";
import { runtimeDeps } from "./runtime";

const USAGE = 'Use: make --label "Group A, 2" --ends YYYY-MM-DD   |   list   |   cancel <id>';
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

async function askPhone(): Promise<string> {
  const rl = createInterface({ input: process.stdin, output: process.stderr });
  try {
    return (await rl.question("The tester's phone number: ")).trim();
  } finally {
    rl.close();
  }
}

async function main(): Promise<void> {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { label: { type: "string" }, ends: { type: "string" } } });
  const [command, id] = positionals;
  const deps = { ...runtimeDeps(loadConfig(), "tester-codes"), log: silentLogger };
  try {
    if (command === "make" && values.label && values.ends) {
      const r = await createTesterCode(deps, { label: values.label, phone: await askPhone(), endsOn: values.ends, actor: null });
      console.log(`Code for ${r.label}: ${r.code}\nLast day: ${values.ends}. Works for that phone number only. Shown once: copy it now.\nTo cancel it later: cancel ${r.id}`);
    } else if (command === "list") {
      for (const c of await listTesterCodes(deps)) console.log([c.id, c.state.padEnd(12), `ends ${c.endsAt.slice(0, 10)}`, c.label].join("  "));
    } else if (command === "cancel" && id && UUID.test(id)) {
      const r = await cancelTesterCode(deps, { id, actor: null });
      console.log(`Cancelled. Signed out of ${r.signedOut} device(s).`);
    } else {
      throw new Error(USAGE);
    }
  } finally {
    await deps.db.close();
  }
}

main().catch((e: unknown) => {
  // A database error can carry values; only our own sentences are shown.
  console.error(e instanceof ApiError || (e instanceof Error && /^(Use:|refusing|Unknown option)/.test(e.message)) ? e.message : "That didn't work. Check that the database is up.");
  process.exitCode = 1;
});
