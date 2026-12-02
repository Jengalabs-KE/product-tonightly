/**
 * Made-up data for the admin console's preview and browser tests, from @tonightly/fixtures.
 *
 *   pnpm --filter @tonightly/admin seed            add (or refresh) the demo rows
 *   pnpm --filter @tonightly/admin seed -- --remove take them out again
 *
 * Everything is invented (repo rule 2): people, venues, posters and contacts come from the
 * fixtures package; staff emails end in .test. Every row has a fixed ID (fixtureId("b21:…")), so
 * running it twice changes nothing. It adds rows only and never resets the shared database. Audit
 * rows written when staff act in the preview stay: they are append-only by design.
 *
 * Needs the b21 migrations applied (scripts/db-apply.sh) and the local stack on 127.0.0.1:54422.
 */
import pg from "pg";
import { buildWorld, fixtureId, personId } from "@tonightly/fixtures";

const DB = process.env.ADMIN_SEED_DB_URL ?? "postgresql://postgres:postgres@127.0.0.1:54422/postgres";
const id = (k: string) => fixtureId(`b21:${k}`);
const H = 3_600_000;
const now = Date.now();
const at = (hoursFromNow: number) => new Date(now + hoursFromNow * H).toISOString();

export const STAFF = [
  { key: "rehema", role: "curator" },
  { key: "tom", role: "moderator" },
  { key: "wairimu", role: "ops" },
  { key: "jabari", role: "founder" },
] as const;
/** A member with no staff role: the console must refuse them (F-11). */
export const MEMBER = "amani";
/** People who wrote Takes and made claims in the demo; they never sign in. */
const PEOPLE = ["wanjiru", "otieno", "achieng"];
export const staffEmail = (key: string) => `${key}@staff.tonightly.test`;
export const SEED_PEOPLE = () => [...STAFF.map((x) => x.key), MEMBER, ...PEOPLE];

const world = buildWorld({ anchor: new Date(now) });
const person = (key: string) => {
  const p = world.tables.users.find((u) => u.id === personId(key));
  if (!p) throw new Error(`no fixture person ${key}`);
  return p;
};

async function main() {
  const remove = process.argv.includes("--remove");
  const c = new pg.Client({ connectionString: DB });
  await c.connect();
  try {
    await c.query("begin");
    if (remove) await removeAll(c);
    else await seed(c);
    await c.query("commit");
  } catch (e) {
    await c.query("rollback");
    throw e;
  } finally {
    await c.end();
  }
}

async function q(c: pg.Client, text: string, values: unknown[] = []) {
  return c.query(text, values);
}

async function account(c: pg.Client, key: string, withEmail: boolean) {
  const p = person(key);
  const uid = p.id;
  const email = withEmail ? staffEmail(key) : null;
  await q(
    c,
    `insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
                             created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change)
     values ('00000000-0000-0000-0000-000000000000', $1, 'authenticated', 'authenticated', $2, '', now(),
             '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '')
     on conflict (id) do nothing`,
    [uid, email],
  );
  if (email) {
    await q(
      c,
      `insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
       values ($1::text, $1::uuid, jsonb_build_object('sub', $1::text, 'email', $2::text, 'email_verified', true), 'email', now(), now(), now())
       on conflict do nothing`,
      [uid, email],
    );
  }
  // The made-up phone (sealed as the API would store it) and sensitive profile, so the browser
  // tests can prove no screen ever shows them.
  await q(
    c,
    `insert into public.users (id, first_name, city_id, kind, status, phone_enc, phone_hash)
     values ($1, $2, (select id from public.cities where slug = 'nairobi'), 'member', 'active', convert_to($3, 'UTF8'), $4)
     on conflict (id) do update set status = 'active'`,
    [uid, p.first_name, p.phone, `b21-${p.phone_hash}`],
  );
  const sens = world.tables.user_sensitive.find((x) => x.user_id === uid);
  if (sens) {
    await q(
      c,
      `insert into public.user_sensitive (user_id, allergies, intolerances, diet, faith_rules, date_of_birth)
       values ($1, $2, $3, $4, $5, $6) on conflict (user_id) do nothing`,
      [uid, sens.allergies, sens.intolerances, sens.diet, sens.faith_rules, sens.date_of_birth],
    );
  }
  return uid;
}

