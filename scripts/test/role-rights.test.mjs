// pxgrant1: does the database role of every job and service have the rights its own code asks for?
//
//   node --test scripts/test/role-rights.test.mjs
//   node scripts/test/role-rights.test.mjs --list     (what each role uses, lacks, and holds without using)
//
// It builds a throwaway database from every migration (apps/api/scripts/test-db.sh) on the local Postgres
// container, reads the code of each job for the functions it runs and the tables it reads and writes, asks the
// database for each one, and drops the database at the end. It then runs supabase/tests/pxgrant1_role_rights_test.sql
// there: the rights behind a table (trigger rules, checks, views). Without Docker it fails; it is never skipped.
//
// What it cannot see: whether a visitor's read through `asCaller` leaves out what only a member may read; a table or function name the code puts together while it runs (`from ${table}`), and
// which columns a `select` names. The tests of each job cover those on a real database.
// Nor does it look at the reads that go through the platform's own API, `.from("...")`: the console's screens read as the
// signed-in member of staff, the map and the site's forms as a visitor. supabase/tests/001_coverage_test.sql and
// 007_site_forms_test.sql hold the map and the forms.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { filesUnder, stringsOfPy, stringsOfTs, usesOf } from "./role-rights-scan.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const CONTAINER = process.env.SUPABASE_DB_CONTAINER || "supabase_db_tonightly";
const DB = `tonightly_pxgrant1_${process.pid}`;
const LIST = process.argv.includes("--list");

/** Which role runs which code. In the API and the console, `db.asUser(...)` and its like name another role. */
export const JOBS = {
  // discovery.db: every connection runs `set role tonightly_discovery`; the scrapers use the same function.
  tonightly_discovery: ["services/discovery/src", "services/scrapers/nairobi_listings/src", "services/scrapers/meetup/src", "services/scrapers/allevents/src"],
  // The API, its worker and what they carry: agents, notify, WhatsApp, payments, trust, ranking; the console's jobs.
  service_role: ["apps/api/src", "services/agents/src", "services/notify/src", "services/whatsapp/src", "services/payments/src",
    "services/trust/src", "packages/ranking/src", "apps/admin/src/server/api", "apps/admin/src/collections/run.ts"],
  tonightly_warehouse: ["services/warehouse/tonightly_warehouse"],
  // These connect with the address they are given and change no role: the database owner.
  postgres: ["services/ingest/tonightly_ingest", "services/gmaps/tonightly_gmaps", "services/venue-crawl/src", "services/vendor-import/tonightly_vendor",
    "services/own-import/tonightly_own", "infra/jobs/job-trends.sh", "infra/monitoring"],
};
// The warehouse builds tables of its own, outside this database, and names them without a schema.
const PATH = { tonightly_warehouse: [] };

/** Known and written down in docs/OPEN-ITEMS.md. Take the line out when it is mended: the test asks for that. */
const OPEN = {};

