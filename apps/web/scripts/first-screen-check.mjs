#!/usr/bin/env node
// The first-screen check that runs with the tests (`pnpm --filter @tonightly/web test`): builds the web
// app, serves it, and fails when any page's first screen would pass 300 KB (definition: budget-lib.mjs).
// Every app/**/page.tsx is measured, so a new page is covered the day it is added.
//
// It needs no database and no API: a stand-in API answers "unavailable", except for the few made-up
// replies in first-screen-replies.json that a detail page needs to draw at all. So what is measured is
// the code and a nearly empty page. Real data makes the HTML bigger; DATA_BYTES below holds that room.
// To measure with real data, run first-screen-budget.mjs against a server that has it.
//
//   node scripts/first-screen-check.mjs            (--all lists every file of every page)
import { spawn } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import http from "node:http";
import net from "node:net";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { checkBudget, DEFAULT_BUDGET_BYTES, formatReport, kb } from "./budget-lib.mjs";
import { measureRoute } from "./measure-lib.mjs";

const WEB = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = 5188;
const API_PORT = 5189;
const DIST = ".next-budget";
const NEXT = join("node_modules", "next", "dist", "bin", "next");
const ID = "00000000-0000-4000-8000-000000000000";
// The made-up place, event and activity that first-screen-replies.json answers for.
const PLACE = "0eb3c8b6-1a39-5abb-9b4f-63f852d68398";
const EVENT = "9ba99493-e750-5378-b5b4-f49c8a921876";
const ACTIVITY = "8d0fd74d-1d4d-40a1-8042-50e633aaa0a8";
const CODE = "abcdefgh12";

/** Bytes real data added to a page's HTML over the empty one, measured 22 Dec 2026 on the made-up
 * Nairobi (315 places, 150 events), rounded up to the next 1,000. Pages not listed carry no data. */
const DATA_BYTES = {
  "/": 17_000,
  "/ask?q=rooftop%20for%206": 6_000,
  "/events": 3_000,
  "/explore": 34_000,
  "/map": 9_000,
  [`/p/abcdefgh12`]: 2_000,
  [`/party/abcdefgh12`]: 1_000,
};

/** The value used for each dynamic part of an address. A new one must be added here. */
const PARAMS = { activityId: ACTIVITY, code: CODE, eventId: EVENT, placeId: PLACE, planId: ID, takeId: ID, token: CODE, id: ID };

/** Pages that send a bare id on to the address with the name in it: measure the real address. */
const CANONICAL = { [`/places/${PLACE}`]: `/places/${PLACE}/acacia-coffee-room`, [`/events/${EVENT}`]: `/events/${EVENT}/quiz-night` };

/** Server settings that change what a page draws. Each is measured. */
const VARIANTS = [
  { name: "", env: {}, routes: (all) => [...all, "/ask?q=rooftop%20for%206"] },
  { name: "explore v3", env: { TONIGHTLY_EXPLORE: "v3" }, routes: () => ["/explore", "/explore?screen=explore-map"] },
  { name: "explore fixtures", env: { TONIGHTLY_EXPLORE: "fixtures" }, routes: () => ["/explore"] },
];

function routesIn(dir) {
  const out = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) out.push(...routesIn(join(dir, e.name)));
    else if (e.name === "page.tsx") out.push(dir);
  }
  return out;
}

function address(dir) {
  const parts = relative(join(WEB, "app"), dir).split(sep).filter((p) => p && !p.startsWith("("));
  const filled = parts.flatMap((p) => {
    if (p.startsWith("[[...")) return [];
    const name = /^\[(.+)\]$/.exec(p)?.[1];
    if (!name) return [p];
    if (!(name in PARAMS)) throw new Error(`first-screen check: add a sample value for [${name}] to PARAMS`);
    return [PARAMS[name]];
  });
  const path = `/${filled.join("/")}`;
  return CANONICAL[path] ?? path;
}

const free = (port) =>
  new Promise((resolve, reject) => {
    const s = net.createServer();
    s.once("error", () => reject(new Error(`first-screen check: port ${port} is in use`)));
    s.listen(port, "127.0.0.1", () => s.close(resolve));
  });

