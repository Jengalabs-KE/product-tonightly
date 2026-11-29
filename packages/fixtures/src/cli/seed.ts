/**
 * Seed command: writes the made-up Nairobi as JSON (one file per table)
 * and as SQL inserts.
 *
 *   npm run seed                         -> out/json/*.json and out/sql/seed.sql
 *   npm run seed -- --out ../../tmp/seed
 *   npm run seed -- --anchor now         -> move every date so "tonight" is today
 *   npm run seed -- --anchor 2027-03-12  -> a chosen day (midday Nairobi time)
 *   npm run seed -- --seed other-city    -> a different but valid world
 *   npm run seed -- --truncate           -> SQL starts by emptying the tables
 *   npm run seed -- --only json|sql
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { TABLE_ORDER, toSql } from "../sql.js";
import { middayAnchor } from "../time.js";
import { buildWorld } from "../world.js";

interface Args {
  out: string;
  anchor?: Date;
  seed?: string;
  truncate: boolean;
  only?: "json" | "sql";
}

export function parseArgs(argv: string[]): Args {
  const args: Args = { out: "out", truncate: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => {
      const v = argv[++i];
      if (v === undefined) throw new Error(`${a} needs a value`);
      return v;
    };
    if (a === "--out") args.out = next();
    else if (a === "--anchor") {
      const v = next();
      const d = v === "now" ? new Date() : new Date(/^\d{4}-\d{2}-\d{2}$/.test(v) ? `${v}T09:00:00.000Z` : v);
      if (Number.isNaN(d.getTime())) throw new Error(`bad --anchor: ${v}`);
      args.anchor = middayAnchor(d);
    } else if (a === "--seed") args.seed = next();
    else if (a === "--truncate") args.truncate = true;
    else if (a === "--only") {
      const v = next();
      if (v !== "json" && v !== "sql") throw new Error("--only takes json or sql");
      args.only = v;
    } else if (a === "--help" || a === "-h") {
      console.log("usage: seed [--out dir] [--anchor now|YYYY-MM-DD|ISO] [--seed name] [--truncate] [--only json|sql]");
      process.exit(0);
    } else throw new Error(`unknown option ${a}`);
  }
  return args;
}

function main(): void {
  const args = parseArgs(process.argv.slice(2));
  const world = buildWorld({ ...(args.seed ? { seed: args.seed } : {}), ...(args.anchor ? { anchor: args.anchor } : {}) });
  const out = resolve(args.out);

  if (args.only !== "sql") {
    const dir = join(out, "json");
    mkdirSync(dir, { recursive: true });
    for (const t of TABLE_ORDER) writeFileSync(join(dir, `${t}.json`), JSON.stringify(world.tables[t], null, 2) + "\n");
    writeFileSync(join(dir, "_meta.json"), JSON.stringify({ ...world.meta, counts: Object.fromEntries(TABLE_ORDER.map((t) => [t, world.tables[t].length])) }, null, 2) + "\n");
    writeFileSync(join(dir, "_venue_replies.json"), JSON.stringify(world.venue_replies, null, 2) + "\n");
    writeFileSync(join(dir, "_fake_venues.json"), JSON.stringify(world.fake_venues, null, 2) + "\n");
    writeFileSync(join(dir, "_posters.json"), JSON.stringify(world.posters, null, 2) + "\n");
    writeFileSync(join(dir, "_pages.json"), JSON.stringify(world.pages, null, 2) + "\n");
  }
  if (args.only !== "json") {
    const dir = join(out, "sql");
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "seed.sql"), toSql(world, { truncate: args.truncate }));
  }

  const n = (t: keyof typeof world.tables) => world.tables[t].length;
  console.log(
    `Seeded made-up Nairobi (anchor ${world.meta.anchor}) to ${out}: ` +
      `${n("places")} places, ${n("events")} events, ${n("users")} people, ${n("crews")} Crews, ${n("plans")} Plans, ` +
      `${n("takes")} Takes, ${world.venue_replies.length} venue replies, ${world.posters.length} posters, ${world.pages.length} pages.`,
  );
}

if (process.argv[1] && /seed\.(ts|js)$/.test(process.argv[1])) main();
