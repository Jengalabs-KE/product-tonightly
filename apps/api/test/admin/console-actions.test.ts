/**
 * Every console action through `POST /admin/actions/{name}` on the real database: it does its work, the audit
 * row names the signed-in staff member, and the database itself refuses a wrong role even with the route's
 * own check out of the way. All names, places and numbers are made up.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminApp, buildAdminCall } from "../../src/modules/admin";
import { consoleActions } from "../../src/modules/admin/console";
import { signIn, testEnv, type TestEnv } from "../helpers";
import { ANON_KEY, AUTH_URL, authFetch, staffToken } from "./fake-auth";
import { samples, STAFF_ROLES } from "./samples";

type Name = keyof typeof consoleActions;
type Role = (typeof STAFF_ROLES)[number];
type Body = { ok: boolean; result?: unknown; error?: { code: string; message: string } };

const R = "A reason for the test";
const short = () => randomUUID().slice(0, 8);

let env: TestEnv;
let app: ReturnType<typeof adminApp>;
const staff = {} as Record<Role | "moderator2" | "member", string>;
let city: string;
let area: string;
let vendor: string;
/** Actions that have run and left their audit row. */
const done = new Set<string>();

beforeAll(async () => {
  env = await testEnv();
  app = adminApp(env.deps, { auth: { url: AUTH_URL, anonKey: ANON_KEY }, fetch: authFetch });
  for (const who of [...STAFF_ROLES, "moderator2", "member"] as const) {
    staff[who] = (await signIn(env)).userId;
    if (who !== "member") await env.admin.sql`insert into public.staff_roles (user_id, role) values (${staff[who]}, ${who.replace("2", "")})`;
  }
  const slug = `test-staff-${short()}`;
  city = await id(`insert into public.cities (slug, name, country, time_zone, currency) values ('${slug}', 'Test Staff City', 'KE', 'Africa/Nairobi', 'KES') returning id`);
  area = await id(`insert into public.areas (city_id, slug, name) values ('${city}', '${slug}', 'Test Staff Area') returning id`);
  vendor = await id(`insert into public.sources (key, type, name, url_or_handle, risk_tier, reliability, licence_class)
    values ('${slug}', 'vendor', 'Test vendor', 'https://${slug}.example.test', 3, 0.6, 'vendor') returning id`);
});
afterAll(async () => env.close());

const rows = async <T>(text: string): Promise<T[]> => (await env.admin.sql.unsafe(text)) as unknown as T[];
async function id(text: string): Promise<string> {
  return (await rows<{ id: string }>(text))[0]!.id;
}
const place = (tag = "") =>
  id(`insert into public.places (name, category, location, city_id, area_id, listing_status, currency, last_verified)
      values ('Test Staff Bar ${short()}${tag}', 'drinks', extensions.st_setsrid(extensions.st_makepoint(36.8, -1.27), 4326)::extensions.geography,
              '${city}', '${area}', 'live', 'KES', now() - interval '1 day') returning id`);
const event = async () =>
  id(`insert into public.events (title, category, starts_at, city_id, place_id, listing_status, label)
      values ('Test Staff Night ${short()}', 'events', now() + interval '1 day', '${city}', '${await place()}', 'live', 'found') returning id`);