const env = {
  ...process.env,
  NODE_ENV: "production",
  NEXT_TELEMETRY_DISABLED: "1",
  PLANSY_DIST_DIR: DIST,
  NEXT_PUBLIC_API_URL: `http://127.0.0.1:${API_PORT}`,
  NEXT_PUBLIC_TONIGHTLY_API_URL: `http://127.0.0.1:${API_PORT}`,
  API_URL: `http://127.0.0.1:${API_PORT}`,
  TONIGHTLY_API_URL: `http://127.0.0.1:${API_PORT}`,
  NEXT_PUBLIC_SITE_URL: `http://127.0.0.1:${PORT}`,
  // Also builds the preview-only pages (trending, sources, u1), so they are measured too.
  TONIGHTLY_U1: "fixtures",
  TONIGHTLY_ENV: "staging",
  TONIGHTLY_EXPLORE: "",
};

// Not spawnSync: the stand-in API runs in this process and must answer while the build asks it.
const run = (args) =>
  new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, { cwd: WEB, env, stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (out += d));
    child.on("error", reject);
    child.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`first-screen check: ${args.at(-1)} failed\n${out}`))));
  });

async function build() {
  // next build rewrites these two to point at the build folder; put them back.
  const kept = ["tsconfig.json", "next-env.d.ts"].map((f) => join(WEB, f)).filter(existsSync).map((f) => [f, readFileSync(f)]);
  try {
    await run(["scripts/copy-maplibre-worker.mjs"]);
    await run([NEXT, "build"]);
  } finally {
    for (const [f, body] of kept) writeFileSync(f, body);
  }
}

async function serve(extra) {
  await free(PORT);
  const child = spawn(process.execPath, [NEXT, "start", "--port", String(PORT), "--hostname", "127.0.0.1"], {
    cwd: WEB,
    env: { ...env, ...extra },
    stdio: "ignore",
  });
  const base = `http://127.0.0.1:${PORT}`;
  for (let i = 0; i < 150; i++) {
    if (child.exitCode !== null) break;
    try {
      await fetch(`${base}/icon.svg`);
      return { base, stop: () => new Promise((r) => (child.exitCode !== null ? r() : (child.once("exit", r), child.kill()))) };
    } catch {
      await new Promise((r) => setTimeout(r, 200));
    }
  }
  child.kill();
  throw new Error("first-screen check: the web server did not start");
}

const replies = JSON.parse(readFileSync(join(WEB, "scripts", "first-screen-replies.json"), "utf8"));
const api = http.createServer((req, res) => {
  const reply = replies[(req.url ?? "").split("?")[0]];
  res.writeHead(reply ? 200 : 503, { "content-type": "application/json", "access-control-allow-origin": "*" });
  res.end(JSON.stringify(reply ?? { error: { code: "unavailable", message: "No API in the first-screen check." } }));
});

async function main() {
  await free(API_PORT);
  await new Promise((r) => api.listen(API_PORT, "127.0.0.1", r));
  await build();
  const all = routesIn(join(WEB, "app")).map(address).sort();
  const rows = [];
  const unmeasured = [];
  for (const v of VARIANTS) {
    const web = await serve(v.env);
    try {
      for (const route of v.routes(all)) {
        const label = v.name ? `${route} (${v.name})` : route;
        try {
          const row = await measureRoute(web.base, route);
          // The other variants draw made-up data themselves, so only the default needs room held.
          const room = v.name ? 0 : (DATA_BYTES[route] ?? 0);
          if (room) row.parts.push({ url: "room held for real data (DATA_BYTES)", bytes: room });
          rows.push({ ...row, route: label });
        } catch (e) {
          unmeasured.push(`${label}: ${e.message}`);
        }
      }
    } finally {
      await web.stop();
    }
  }
  const report = checkBudget(rows, DEFAULT_BUDGET_BYTES);
  if (process.argv.includes("--all")) console.log(formatReport(report, true));
  else {
    const over = report.results.filter((r) => r.over);
    if (over.length) console.log(formatReport({ ...report, results: over }));
    const biggest = [...report.results].sort((a, b) => b.total - a.total)[0];
    console.log(`First screens: ${report.results.length} measured, ${over.length} over ${kb(report.limit)}; biggest ${biggest?.route} at ${kb(biggest?.total ?? 0)}.`);
  }
  if (unmeasured.length) console.error(`Not measured (${unmeasured.length}):\n${unmeasured.join("\n")}`);
  return report.ok && !unmeasured.length;
}

main()
  .then((ok) => process.exit(ok ? 0 : 1))
  .catch((e) => {
    console.error(e.message);
    process.exit(2);
  });
