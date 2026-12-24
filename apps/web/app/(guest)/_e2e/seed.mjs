// Seeds a throwaway database for the guest page checks, through the real API.
//
//   node "app/(guest)/_e2e/seed.mjs" --api http://127.0.0.1:5188 --db tonightly_b19 --log <api log> [--locked]
//
// - Places: 8 made-up Westlands venues from @tonightly/fixtures (names, categories, prices).
// - Organiser: the fixture person Amani on a number in the reserved fake range (+254 000 1..).
// - A Plan for tomorrow evening with 3 pitches. Prints {"linkCode", "planId"} as JSON.
// Never point it at the shared `postgres` database: it refuses to.
import { execFileSync } from "node:child_process";
import { buildWorld } from "@tonightly/fixtures";
import { lastCode } from "./sms.mjs";

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, all) => {
    if (a.startsWith("--")) acc.push([a.slice(2), all[i + 1] && !all[i + 1].startsWith("--") ? all[i + 1] : "1"]);
    return acc;
  }, []),
);
const API = args.api ?? "http://127.0.0.1:5188";
const DB = args.db ?? "tonightly_b19";
const LOG = args.log;
if (!/^[a-z_][a-z0-9_]{2,40}$/.test(DB) || DB === "postgres") throw new Error("--db must be your own database, not postgres");
if (!LOG) throw new Error("--log <path to the API log> is needed to read the mock SMS code");

const psql = (sql) =>
  execFileSync("docker", ["exec", "-i", "supabase_db_tonightly", "psql", "-X", "-q", "-tA", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", DB], { input: sql }).toString().trim();
psql("select private.refuse_if_testers()"); // pt3: never beside testers' data
const lit = (s) => `'${String(s).replace(/'/g, "''")}'`;

async function api(method, path, body, token) {
  const res = await fetch(API + path, {
    method,
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${JSON.stringify(json)}`);
  return json;
}

/** Signs in a full member (as the app would), then sets the first name. */
async function signIn(phone, firstName) {
  await api("POST", "/auth/otp/start", { phone, deviceId: `seed-${phone.slice(-6)}` });
  await new Promise((r) => setTimeout(r, 300));
  const s = await api("POST", "/auth/otp/verify", { phone, code: lastCode(LOG), deviceId: `seed-${phone.slice(-6)}`, platform: "ios" });
  await api("PATCH", "/me", { firstName }, s.accessToken);
  return s;
}

const world = buildWorld();
const OPEN_LATE = Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [String(d), ["10:00-02:00"]]));

// 1. Places (once per database).
const have = Number(psql("select count(*) from public.places where listing_status = 'live'"));
if (have < 8) {
  const venues = world.tables.places
    .filter((p) => p.area === "westlands" && p.listing_status === "live" && ["food", "drinks", "nightlife"].includes(p.category))
    .slice(0, 8);
  const values = venues
    .map((v) => `(${lit(v.name)}, ${lit(v.category)}, extensions.st_setsrid(extensions.st_makepoint(${v.location.lng}, ${v.location.lat}), 4326)::extensions.geography,
      (select id from public.cities where slug = 'nairobi'), 'live', ${v.price_per_head_minor}, 'KES', ${lit(JSON.stringify(OPEN_LATE))}::jsonb, 'whatsapp', ${lit(v.address)})`)
    .join(",\n");
  psql(`insert into public.places (name, category, location, city_id, listing_status, price_per_head_minor, currency, hours, booking_method, address) values ${values};`);
}
const places = JSON.parse(psql("select json_agg(id order by name) from public.places where listing_status = 'live'"));

// 2. The organiser (fixture person Amani, fake number) and a Plan for tomorrow, 7:30 to 10pm Nairobi.
const n = Number(args.n ?? Math.floor(Math.random() * 90000));
const organiser = await signIn(`+254000${String(100000 + n).slice(-6)}`, "Amani");
// The next Friday (at least a day away), so "Friday dinner" falls on a Friday in the screenshots.
const d = new Date(Date.now() + 86_400_000);
while (d.getUTCDay() !== 5) d.setUTCDate(d.getUTCDate() + 1);
const tomorrow = d.toISOString().slice(0, 10);
const { plan } = await api(
  "POST",
  "/plans",
  {
    title: args.title ?? "Friday dinner",
    occasion: "dinner",
    planDate: tomorrow,
    proposedWindow: { start: `${tomorrow}T16:30:00.000Z`, end: `${tomorrow}T19:00:00.000Z` },
    settings: { approvalNeeded: args.approval === "1", anyoneWithLink: true },
  },
  organiser.accessToken,
);
const pitchIds = [];
for (const placeId of places.slice(0, 3)) {
  const r = await api("POST", `/plans/${plan.id}/pitches`, { placeId, source: "search" }, organiser.accessToken);
  pitchIds.push(r.pitch.id);
}
// The organiser votes too, so the Plan locks as soon as the guest has voted on every spot.
if (args.locked === "1" || args.organiserVotes === "1") {
  for (const [i, id] of pitchIds.entries())
    await api("PUT", `/plans/${plan.id}/pitches/${id}/vote`, { value: i === 0 ? "love" : "maybe" }, organiser.accessToken);
}
console.log(JSON.stringify({ linkCode: plan.linkCode, planId: plan.id, pitchIds, organiserToken: organiser.accessToken }));
