/**
 * Loads the 12 made-up venues of the friends' test, or takes them away again (docs/ops/MADE-UP-VENUES.md).
 * A person runs it; an agent never runs it against the test site.
 *
 *   MADE_UP_VENUES_TARGET=<where>/<database> node apps/api/dist/made-up-venues.js load
 *   MADE_UP_VENUES_TARGET=<where>/<database> node apps/api/dist/made-up-venues.js remove
 *
 * DATABASE_URL says which database is used, and MADE_UP_VENUES_TARGET is the person naming it. Neither
 * has a default. `<where>` is "local" for a database on this computer, the project reference for a
 * hosted Supabase project, and otherwise the database's host name. A database that is not on this
 * computer is taken for the test site's only with TONIGHTLY_ENV=staging; production is always refused.
 */
import { pathToFileURL } from "node:url";
import { connect, type Db } from "./lib/db";
import { loadMadeUpVenues, MadeUpRefusal, removeMadeUpVenues } from "./modules/bookings/agent/made-up-venues";

export const TARGET_SETTING = "MADE_UP_VENUES_TARGET";
const USAGE = `Use: load | remove   (with DATABASE_URL and ${TARGET_SETTING}=<where>/<database> set)`;

export interface Connection {
  /** What the database driver connects to, not what the URL seems to say. */
  hosts: readonly string[];
  socket: boolean;
  user: string;
  database: string;
}

const isThisComputer = (host: string) => host === "localhost" || /^127(\.\d{1,3}){3}$/.test(host);

/** The `<where>` of a connection. */
function whereOf(c: Connection): { where: string; local: boolean } {
  if (c.hosts.length !== 1 && !c.socket) throw new MadeUpRefusal("refusing: DATABASE_URL names more than one host.");
  const host = (c.hosts[0] ?? "").toLowerCase();
  if (c.socket || isThisComputer(host)) return { where: "local", local: true };
  const direct = /^db\.([a-z0-9]+)\.supabase\.co$/.exec(host);
  if (direct) return { where: direct[1]!, local: false };
  if (host.endsWith(".pooler.supabase.com")) {
    const ref = /\.([a-z0-9]+)$/.exec(c.user)?.[1];
    if (!ref) throw new MadeUpRefusal("refusing: a pooler connection must carry the project reference in its user name.");
    return { where: ref, local: false };
  }
  return { where: host, local: false };
}

/** Throws unless the person named the database that is connected, and it is a local one or a test site. */
export function checkTarget(c: Connection, named: string | undefined, env: string | undefined): void {
  const target = (named ?? "").trim();
  if (!target) throw new MadeUpRefusal(`refusing: ${TARGET_SETTING} is not set. Name the database: <where>/<database>.`);
  const e = (env ?? "").trim();
  if (e === "production") throw new MadeUpRefusal("refusing: TONIGHTLY_ENV is production. Made-up venues never go there.");
  // A value nobody knows may be a misspelt "production".
  if (e && !["local", "test", "staging"].includes(e)) throw new MadeUpRefusal("refusing: TONIGHTLY_ENV is not a known value.");
  const { where, local } = whereOf(c);
  // The expected value is not printed: copying it from an error would not be naming the target.
  if (target !== `${where}/${c.database}`)
    throw new MadeUpRefusal(`refusing: ${TARGET_SETTING} does not name the database DATABASE_URL is connected to. Nothing was changed.`);
  if (/(^|[^a-z])(prod|production|live)([^a-z]|$)/i.test(target))
    throw new MadeUpRefusal("refusing: that name says it is a live database.");
  if (!local && e !== "staging")
    throw new MadeUpRefusal("refusing: a database that is not on this computer needs TONIGHTLY_ENV=staging, the test site's own.");
}

/** What `db` is really connected to: the driver's own settings, and the database's own name. */
export async function connectionOf(db: Db): Promise<Connection> {
  const o = db.sql.options as unknown as { host: string[]; path?: string | false; user: string };
  const [r] = await db.sql<{ database: string }[]>`select current_database() as database`;
  return { hosts: o.host, socket: Boolean(o.path), user: o.user, database: r!.database };
}

export async function run(args: readonly string[], e: NodeJS.ProcessEnv, print: (line: string) => void): Promise<void> {
  const [command, ...rest] = args;
  if ((command !== "load" && command !== "remove") || rest.length) throw new MadeUpRefusal(USAGE);
  // Both checked before anything connects.
  if (!e.DATABASE_URL) throw new MadeUpRefusal("refusing: DATABASE_URL is not set. There is no default.");
  if (!e[TARGET_SETTING]?.trim()) throw new MadeUpRefusal(`refusing: ${TARGET_SETTING} is not set. Name the database: <where>/<database>.`);
  const db = connect(e.DATABASE_URL, { max: 1 });
  try {
    checkTarget(await connectionOf(db), e[TARGET_SETTING], e.TONIGHTLY_ENV);
    if (command === "load") {
      const rows = await db.service(null, loadMadeUpVenues);
      for (const r of rows) print(`- ${r.venue.name}, ${r.venue.area}, answers "${r.venue.script}": ${r.outcome}`);
      print(`Added ${rows.filter((r) => r.outcome === "added").length} of ${rows.length}.`);
    } else {
      const r = await db.service(null, removeMadeUpVenues);
      print(`Deleted ${r.deleted}. Hidden and kept ${r.hidden} (someone's plan, booking or save points at them). Open requests closed: ${r.requestsClosed}.`);
    }
  } finally {
    await db.close();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  run(process.argv.slice(2), process.env, (line) => console.log(line)).catch((err: unknown) => {
    // A database error can carry the connection's address or a row's values: only its code is shown.
    const code = (err as { code?: unknown }).code;
    console.error(err instanceof MadeUpRefusal ? err.message : `That didn't work, and nothing was changed${typeof code === "string" ? ` (${code})` : ""}.`);
    process.exitCode = 1;
  });
}
