#!/usr/bin/env node
// Budget check anyone can run (T50): fails (exit 1) when a first screen passes 300 KB.
//   pnpm --filter @tonightly/web build && pnpm --filter @tonightly/web start      (port 5180)
//   node apps/web/scripts/first-screen-budget.mjs [--base http://127.0.0.1:5180] [--budget 300000]
//        [--all] [--route /] [--route /p/<guest-plan-token>]
// Pass a guest plan route with --route. Run it against a server with real data to include the data
// in the HTML; against an empty one it measures the shell and the code only. Definition: budget-lib.mjs.
import http from "node:http";
import https from "node:https";
import { assetsOf, checkBudget, DEFAULT_BUDGET_BYTES, formatReport } from "./budget-lib.mjs";

const args = process.argv.slice(2);
const opt = (name, d) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : d;
};
const base = opt("--base", "http://127.0.0.1:5180");
const budget = Number(opt("--budget", DEFAULT_BUDGET_BYTES));
const routes = args.flatMap((a, i) => (a === "--route" ? [args[i + 1]] : []));
if (!routes.length) routes.push("/", "/sign-in");

/** One GET with gzip asked for; the bytes counted are the bytes on the wire, as sent. */
function get(url) {
  return new Promise((resolve, reject) => {
    const lib = url.startsWith("https") ? https : http;
    lib.get(url, { headers: { "accept-encoding": "gzip", "user-agent": "plansy-budget-check", "save-data": "off" } }, (res) => {
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => {
        const body = Buffer.concat(chunks);
        const gz = res.headers["content-encoding"] === "gzip";
        resolve({ status: res.statusCode ?? 0, wire: body.length, gz, text: gz ? null : body.toString("utf8"), raw: body });
      });
    }).on("error", reject);
  });
}

const zlib = await import("node:zlib");
const rows = [];
for (const route of routes) {
  const page = await get(new URL(route, base).href);
  // Only a 200 is measured: a redirect or an error has no first screen, and must never read as "kept".
  if (page.status !== 200) {
    console.error(`${route}: server answered ${page.status}, not 200`);
    process.exit(2);
  }
  const html = page.gz ? zlib.gunzipSync(page.raw).toString("utf8") : page.text;
  const parts = [{ url: `${route} (html)`, bytes: page.wire }];
  for (const a of assetsOf(html)) {
    const r = await get(new URL(a, base).href);
    if (r.status !== 200) {
      console.error(`${a}: server answered ${r.status}, not 200`);
      process.exit(2);
    }
    parts.push({ url: a, bytes: r.wire });
  }
  rows.push({ route, parts });
}
const report = checkBudget(rows, budget);
console.log(formatReport(report, args.includes("--all")));
process.exit(report.ok ? 0 : 1);
