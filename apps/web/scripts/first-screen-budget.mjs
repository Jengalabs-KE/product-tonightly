#!/usr/bin/env node
// Budget check anyone can run (T50): fails (exit 1) when a first screen passes 300 KB.
//   pnpm --filter @tonightly/web build && pnpm --filter @tonightly/web start      (port 5180)
//   node apps/web/scripts/first-screen-budget.mjs [--base http://127.0.0.1:5180] [--budget 300000]
//        [--all] [--route /] [--route /p/<guest-plan-token>]
// Pass a guest plan route with --route. Run it against a server with real data to include the data
// in the HTML; against an empty one it measures the shell and the code only. Definition: budget-lib.mjs.
import { checkBudget, DEFAULT_BUDGET_BYTES, formatReport } from "./budget-lib.mjs";
import { measureRoute } from "./measure-lib.mjs";

const args = process.argv.slice(2);
const opt = (name, d) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : d;
};
const base = opt("--base", "http://127.0.0.1:5180");
const budget = Number(opt("--budget", DEFAULT_BUDGET_BYTES));
const routes = args.flatMap((a, i) => (a === "--route" ? [args[i + 1]] : []));
if (!routes.length) routes.push("/", "/sign-in");

const rows = [];
for (const route of routes) {
  try {
    rows.push(await measureRoute(base, route));
  } catch (e) {
    console.error(e.message);
    process.exit(2);
  }
}
const report = checkBudget(rows, budget);
console.log(formatReport(report, args.includes("--all")));
process.exit(report.ok ? 0 : 1);