async function seed(c: pg.Client) {
  // People ---------------------------------------------------------------------------------------
  for (const s of STAFF) {
    const uid = await account(c, s.key, true);
    await q(c, `insert into public.staff_roles (user_id, role) values ($1, $2) on conflict do nothing`, [uid, s.role]);
  }
  await account(c, MEMBER, true);
  for (const k of PEOPLE) await account(c, k, false);
  const nairobi = (await q(c, `select id from public.cities where slug = 'nairobi'`)).rows[0].id as string;

  // Sources ----------------------------------------------------------------------------------------
  const sources = [
    { k: "fx-tickets", type: "site", name: "Nairobi ticket listings (fixture)", url: "https://tickets.example.test", tier: 2, rel: 0.9, lic: "public_page" },
    { k: "fx-vendor", type: "vendor", name: "Maps data vendor (fixture)", url: "https://vendor.example.test", tier: 3, rel: 0.6, lic: "vendor" },
    { k: "fx-posters", type: "form", name: "Forwarded posters (fixture)", url: "whatsapp:poster-intake", tier: 3, rel: 0.4, lic: "ours" },
    { k: "fx-social", type: "social_account", name: "Curated promoter accounts (fixture)", url: "@fixture.promoters", tier: 3, rel: 0.75, lic: "public_page" },
  ];
  for (const s of sources) {
    await q(
      c,
      `insert into public.sources (id, key, type, name, url_or_handle, risk_tier, reliability, licence_class)
       values ($1, $2, $3, $4, $5, $6, $7, $8)
       on conflict (id) do update set paused = false, opted_out = false, human_only = false`,
      [id(`source:${s.k}`), s.k, s.type, s.name, s.url, s.tier, s.rel, s.lic],
    );
  }
  const src = (k: string) => id(`source:${k}`);

  // Places: 40 fixture venues live, from the vendor source -------------------------------------------
  const venues = world.tables.places.slice(0, 40);
  // Demo rows that an earlier `--remove` could only set to removed come back live (the removed-row
  // guard lets the staff actions, and this demo seed, through).
  await q(c, `select set_config('tonightly.admin_listing', 'on', true)`);
  await q(c, `select set_config('tonightly.source', 'fx-vendor', true)`);
  for (const v of venues) {
    await q(
      c,
      `insert into public.places (id, name, category, subcategory, location, address, phone, website, status, price_band, listing_status, source_ids, last_seen)
       values ($1, $2, $3, $4, extensions.st_setsrid(extensions.st_makepoint($6, $5), 4326)::extensions.geography, $7, $8, $9, 'open', $10, 'live', '{}', now())
       on conflict (id) do update set listing_status = 'live' where public.places.listing_status <> 'live'`,
      [v.id, v.name, v.category, v.subcategory, v.location.lat, v.location.lng, v.address, v.phone, v.website, v.price_band],
    );
  }
  // A duplicate to merge.
  const dupOf = venues[3]!;
  await q(
    c,
    `insert into public.places (id, name, category, location, address, status, listing_status, source_ids)
     values ($1, $2, $3, extensions.st_setsrid(extensions.st_makepoint($5, $4), 4326)::extensions.geography, $6, 'open', 'live', '{}')
     on conflict (id) do update set listing_status = 'live' where public.places.listing_status <> 'live'`,
    [id("place:duplicate"), `${dupOf.name} `.trim() + " (Westlands branch?)", dupOf.category, dupOf.location.lat, dupOf.location.lng, dupOf.address],
  );
  await q(c, `select set_config('tonightly.source', '', true)`);

  // Events: 12 live fixture events, from the ticket source ---------------------------------------------
  const live = world.tables.events.filter((e) => e.place_id && venues.some((v) => v.id === e.place_id)).slice(0, 12);
  for (const e of live) {
    await q(
      c,
      `insert into public.events (id, title, category, starts_at, ends_at, place_id, listing_status, label, status, city_id, organiser_name, price_from_minor, last_checked)
       values ($1, $2, $3, $4, $5, $6, 'live', 'found', 'scheduled', $7, $8, $9, now() - interval '3 days')
       on conflict (id) do update set listing_status = 'live' where public.events.listing_status <> 'live'`,
      [e.id, e.title, e.category === "other" ? "events" : e.category, e.starts_at, e.ends_at, e.place_id, nairobi, e.organiser, e.price_from_minor],
    );
  }

  // The queue: 8 posters, 50 events, 10 new venues, 2 venue changes (70 items) ---------------------------
  let n = 0;
  async function item(key: string, kind: string, fields: Record<string, unknown>, evidence: Record<string, unknown>, opts: {
    source: string; reasons: string[]; confidence: number; urgent?: boolean; matchId?: string; matchScore?: number; dueH?: number;
  }) {
    n++;
    await q(
      c,
      `insert into public.candidates (id, kind, fields, evidence, source_id, confidence, confidence_parts, match_id, match_score, decision, fetched_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'queued', now() - interval '40 minutes')
       on conflict (id) do nothing`,
      [id(`cand:${key}`), kind, JSON.stringify(fields), JSON.stringify(evidence), opts.source, opts.confidence,
        JSON.stringify({ source_reliability: 0.75, field_completeness: 0.8, cross_source_agreement: 0.5 }), opts.matchId ?? null, opts.matchScore ?? null],
    );
    await q(
      c,
      `insert into public.verification_queue (id, candidate_id, reason_codes, urgent, due_by)
       values ($1, $2, $3, $4, now() + make_interval(mins => $5::int))
       on conflict (id) do nothing`,
      [id(`queue:${key}`), id(`cand:${key}`), opts.reasons, opts.urgent ?? false, Math.round((opts.dueH ?? 8) * 60)],
    );
  }

  const KNOWN_FLAGS = new Set(["payment_to_personal_number", "age_18_imagery", "private_party_like", "children", "free_at_new_venue", "paid_business_event_unknown_organiser"]);
  for (const [i, p] of world.posters.entries()) {
    const startsH = 20 + i * 9; // the first few start within 48 hours
    const flags = p.expected.flags.filter((f) => KNOWN_FLAGS.has(f));
    const text = `${p.expected.title}\n${p.expected.venue_text}\n${p.expected.date}${p.expected.start_time ? ` from ${p.expected.start_time}` : ""}\n` +
      `${p.expected.price_from_minor ? `Entry KSh ${p.expected.price_from_minor / 100}` : "Free entry"}\nBy ${p.expected.organiser}\n${p.note}`;
    await item(`poster:${p.id}`, "event", {
      title: p.expected.title, category: "nightlife", starts_at: at(startsH), venue_text: p.expected.venue_text,
      organiser_name: p.expected.organiser, price_from_minor: p.expected.price_from_minor, age_limit: p.expected.age_limit,
    }, {
      text, poster_url: `https://posters.example.test/${p.file}`,
      fields: { title: { quote: p.expected.title }, venue_text: { quote: p.expected.venue_text }, organiser_name: { quote: p.expected.organiser } },
    }, { source: src("fx-posters"), reasons: flags.length ? flags : ["mid_confidence"], confidence: 0.7, urgent: startsH <= 48, dueH: startsH <= 48 ? 2 : 10 });
  }

  const pool = world.tables.events.filter((e) => !live.some((l) => l.id === e.id)).slice(0, 50);
  for (const [i, e] of pool.entries()) {
    const venue = world.tables.places.find((v) => v.id === e.place_id);
    const startsH = 4 + i * 5;
    const isDup = i % 11 === 0 && live[i % live.length];
    const ticket = `https://tickets.example.test/e/${e.id.slice(0, 8)}`;
    await item(`event:${e.id}`, "event", {
      title: e.title, category: e.category === "other" ? "events" : e.category, starts_at: at(startsH), ends_at: at(startsH + 4),
      venue_text: venue ? `${venue.name}, ${venue.area}` : (e.venue_text ?? "Venue to be announced"),
      place_id: venue && venues.some((v) => v.id === venue.id) ? venue.id : undefined,
      organiser_name: e.organiser ?? undefined, price_from_minor: e.price_from_minor, ticket_url: ticket, source_url: ticket,
    }, {
      text: `${e.title}. ${venue ? `At ${venue.name}, ${venue.area}.` : ""} Tickets from KSh ${(e.price_from_minor ?? 0) / 100}. ${e.organiser ? `Presented by ${e.organiser}.` : ""}`,
      url: ticket,
      fields: { title: { quote: e.title }, ...(venue ? { venue_text: { quote: venue.name } } : {}), ...(e.organiser ? { organiser_name: { quote: e.organiser } } : {}) },
    }, {
      source: i % 3 === 0 ? src("fx-social") : src("fx-tickets"),
      reasons: i % 7 === 0 ? ["new_source"] : ["mid_confidence"],
      confidence: 0.6 + (i % 10) * 0.025,
      urgent: startsH <= 48,
      dueH: startsH <= 48 ? 2 : 12,
      matchId: isDup ? (live[i % live.length]!.id) : undefined,
      matchScore: isDup ? 0.78 : undefined,
    });
  }

  const newVenues = world.tables.places.slice(40, 50);
  for (const v of newVenues) {
    await item(`venue:${v.id}`, "place", {
      name: v.name, category: v.category, subcategory: v.subcategory, lat: v.location.lat, lng: v.location.lng,
      address: v.address, phone: v.phone, website: v.website, price_band: v.price_band,
    }, {
      text: `${v.name}\n${v.address}\n${v.description}`, url: v.website ?? undefined,
      fields: { name: { quote: v.name }, address: { quote: v.address } },
    }, { source: src("fx-vendor"), reasons: ["new_venue"], confidence: 0.72, dueH: 20 });
  }

  await item("change:closure", "venue_change", { place_id: venues[5]!.id, type: "closure_permanent", effective_date: at(-24).slice(0, 10) },
    { text: `${venues[5]!.name} has closed its doors. Thank you Nairobi for the years.`, fields: { type: { quote: "closed its doors" } } },
    { source: src("fx-social"), reasons: ["closure"], confidence: 0.8, dueH: 6 });
  await item("change:opening", "venue_change", { place_id: venues[6]!.id, type: "opening_soon", opens_on: at(24 * 20).slice(0, 10) },
    { text: `Coming soon: ${venues[6]!.name}, opening next month.`, fields: { type: { quote: "Coming soon" } } },
    { source: src("fx-social"), reasons: ["opening_soon"], confidence: 0.7, dueH: 30 });

  // Spot checks on two live events.
  for (const e of live.slice(0, 2)) {
    await q(c, `insert into public.spot_checks (id, item_table, item_id, source_id) values ($1, 'events', $2, $3) on conflict (id) do nothing`,
      [id(`spot:${e.id}`), e.id, src("fx-tickets")]);
  }

  // Takedowns: four clocks ------------------------------------------------------------------------------
  const takedowns = [
    { k: "legal", channel: "legal", legal: true, verified: false, hours: -21, subject: "Legal notice: remove our event photos", details: "Our client asks you to remove photographs of their event and its listing." },
    { k: "venue", channel: "venue_page", legal: false, verified: true, hours: -2, subject: `Please remove an old event at ${venues[2]!.name}`, details: "This event was cancelled months ago and still shows." },
    { k: "email", channel: "email", legal: false, verified: false, hours: -0.5, subject: "Stop reading our page", details: "Please do not read our promoter page again." },
    { k: "late", channel: "listing_button", legal: false, verified: false, hours: -25, subject: "Wrong phone number on a listing", details: "The phone number shown is not ours." },
  ];
  for (const t of takedowns) {
    await q(
      c,
      `insert into public.takedown_requests (id, channel, requester_verified, scope, targets, legal_notice, received_at, due_at, subject, details, link, request_type, relation, contact_type, place_id, requested_by, venue_kind)
       values ($1, $2, $3, 'item', $4, $5, $6, $6, $7, $8, $9, $10, $11, 'email', $12, $13, $14)
       on conflict (id) do nothing`,
      [id(`takedown:${t.k}`), t.channel, t.verified, JSON.stringify(t.k === "venue" ? [{ table: "events", id: live[0]!.id }] : []), t.legal,
        at(t.hours), t.subject, t.details, t.k === "email" ? "https://promoter.example.test/page" : null,
        t.k === "email" ? "stop_reading" : t.k === "late" ? "correct" : "remove_listing", t.k === "legal" ? "other" : "venue",
        // The b44v_01 check takedown_requests_venue_shape: a venue_page row needs a place, a requester and a kind.
        t.k === "venue" ? venues[2]!.id : null, t.k === "venue" ? person(PEOPLE[0]!).id : null, t.k === "venue" ? "remove_event" : null],
    );
  }

  // Takes and reports -----------------------------------------------------------------------------------
  const [w, o, a] = PEOPLE.map((k) => person(k).id) as [string, string, string];
  const takes = [
    { k: "t1", author: w, place: venues[0]!.id, overall: 1.5, body: "Rude staff and the bill had items we never ordered." },
    { k: "t2", author: o, place: venues[1]!.id, overall: 4.5, body: "Great nyama choma, slow on a Friday but worth it." },
    { k: "t3", author: a, place: venues[2]!.id, overall: 2, body: "Call me on my number for a better place, cheap drinks here!!" },
  ];
  for (const t of takes) {
    await q(c, `insert into public.takes (id, place_id, author_id, overall, body, status) values ($1, $2, $3, $4, $5, 'live') on conflict (id) do nothing`,
      [id(`take:${t.k}`), t.place, t.author, t.overall, t.body]);
  }
  const reports = [
    { k: "r1", by: o, table: "takes", target: id("take:t1"), reason: "The venue says this is false" },
    { k: "r2", by: w, table: "takes", target: id("take:t3"), reason: "spam" },
    { k: "r3", by: w, table: "users", target: a, reason: "spam account" },
  ];
  for (const r of reports) {
    await q(c, `insert into public.reports (id, reporter_id, target_table, target_id, reason) values ($1, $2, $3, $4, $5) on conflict (id) do nothing`,
      [id(`report:${r.k}`), r.by, r.table, r.target, r.reason]);
  }

  // Claims: one from the app, one from the site ---------------------------------------------------------
  await q(c, `insert into public.venue_claims (id, place_id, user_id, method, terms_version, channel)
              values ($1, $2, $3, 'code', 'v1', 'app') on conflict (id) do nothing`, [id("claim:app"), venues[7]!.id, o]);
  await q(c, `insert into public.venue_claims (id, channel, venue_name, area, claimant_name, role, contact_type, consent_version, venue_link)
              values ($1, 'site', $2, 'Westlands', 'Test Owner (fixture)', 'owner', 'email', 'v1', 'https://venue.example.test/about')
              on conflict (id) do nothing`, [id("claim:site"), venues[8]!.name]);

  // Bookings that need the desk -------------------------------------------------------------------------
  const organiser = w;
  for (const k of ["b1", "b2", "b3"]) {
    await q(c, `insert into public.plans (id, organiser_id, city_id, link_code, status) values ($1, $2, $3, $4, 'booking') on conflict (id) do nothing`,
      [id(`plan:desk:${k}`), organiser, nairobi, `b21demo${k}`]);
  }
  const bookings = [
    { k: "b1", state: "human_review", place: venues[9]!.id, slotH: 6, code: "TNL-B21A" },
    { k: "b2", state: "no_reply", place: venues[10]!.id, slotH: 8, code: "TNL-B21B" },
    { k: "b3", state: "send_failed", place: venues[11]!.id, slotH: 26, code: "TNL-B21C" },
  ];
  for (const b of bookings) {
    await q(
      c,
      `insert into public.bookings (id, plan_id, place_id, requested_by, attempt, route, state, requested_slot, acceptable_window, party_size, table_name, code, hard_stop_at, message_count)
       values ($1, $2, $3, $4, 1, 'whatsapp', $5, $6, tstzrange($6::timestamptz - interval '30 minutes', $6::timestamptz + interval '60 minutes'), 6, 'Wanjiru', $7, $6::timestamptz - interval '2 hours', 2)
       on conflict (id) do nothing`,
      [id(`booking:${b.k}`), id(`plan:desk:${b.k}`), b.place, organiser, b.state, at(b.slotH), b.code],
    );
  }

  // Cost, agents and pauses -----------------------------------------------------------------------------
  const today = new Date(now + 3 * H).toISOString().slice(0, 10);
  for (const [service, spend, cap] of [["model_small", 1_200_000, 5_000_000], ["model_large", 3_800_000, 5_000_000], ["web_search", 5_100_000, 5_000_000], ["whatsapp", 900_000, 5_000_000]] as const) {
    const state = spend >= cap ? "tripped" : spend >= cap * 0.7 ? "warn_70" : "ok";
    await q(c, `insert into public.budget_days (day, service, spend_micro_usd, cap_micro_usd, breaker_state) values ($1, $2, $3, $4, $5)
                on conflict (day, service) do nothing`, [today, service, spend, cap, state]);
  }
  for (let i = 0; i < 24; i++) {
    const agent = ["finder", "finder", "finder", "booking", "suggest", "extraction"][i % 6]!;
    await q(c, `insert into public.agent_runs (id, agent, trigger, level_used, cost_micro_usd, latency_ms, outcome, started_at)
                values ($1, $2, 'fixture', 1, $3, $4, $5, now() - make_interval(mins => $6::int)) on conflict (id) do nothing`,
      [id(`run:${i}`), agent, 400 + i * 150, 900 + i * 80, i % 9 === 0 ? "failed" : "ok", i * 40]);
  }
  await q(c, `insert into public.agent_pauses (id, scope, target, set_by, reason) values ($1, 'venue', $2, $3, 'Venue asked us to stop sending booking requests this week')
              on conflict (id) do nothing`, [id("pause:venue"), venues[12]!.id, person("wairimu").id]);

  console.log(`Seeded: ${STAFF.length} staff, 1 member, ${venues.length + 1} places, ${live.length} events, ${n} queue items, ${takedowns.length} takedowns, ${reports.length} reports, 2 claims, ${bookings.length} bookings.`);
  console.log(`Sign in at http://127.0.0.1:5186 with ${STAFF.map((s) => `${staffEmail(s.key)} (${s.role})`).join(", ")}; the code arrives at http://127.0.0.1:54424.`);
}