const psql = (db, sql) => execFileSync("docker", ["exec", "-i", CONTAINER, "psql", "-X", "-q", "-t", "-A", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", db],
  { input: sql, encoding: "utf8", maxBuffer: 1 << 28 }).trim();
const json = (sql) => JSON.parse(psql(DB, `select coalesce(json_agg(x), '[]') from (${sql}) x`));
const lit = (s) => `'${String(s).replaceAll("'", "''")}'`;

const OURS = "('public', 'private', 'ranking', 'wh_export')";
const NOT_BROUGHT = "not exists (select 1 from pg_depend d where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e')";
const readNames = () => ({
  functions: new Set(json(`select distinct n.nspname || '.' || p.proname as n from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ${OURS} and ${NOT_BROUGHT}`).map((r) => r.n)),
  tables: new Map(json(`select n.nspname || '.' || c.relname as n, array(select attname::text from pg_attribute a where a.attrelid = c.oid and attnum > 0 and not attisdropped) as cols
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where c.relkind in ('r', 'p', 'v', 'm') and n.nspname in ('public', 'private', 'ranking', 'wh_export', 'pseudo', 'storage', 'auth', 'vault', 'realtime')`).map((r) => [r.n, new Set(r.cols)])),
});

/** Map: "role: use" to the files that ask for it. */
function readCode(names) {
  const found = new Map();
  const add = (role, use, file) => { const k = `${role}: ${use}`; if (!found.has(k)) found.set(k, new Set()); found.get(k).add(file); };
  for (const [job, dirs] of Object.entries(JOBS)) for (const file of dirs.flatMap((d) => filesUnder(ROOT, d))) {
    const src = readFileSync(join(ROOT, file), "utf8");
    const texts = /\.(ts|mjs)$/.test(file) ? stringsOfTs(src) : file.endsWith(".py") ? stringsOfPy(src) : [{ text: src.replace(/^\s*#.*$/gm, ""), role: null }];
    for (const t of texts) for (const use of usesOf(t.text, names, { path: PATH[job] ?? ["public"] })) {
      // `asCaller` is the signed-in person, or a visitor, who reaches less: the code leaves parts out for them.
      add(t.role === "caller" ? "authenticated" : t.role ?? job, use, file);
    }
    // The console's actions name their function in a table: sql: { fn: "admin_..." }.
    if (job === "service_role") for (const m of src.matchAll(/\bfn:\s*["'](\w+)["']/g)) if (names.functions.has(`private.${m[1]}`)) add(job, `run private.${m[1]}`, file);
  }
  return found;
}

/** The uses the role has no right to. */
function lacking(uses) {
  const rows = uses.map((k) => {
    const [role, use] = k.split(": "), [verb, name] = use.split(" "), [s, n, col] = name.split(".");
    const r = lit(role), t = lit(`${s}.${n}`);
    const has = verb === "run"
      ? `(select bool_or(has_function_privilege(${r}, p.oid, 'EXECUTE')) from pg_proc p where p.pronamespace = ${lit(s)}::regnamespace and p.proname = ${lit(n)})`
      : col ? `has_column_privilege(${r}, ${t}, ${lit(col)}, ${lit(verb)})`
        : verb === "delete" || verb === "truncate" ? `has_table_privilege(${r}, ${t}, ${lit(verb)})` : `has_any_column_privilege(${r}, ${t}, ${lit(verb)})`;
    return `select ${lit(k)} as k where not (has_schema_privilege(${r}, ${lit(s)}, 'USAGE') and coalesce(${has}, false))`;
  });
  return psql(DB, `${rows.join("\nunion all ")} order by 1`).split("\n").filter(Boolean);
}

const build = () => execFileSync("bash", [join(ROOT, "apps/api/scripts/test-db.sh")], { env: { ...process.env, TEST_DB_NAME: DB, TEST_DB_FROM_TEMPLATE: "" }, stdio: "pipe" });
const drop = () => psql("postgres", `set client_min_messages = warning; drop database if exists ${DB} with (force)`);

/** Held and not used: for a person to look at. Nothing is taken away. */
function list(names, found) {
  const missing = new Set(lacking([...found.keys()]));
  for (const role of Object.keys(JOBS)) {
    const mine = [...found.keys()].filter((k) => k.startsWith(`${role}: `)).map((k) => k.slice(role.length + 2));
    const by = {};
    for (const u of mine) { const [v, n] = u.split(" "); (by[v] ??= new Set()).add(n.split(".").slice(0, 2).join(".")); }
    console.log(`\n## ${role}\n`);
    for (const [v, s] of Object.entries(by).sort()) console.log(`- ${v} (${s.size}): ${[...s].sort().join(", ")}`);
    console.log(`- lacks: ${mine.filter((u) => missing.has(`${role}: ${u}`)).join(", ") || "nothing"}`);
    if (role === "postgres") { console.log("- holds: everything, as the owner"); continue; }
    const code = JOBS[role].flatMap((d) => filesUnder(ROOT, d)).map((f) => readFileSync(join(ROOT, f), "utf8")).join("\n");
    const held = json(`select v.verb || ' ' || n.nspname || '.' || c.relname as u from pg_class c join pg_namespace n on n.oid = c.relnamespace, (values ('select'), ('insert'), ('update'), ('delete')) v(verb)
      where n.nspname in ${OURS} and c.relkind in ('r', 'p', 'v', 'm') and has_schema_privilege(${lit(role)}, n.oid, 'USAGE')
        and case when v.verb = 'delete' then has_table_privilege(${lit(role)}, c.oid, 'DELETE') else has_any_column_privilege(${lit(role)}, c.oid, v.verb) end
      union select 'run ' || n.nspname || '.' || p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname in ${OURS} and ${NOT_BROUGHT} and has_schema_privilege(${lit(role)}, n.oid, 'USAGE') and has_function_privilege(${lit(role)}, p.oid, 'EXECUTE') order by 1`).map((r) => r.u);
    const idle = {};
    for (const u of held) { const [v, n] = u.split(" "); if (!by[v]?.has(n)) (idle[v] ??= []).push(n + (new RegExp(`\\b${n.split(".")[1]}\\b`).test(code) ? " (name is in the code)" : "")); }
    for (const [v, s] of Object.entries(idle)) console.log(`- holds, no use found, ${v} (${s.length}): ${s.join(", ")}`);
  }
}

if (LIST) {
  build();
  try { const names = readNames(); list(names, readCode(names)); } finally { drop(); }
} else describe("each job's role has the rights its code needs", () => {
  let names, found;
  before(() => { build(); names = readNames(); found = readCode(names); });
  after(drop);

  it("reads the code: things known to be there are found", () => {
    for (const k of ["tonightly_discovery: insert public.places.name", "tonightly_discovery: update public.places.last_seen", "tonightly_discovery: update public.sources.paused",
      "tonightly_discovery: run private.discovery_listing_held", "service_role: run private.rate_limit_hit", "service_role: run private.admin_collection_define",
      "service_role: insert public.notifications.user_id", "authenticated: run private.is_plan_organiser",
      "tonightly_warehouse: run wh_export.publish_mart", "postgres: insert public.places.name"]) assert.ok(found.has(k), `not found in the code: ${k}`);
    for (const [job, dirs] of Object.entries(JOBS)) for (const d of dirs) assert.ok(filesUnder(ROOT, d).length, `${job}: no code under ${d}`);
  });

  it("leaves comments and doc texts out, and reads each kind of statement", () => {
    const n = { functions: new Set(["private.f"]), tables: new Map([["public.a", new Set(["x", "y"])], ["public.b", new Set(["z"])]]) };
    const uses = (s) => [...usesOf(s, n)].sort();
    assert.deepEqual(uses("update a set x = private.f(1), y = 2 where x = 1 -- delete from b"), ["run private.f", "select public.a", "update public.a.x", "update public.a.y"]);
    assert.deepEqual(uses("insert into public.a (x, y) values (1, 2) on conflict (x) do update set y = 3"), ["insert public.a.x", "insert public.a.y", "select public.a", "update public.a.y"]);
    assert.deepEqual(uses("select 1 from a q join b on true for update of q"), ["select public.a", "select public.b", "update public.a"]);
    assert.deepEqual(uses("delete from b"), ["delete public.b"]);
    assert.deepEqual(uses("a word from the text"), []);
    assert.deepEqual(stringsOfPy('def f():\n    """select from a"""\n    q("select 1 "\n      "from b")  # "from a"\n').map((t) => t.text), ["select 1 from b"]);
    assert.deepEqual(stringsOfTs("db.asUser(u, (tx) => tx`from ${tx(\"b\")} x`); // `from a`").map((t) => [t.role, t.text]), [["authenticated", "b"], ["authenticated", 'from ${tx("b")} x']]);
  });

  it("no role lacks a right its own code asks for", () => {
    const missing = lacking([...found.keys()]);
    const unknown = missing.filter((k) => !OPEN[k]).map((k) => `${k}\n    asked for in ${[...found.get(k)].join(", ")}`);
    assert.equal(unknown.join("\n"), "", `a role lacks a right. Give it in a new migration, the smallest that does:\n${unknown.join("\n")}`);
    assert.deepEqual(Object.keys(OPEN).filter((k) => !missing.includes(k)), [], "these are mended or no longer asked for: take them out of OPEN");
  });

  it("no role lacks a right behind the tables it uses (supabase/tests/pxgrant1_role_rights_test.sql)", () => {
    psql(DB, "create extension if not exists pgtap with schema extensions");
    const out = psql(DB, readFileSync(join(ROOT, "supabase/tests/pxgrant1_role_rights_test.sql"), "utf8"));
    assert.match(out, /^1\.\.\d+$/m);
    assert.doesNotMatch(out, /not ok|Looks like/, out);
  });
});