async function post(who: keyof typeof staff, name: string, input: unknown): Promise<{ status: number; body: Body }> {
  const res = await app.request(`http://api.test/admin/actions/${name}`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${await staffToken(staff[who])}` },
    body: JSON.stringify(input),
  });
  return { status: res.status, body: (await res.json()) as Body };
}

/** Runs an action that must succeed and must add exactly one staff audit row, naming who did it. */
async function run(who: keyof typeof staff, name: Name, input: Record<string, unknown>, audit = `admin.${name}`): Promise<Record<string, unknown>> {
  const [last] = await rows<{ seq: number }>(`select coalesce(max(seq), 0)::int as seq from public.audit_log`);
  const r = await post(who, name, input);
  expect(r, `${name}: ${r.body.error?.message}`).toMatchObject({ status: 200, body: { ok: true } });
  const logged = await rows<{ action: string; actor: string; role: string }>(
    `select action, actor, detail ->> 'staff_role' as role from public.audit_log where seq > ${last!.seq} and action like 'admin.%'`);
  expect(logged, name).toEqual([{ action: audit, actor: staff[who], role: who.replace("2", "") }]);
  done.add(name);
  return (r.body.result ?? {}) as Record<string, unknown>;
}

async function refusedBy(who: keyof typeof staff, name: Name, input: Record<string, unknown>, code: string): Promise<void> {
  expect((await post(who, name, input)).body, `${name} as ${who}`).toMatchObject({ ok: false, error: { code } });
}

describe("each action works through the API and is logged under the person who did it", () => {
  it("the verification queue", async () => {
    const item = async (title: string) => {
      const cand = await id(`insert into public.candidates (kind, fields, evidence, source_id, confidence, decision)
        values ('event', '${JSON.stringify({ title, category: "events", venue_text: "Test Staff Bar", starts_at: new Date(Date.now() + 86_400_000).toISOString() })}', '{}', '${vendor}', 0.75, 'queued') returning id`);
      return id(`insert into public.verification_queue (candidate_id, reason_codes, due_by) values ('${cand}', '{mid_confidence}', now() + interval '2 hours') returning id`);
    };
    const itemId = await item("Test first title");
    await run("curator", "queue.take", { itemId });
    await run("curator", "queue.release", { itemId });
    await run("ops", "queue.decide", { itemId, decision: "edit_publish", edits: { title: "Test edited title" } });
    expect(await rows(`select 1 from public.events where title = 'Test edited title' and listing_status = 'live'`)).not.toHaveLength(0);
    await refusedBy("curator", "queue.decide", { itemId, decision: "reject", reason: R }, "conflict");
    const checkId = await id(`insert into public.spot_checks (item_table, item_id, source_id) values ('events', gen_random_uuid(), '${vendor}') returning id`);
    await run("curator", "queue.spotCheck", { checkId, correct: false, errorType: "wrong date" }, "admin.queue.spot_check");
    expect(await rows(`select correct, checked_by from public.spot_checks where id = '${checkId}'`)).toEqual([{ correct: false, checkedBy: staff.curator }]);
  });

  it("places, events, series and claims", async () => {
    const [a, b, e] = [await place(), await place(), await event()];
    await run("curator", "place.edit", { placeId: a, changes: { phone: "+254700000123" }, reason: R });
    expect(await rows(`select phone from public.places where id = '${a}'`)).toEqual([{ phone: "+254700000123" }]);
    await run("curator", "placeKind.set", { placeId: a, kind: "bar" }, "admin.place_kind.set");
    // pxl6r: a source's address is shown once staff mark it, and no longer when they take the mark off.
    const url = "https://a-source-said.example/";
    const shown = async () => (await rows<{ shown: string | null }>(`select private.place_website_shown('${a}') as shown`))[0]!.shown;
    await env.admin.sql.unsafe(`update public.places set website = '${url}' where id = '${a}'`);
    expect(await shown()).toBeNull();
    await run("curator", "place.websiteCheck", { placeId: a, url, own: true, reason: R });
    expect(await shown()).toBe(url);
    await refusedBy("curator", "place.websiteCheck", { placeId: a, url: "https://another.example/", own: true, reason: R }, "conflict");
    await run("ops", "place.websiteCheck", { placeId: a, url, own: false, reason: R });
    expect(await shown()).toBeNull();
    const m = await run("ops", "merge.create", { kind: "place", keptId: a, mergedId: b, reason: R });
    await run("ops", "merge.undo", { mergeId: m.merge_id, reason: R });
    await run("curator", "listing.status", { table: "places", id: b, status: "hidden", reason: R });
    expect(await rows(`select listing_status from public.places where id = '${b}'`)).toEqual([{ listingStatus: "hidden" }]);
    await run("curator", "event.edit", { eventId: e, changes: { status: "cancelled" }, reason: R });
    const s = await run("curator", "series.save", { seriesId: null, fields: { title: "Test monthly market", usual_month: 3 } }, "admin.series.create");
    await run("curator", "series.save", { seriesId: s.id, fields: { usual_month: 4 } }, "admin.series.edit");
    const claimId = await id(`insert into public.venue_claims (place_id, user_id, method, terms_version, channel)
      values ('${a}', '${staff.member}', 'code', 'v1', 'app') returning id`);
    await refusedBy("curator", "claim.decide", { claimId, decision: "verify", reason: R }, "conflict");
    expect(await rows(`select status from public.venue_claims where id = '${claimId}'`)).toEqual([{ status: "pending" }]);
    await run("curator", "claim.decide", { claimId, decision: "verify", checkedAnotherWay: true, reason: R }, "admin.claim.verify");
  });

  it("reports: the version staff read must match to the microsecond, and it does", async () => {
    const report = (table: string, target: string, reason: string) =>
      id(`insert into public.reports (reporter_id, target_table, target_id, reason) values ('${staff.member}', '${table}', ${target}, '${reason}') returning id`);
    const seen = async (r: string) => (await rows<{ seen: string }>(`select to_json(updated_at) #>> '{}' as seen from public.reports where id = '${r}'`))[0]!.seen;
    const reportId = await report("places", `'${await place()}'`, "wrong_hours");
    await env.admin.sql.unsafe(`alter table public.reports disable trigger user`);
    await env.admin.sql.unsafe(`update public.reports set updated_at = '2026-12-01T10:00:00.123456+00:00' where id = '${reportId}'`);
    await env.admin.sql.unsafe(`alter table public.reports enable trigger user`);
    await refusedBy("moderator", "report.decide", { reportId, action: "hide", reason: R, seen: "2026-12-01T10:00:00.123+00:00" }, "conflict");
    await run("moderator", "report.decide", { reportId, action: "hide", reason: R, seen: await seen(reportId) });
    await env.admin.sql.unsafe(`update public.reports set appeal_state = 'requested' where id = '${reportId}'`);
    await refusedBy("moderator", "report.appeal", { reportId, outcome: "upheld", reason: R }, "forbidden");
    await run("moderator2", "report.appeal", { reportId, outcome: "overturned", reason: R });

    const words = await report("plan_guest_words", "gen_random_uuid()", "hate");
    await env.admin.sql.unsafe(`insert into public.plan_guest_word_reports (report_id, plan_id, guest_id, text, written_at)
      values ('${words}', gen_random_uuid(), gen_random_uuid(), 'Made-up words', now())`);
    await run("moderator", "report.decide", { reportId: words, action: "dismiss", reason: R, seen: await seen(words) });
    await run("moderator", "report.removeWords", { reportId: words, reason: R });
    expect(await rows(`select text from public.plan_guest_word_reports where report_id = '${words}'`)).toEqual([{ text: null }]);
  });

  it("takedowns", async () => {
    const requestId = await id(`insert into public.takedown_requests (channel, scope, legal_notice, due_at) values ('email', 'item', false, now()) returning id`);
    const e = await event();
    await run("curator", "takedown.targets", { requestId, targets: [{ table: "events", id: e }, "https://tickets.example.test/x"] });
    await run("curator", "takedown.act", { requestId, action: "hide" }, "admin.takedown.hide");
    await run("curator", "takedown.act", { requestId, action: "remove", reason: "The organiser asked", optoutPattern: `t-${short()}.example.test`, optoutScope: "domain" }, "admin.takedown.remove");
    await run("curator", "takedown.replySent", { requestId }, "admin.takedown.reply_sent");
    expect(await rows(`select listing_status from public.events where id = '${e}'`)).toEqual([{ listingStatus: "removed" }]);
  });

  it("pauses and the bookings desk", async () => {
    const p = await run("ops", "pause.set", { scope: "venue", target: await place(), reason: R, until: new Date(Date.now() + 3_600_000).toISOString() });
    await run("ops", "pause.lift", { pauseId: p.id, reason: R });
    const booking = async (state: string, demo: boolean) => {
      const [plan, venue] = [
        await id(`insert into public.plans (organiser_id, city_id, link_code, status) values ('${staff.member}', '${city}', 'fx${short()}', 'booking') returning id`),
        await place(demo ? " (demo)" : ""),
      ];
      if (demo) await env.admin.sql.unsafe(`insert into public.demo_venues (place_id, script, added_by) values ('${venue}', 'silent', 'script')`);
      const [b] = await rows<{ id: string; v: number; slot: string }>(
        `insert into public.bookings (plan_id, place_id, requested_by, attempt, route, state, requested_slot, party_size, code, demo, agent_memory)
         values ('${plan}', '${venue}', '${staff.member}', 1, 'whatsapp', '${state}', now() + interval '6 hours', 4, 'TNL-${short().slice(0, 6).toUpperCase()}', ${demo},
                 ${demo ? `'{"state":"waiting","version":3,"timerSeq":2,"timers":[],"pendingSends":[]}'` : "null"})
         returning id, state_version as v, to_json(requested_slot) #>> '{}' as slot`);
      return b!;
    };
    const desk = await booking("human_review", false);
    await run("ops", "booking.resolve", { bookingId: desk.id, outcome: "confirm", expectedVersion: desk.v, slot: desk.slot, note: R });
    expect(await rows(`select state, confirmed_by from public.bookings where id = '${desk.id}'`)).toEqual([{ state: "confirmed", confirmedBy: "human" }]);
    const agent = await booking("waiting", true);
    await run("ops", "booking.takeOver", { bookingId: agent.id, expectedVersion: agent.v }, "admin.booking.take_over");
    await run("ops", "booking.release", { bookingId: agent.id, expectedVersion: agent.v + 1 });
  });

  it("cost, sources, opt-outs, switches and staff roles", async () => {
    const today = new Date(Date.now() + 3 * 3_600_000).toISOString().slice(0, 10);
    const service = `test_${short()}`;
    await env.admin.sql.unsafe(`insert into public.budget_days (day, service, spend_micro_usd, cap_micro_usd) values ('${today}', '${service}', 0, 5000000)`);
    await run("founder", "budget.cap", { day: today, service, capMicroUsd: 10_000_000, reason: R });
    expect(await rows(`select cap_micro_usd as cap, day::text as day from public.budget_days where service = '${service}'`)).toEqual([{ cap: 10_000_000, day: today }]);
    await run("curator", "source.update", { sourceId: vendor, changes: { paused: true, risk_tier: 4 }, reason: R });
    await refusedBy("ops", "source.update", { sourceId: vendor, changes: { paused: false }, reason: R }, "forbidden");
    await run("founder", "source.purge", { sourceId: vendor, reason: R });
    await run("curator", "optout.add", { pattern: `never-${short()}.example.test`, scope: "domain", reason: R });
    const [c] = await rows<{ slug: string }>(`select slug from public.cities where id = '${city}'`);
    await run("founder", "switch.set", { scope: `city:${c!.slug}`, key: "vendor_review_text", on: true, reason: R });
    expect(await rows(`select value from public.app_config where scope = 'city:${c!.slug}' and key = 'vendor_review_text'`)).toEqual([{ value: true }]);
    const own = `own.web.t${short()}`;
    const sourceId = await id(`insert into public.sources (key, type, name, url_or_handle, licence_class, risk_tier, paused, market_switches)
      values ('${own}', 'own', 'Test own pages', 'https://web.example.test#${own}', 'own_collected', 4, true, '{}') returning id`);
    await env.admin.sql.unsafe(`insert into public.own_sources (source_id, platform, kinds, credit_label) values ('${sourceId}', 'web', '{places}', 'Test web pages')`);
    await run("curator", "own.takedown", { sourceId, kind: "place", itemId: await place(), reason: R });
    const email = `zuri-${short()}@staff.example.test`;
    const added = await run("founder", "staff.add", { email, firstName: "Zuri", role: "curator" });
    expect(await rows(`select u.first_name, a.email from public.users u join auth.users a on a.id = u.id where u.id = '${String(added.user_id)}'`)).toEqual([{ firstName: "Zuri", email }]);
    await refusedBy("ops", "staff.add", { email: `not-${email}`, firstName: "Zuri", role: "curator" }, "forbidden");
    await run("founder", "staff.set", { userId: staff.member, role: "curator", grant: true }, "admin.staff.grant");
    await run("founder", "staff.set", { userId: staff.member, role: "curator", grant: false }, "admin.staff.revoke");
  });

  it("the hand check and area advisories", async () => {
    await place();
    await run("curator", "handCheck.draw", { cityId: city, size: 5 }, "admin.hand_check.draw");
    const itemId = await id(`select i.id from public.hand_check_items i join public.places p on p.id = i.place_id where p.city_id = '${city}' limit 1`);
    await run("ops", "handCheck.record", { itemId, isOpen: true, rightSpot: true, rightCategory: false, hoursRight: true }, "admin.hand_check.record");
    const today = new Date(Date.now() + 3 * 3_600_000).toISOString().slice(0, 10);
    const a = await run("ops", "advisory.raise", { areaId: area, firstDay: today, lastDay: today, level: "warn", message: "A made-up march for the test" });
    expect(await rows(`select first_day::text as first from public.area_advisories where id = '${String(a.id)}'`)).toEqual([{ first: today }]);
    await run("founder", "advisory.lift", { advisoryId: a.id, reason: R });
  });

  it("editorial picks", async () => {
    const month = `${new Date(Date.now() + 3 * 3_600_000).toISOString().slice(0, 7)}-01`;
    const picks: string[] = [];
    for (let i = 0; i < 10; i++) picks.push((await run("curator", "editorial.add", { areaId: area, month, placeId: await place(), reason: "A made-up reason for this pick" })).id as string);
    await run("curator", "editorial.edit", { pickId: picks[0], reason: "Another made-up reason here" });
    await run("curator", "editorial.publish", { areaId: area, month });
    await run("founder", "editorial.unpublish", { areaId: area, month, why: R });
    await run("curator", "editorial.remove", { pickId: picks[0], why: R });
  });

  it("Trending: ops run the job, a curator reads the list and publishes, a moderator cannot", async () => {
    const itemId = await place();
    const ran = await post("ops", "trending.refresh", {});
    expect(ran).toMatchObject({ status: 200, body: { ok: true } });
    expect(ran.body.result).toBeTypeOf("object");
    for (const who of ["curator", "moderator", "member"] as const) expect((await post(who, "trending.refresh", {})).status, who).toBe(403);
    const reasons = [{ signal: "save", count: 5 }];
    await env.admin.sql.unsafe(`select ranking.store_trending(date_trunc('hour', now()),
      '${JSON.stringify([{ kind: "place", id: itemId, cityId: city, rank: 1, score: 9.5, reasons, total: 5, last24h: 5, isNew: false }])}'::jsonb,
      '${JSON.stringify([{ kind: "place", id: itemId, why: "entered", reasonText: "New on the list at #1" }])}'::jsonb)`);
    const list = await post("curator", "trending.list", { status: "waiting", cityId: city });
    // The names the console's page reads (apps/admin/src/server/trending.ts, fromRow).
    expect(list.body.result).toMatchObject([{ kind: "place", item_id: itemId, city_id: city, reason_text: "New on the list at #1", status: "waiting", on_list: true }]);
    done.add("trending.list"); // A read: no audit row, as on the console's own stand-in.
    const entryId = (list.body.result as { id: string }[])[0]!.id;
    await run("curator", "trending.decide", { entryId, decision: "publish" }, "admin.trending.publish");
    await refusedBy("curator", "trending.decide", { entryId, decision: "publish" }, "conflict");
  });

  it("no action was left out above", () => {
    expect([...done].sort()).toEqual(Object.keys(consoleActions).sort());
  });
});

describe("the database refuses a wrong role by itself, with the route's own check out of the way", () => {
  for (const name of Object.keys(consoleActions) as Name[]) {
    it(name, async () => {
      const call = buildAdminCall.bind(null, name);
      const input = samples(randomUUID())[name];
      const wrong = [...STAFF_ROLES.filter((r) => !(consoleActions[name].roles as readonly string[]).includes(r)), "member"] as const;
      for (const who of wrong) {
        const { text, values } = call(staff[who], input);
        await expect(env.deps.db.service(staff[who], (tx) => tx.unsafe(text, values)), `${name} as ${who}`).rejects.toMatchObject({ code: "42501" });
      }
    });
  }
});