/**
 * Best effort: deletes what can be deleted and hides the rest. Places with venue changes or
 * bookings, and venue changes themselves, cannot be hard-deleted (B08: append-only proof); those
 * places are set to removed and the demo sources are paused. Audit rows stay.
 */
async function removeAll(c: pg.Client) {
  const mine = ["fx-tickets", "fx-vendor", "fx-posters", "fx-social"].map((k) => id(`source:${k}`));
  const people = [...STAFF.map((s) => s.key), MEMBER, ...PEOPLE].map((k) => person(k).id);
  const tryQ = async (text: string, values: unknown[] = []) => {
    await q(c, "savepoint rm");
    try {
      const r = await q(c, text, values);
      await q(c, "release savepoint rm");
      return r.rowCount ?? 0;
    } catch {
      await q(c, "rollback to savepoint rm");
      return -1;
    }
  };
  await q(c, `delete from public.verification_queue where candidate_id in (select id from public.candidates where source_id = any($1::uuid[]))`, [mine]);
  await q(c, `delete from public.candidates where source_id = any($1::uuid[])`, [mine]);
  await q(c, `delete from public.spot_checks where source_id = any($1::uuid[])`, [mine]);
  const plans = [id("plan:desk"), ...["b1", "b2", "b3"].map((k) => id(`plan:desk:${k}`))];
  await q(c, `delete from public.bookings where plan_id = any($1::uuid[])`, [plans]);
  await q(c, `delete from public.plans where id = any($1::uuid[])`, [plans]);
  await q(c, `delete from public.reports where id = any($1::uuid[])`, [["r1", "r2", "r3"].map((k) => id(`report:${k}`))]);
  await q(c, `delete from public.takes where id = any($1::uuid[])`, [["t1", "t2", "t3"].map((k) => id(`take:${k}`))]);
  await q(c, `delete from public.venue_claims where id = any($1::uuid[])`, [[id("claim:app"), id("claim:site")]]);
  await q(c, `delete from public.takedown_requests where id = any($1::uuid[])`, [["legal", "venue", "email", "late"].map((k) => id(`takedown:${k}`))]);
  await q(c, `delete from public.agent_pauses where id = $1`, [id("pause:venue")]);
  await q(c, `delete from public.agent_runs where trigger = 'fixture'`);

  const events = (await q(c, `select id from public.events where id = any($1::uuid[])
                                union select event_id from public.event_sources where source_id = any($2::uuid[])`,
    [world.tables.events.map((e) => e.id), mine])).rows.map((r) => r.id as string);
  await q(c, `delete from public.event_sources where event_id = any($1::uuid[])`, [events]);
  let hidden = 0;
  for (const e of events) {
    if ((await tryQ(`delete from public.events where id = $1`, [e])) < 0) {
      await q(c, `update public.events set listing_status = 'removed' where id = $1`, [e]);
      hidden++;
    }
  }
  const places = (await q(c, `select id from public.places where id = any($1::uuid[]) or id = $2
                                union select place_id from public.place_field_values where source_id = any($3::uuid[])`,
    [world.tables.places.slice(0, 40).map((v) => v.id), id("place:duplicate"), mine])).rows.map((r) => r.id as string);
  await q(c, `delete from public.venue_staff where place_id = any($1::uuid[])`, [places]);
  for (const pl of places) {
    if ((await tryQ(`delete from public.places where id = $1`, [pl])) < 0) {
      await q(c, `update public.places set listing_status = 'removed' where id = $1`, [pl]);
      hidden++;
    }
  }
  for (const sid of mine) {
    if ((await tryQ(`delete from public.sources where id = $1`, [sid])) < 0) await q(c, `update public.sources set paused = true where id = $1`, [sid]);
  }
  for (const uid of people) await tryQ(`delete from auth.users where id = $1`, [uid]);
  console.log(`Removed the b21 demo rows (${hidden} listings could only be set to removed; audit rows stay: they are append-only).`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
