/** The event and the list of events say where the event was found: "via NAME". Made-up data. Needs the test database. */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminApp } from "../../src/modules/admin";
import { eventSources } from "../../src/modules/places/event-source";
import { ANON_KEY, AUTH_URL, authFetch, staffToken } from "../admin/fake-auth";
import { caller, seedEvent, seedPlaces, signIn, testEnv, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => {
  // These finds hold a link and nothing else: the real reader (event-source-orders.test.ts) must not meet them.
  if (finds.length) await env.admin.sql`delete from public.discovery_items where id = any(${finds})`;
  await env.close();
});
const finds: string[] = [];

async function source(type: "partner" | "feed", name: string, reliability = 0.9) {
  const key = `via-${randomUUID().slice(0, 8)}`;
  const [s] = await env.admin.sql<{ id: string }[]>`
    insert into public.sources (key, type, name, url_or_handle, risk_tier, reliability, licence_class)
    values (${key}, ${type}, ${name}, ${`discovery:${key}`}, 1, ${reliability}, ${type === "partner" ? "partner" : "public_page"}) returning id`;
  return { id: s!.id, key, host: `${key}.example` };
}
/** The source's own find for this event in the reader's store, with the link that source sent. */
async function find(s: { id: string; key: string; host: string }, eventId: string, link: string) {
  const { sql } = env.admin;
  const item = `evt_${randomUUID()}`;
  finds.push(item);
  await sql`insert into public.discovery_sources (id, adapter, source_type, licence, source_ref) values (${s.key}, 'partner', 'partner_feed', 'partner-agreement', ${s.id}) on conflict (id) do nothing`;
  await sql`insert into public.discovery_items (id, kind, title, category, status, confidence, decision, visibility, payload, first_seen, last_checked, listing_table, listing_id)
            values (${item}, 'event', 'Made-up Night', 'events', 'scheduled', 0.9, 'publish', 'live', '{}', now(), now(), 'events', ${eventId})`;
  await sql`insert into public.discovery_item_sources (item_id, source_id, member_id, url, licence, fetched_at, facts)
            values (${item}, ${s.key}, ${item}, ${`https://${s.host}/private/feed.json`}, 'partner-agreement', now(), ${sql.json({ ticket_url: link })})`;
}
const found = (eventId: string, sourceId: string, url: string, evidence: Record<string, unknown>) =>
  env.admin.sql`insert into public.event_sources (event_id, source_id, url, evidence) values (${eventId}, ${sourceId}, ${url}, ${env.admin.sql.json(evidence as never)})`;
async function event(): Promise<string> {
  const [p] = await seedPlaces(env, 1);
  return seedEvent(env, p!);
}
const shown = async (eventId: string) => (await caller(env).client.call("getEvent", { params: { eventId } })).event;
/** The event in the list of events, which names no source: no card shows one. */
const listed = async (eventId: string) => {
  const { placeId } = await shown(eventId);
  return (await caller(env).client.call("listEvents", { query: { placeId: placeId! } })).events.find((e) => e.id === eventId)!;
};

/** An event from a partner's feed, with the event link the partner sent. */
async function fromPartner(name = `Made-up Rooftop ${randomUUID().slice(0, 6)}`) {
  const s = await source("partner", name, 1);
  const eventId = await event();
  const link = `https://${s.host}/events/${eventId}`;
  await env.admin.sql`update public.events set ticket_url = ${link} where id = ${eventId}`;
  await found(eventId, s.id, `https://${s.host}/private/feed.json`, { title: "json:name", ticket_url: "json:link", credit: `via ${name}` });
  await find(s, eventId, link);
  return { ...s, name, eventId, link };
}

describe("where an event was found", () => {
  it("a partner's event names the partner and links to the event there, on its page", async () => {
    const p = await fromPartner();
    expect((await shown(p.eventId)).source).toEqual({ name: p.name, url: p.link });
    expect(JSON.stringify(await shown(p.eventId))).not.toContain("private/feed");
  });

  it("the list of events leaves the source out", async () => {
    const p = await fromPartner();
    expect(await listed(p.eventId)).not.toHaveProperty("source");
  });

  it.each([[["Made-up Listings"]], [{ name: "Made-up Listings" }], [77], [true]])("a stored credit that is not text is no credit: %j", async (credit) => {
    const s = await source("feed", "Inner name of a reader");
    const [own, queued] = [await event(), await event()];
    await found(own, s.id, `https://${s.host}/e/1`, { credit });
    await found(queued, s.id, `https://${s.host}/e/2`, { sources: ["a"], where: { credit } });
    expect(await shown(own)).not.toHaveProperty("source");
    expect(await shown(queued)).not.toHaveProperty("source");
  });

  it("each opt-out and each link is worked out once", async () => {
    const [a, b] = [await fromPartner(), await fromPartner()];
    for (let i = 0; i < 5; i++) await env.admin.sql`insert into public.source_optouts (pattern, scope) values (${`other-${randomUUID()}.example`}, 'domain')`;
    const [n] = await env.admin.sql<{ optouts: number }[]>`
      select ((select count(*) from (select pattern, scope from public.source_optouts where scope in ('domain', 'url')
                union select value, case kind when 'domains' then 'domain' else 'url' end from public.discovery_optouts where kind in ('domains', 'urls')) x))::int as optouts`;
    let calls = 0;
    // As `db.service` runs it, with counting switched on first: the service role may not switch it on itself.
    const counting = { ...env.deps, db: { service: (_: null, run: (tx: never) => Promise<unknown>) =>
      env.deps.db.sql.begin(async (tx) => {
        await tx`set local track_functions = 'all'`;
        await tx`set local role service_role`;
        const out = await run(tx as never);
        const [c] = await tx<{ calls: number }[]>`select calls::int as calls from pg_stat_xact_user_functions where funcname = 'optout_url_key'`;
        calls = c?.calls ?? 0;
        return out;
      }) } as never };
    expect((await eventSources(counting, [a.eventId, b.eventId])).size).toBe(2);
    // Two events, each with a feed address and an event link.
    expect(calls).toBe(n!.optouts + 4);
  });

  it("another source is named only when its credit is stored", async () => {
    const s = await source("feed", "Inner name of a reader");
    const [kept, none] = [await event(), await event()];
    await found(kept, s.id, `https://${s.host}/e/1`, { credit: "Made-up Listings" });
    await found(none, s.id, `https://${s.host}/e/2`, { title: "page" });
    expect((await shown(kept)).source).toEqual({ name: "Made-up Listings", url: `https://${s.host}/e/1` });
    expect(await shown(none)).not.toHaveProperty("source");
  });

  it("an event from the staff queue has the credit when it had one source, and not when it had two", async () => {
    const s = await source("feed", "Inner name of a reader");
    const [one, two] = [await event(), await event()];
    await found(one, s.id, `https://${s.host}/q/1`, { sources: ["a"], where: { credit: "Made-up Listings" } });
    await found(two, s.id, `https://${s.host}/q/2`, { sources: ["a", "b"], where: { credit: "Made-up Listings" } });
    expect((await shown(one)).source?.name).toBe("Made-up Listings");
    expect(await shown(two)).not.toHaveProperty("source");
  });

  it("a partner feed that has no name yet, and the two general partner rows, are never named", async () => {
    const s = await source("partner", "Discovery: partner-x");
    const eventId = await event();
    await found(eventId, s.id, `https://${s.host}/feed`, {});
    const [general] = await env.admin.sql<{ id: string }[]>`select id from public.sources where key = 'partner'`;
    await found(eventId, general!.id, `https://${s.host}/feed2`, {});
    expect(await shown(eventId)).not.toHaveProperty("source");
  });

  it.each(["paused", "opted_out"])("a source that is %s is not named, and the other one is", async (column) => {
    const p = await fromPartner();
    const s = await source("feed", "x");
    await found(p.eventId, s.id, `https://${s.host}/e/1`, { credit: "Made-up Listings" });
    expect((await shown(p.eventId)).source?.name).toBe(p.name);
    await env.admin.sql`update public.sources set ${env.admin.sql({ [column]: true })} where id = ${p.id}`;
    expect((await shown(p.eventId)).source).toEqual({ name: "Made-up Listings", url: `https://${s.host}/e/1` });
  });

  it("an opt-out by site, by page or by name takes the name away, on both lists", async () => {
    const stops: Array<(p: Awaited<ReturnType<typeof fromPartner>>) => Promise<unknown>> = [
      (p) => env.admin.sql`insert into public.source_optouts (pattern, scope) values (${p.host}, 'domain')`,
      (p) => env.admin.sql`insert into public.source_optouts (pattern, scope) values (${p.link.toLowerCase()}, 'url')`,
      (p) => env.admin.sql`insert into public.source_optouts (pattern, scope) values (${p.name.toLowerCase()}, 'venue')`,
      (p) => env.admin.sql`insert into public.discovery_optouts (kind, value) values ('domains', ${`www.${p.host}`})`,
      (p) => env.admin.sql`insert into public.discovery_optouts (kind, value) values ('urls', ${p.link})`,
      (p) => env.admin.sql`insert into public.discovery_optouts (kind, value) values ('venues', ${p.name.toUpperCase()})`,
    ];
    for (const [i, stop] of stops.entries()) {
      const p = await fromPartner();
      expect((await shown(p.eventId)).source?.name).toBe(p.name);
      await stop(p);
      expect(await shown(p.eventId), `opt-out ${i}`).not.toHaveProperty("source");
    }
  });
});

/** A staff action through the console, as staff run it. */
async function staffDoes(name: string, input: unknown): Promise<void> {
  const { userId } = await signIn(env);
  await env.admin.sql`insert into public.staff_roles (user_id, role) values (${userId}, 'ops')`;
  const res = await adminApp(env.deps, { auth: { url: AUTH_URL, anonKey: ANON_KEY }, fetch: authFetch }).request(`http://api.test/admin/actions/${name}`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${await staffToken(userId)}` },
    body: JSON.stringify(input),
  });
  expect(await res.json(), name).toMatchObject({ ok: true });
}
/** A partner's feed sends an event that is already listed: the reader adds its sighting and its find, and leaves the ticket link. */
async function joins(eventId: string, link = `https://rooftop.example/${eventId}`) {
  const s = await source("partner", `Made-up Rooftop ${randomUUID().slice(0, 6)}`, 1);
  const [name] = await env.admin.sql<{ name: string }[]>`select name from public.sources where id = ${s.id}`;
  await found(eventId, s.id, `https://${s.host}/private/feed.json`, { title: "json:name", ticket_url: "json:link" });
  await find(s, eventId, link);
  return name!.name;
}
/** An event another source listed first, with a ticket link on that source's site. */
async function otherFirst() {
  const s = await source("feed", "Inner name of a reader", 0.5);
  const eventId = await event();
  const link = `https://${s.host}/tickets/${eventId}`;
  await env.admin.sql`update public.events set ticket_url = ${link} where id = ${eventId}`;
  await found(eventId, s.id, link, { ticket_url: "page" });
  return { eventId, link };
}

describe("a partner's name never stands on another source's link", () => {
  it("a partner joins a listing another source made first", async () => {
    const { eventId } = await otherFirst();
    const name = await joins(eventId);
    expect((await shown(eventId)).source).toEqual({ name, url: null });
  });

  it("an event staff approved, or changed, before the partner joined", async () => {
    const s = await source("feed", "Inner name of a reader");
    const [candidate] = await env.admin.sql<{ id: string }[]>`
      insert into public.candidates (kind, fields, evidence, source_id, confidence, decision)
      values ('event', ${env.admin.sql.json({ title: `Made-up Night ${s.host}`, category: "events", venue_text: "Made-up Hall",
        starts_at: new Date(Date.now() + 86_400_000).toISOString(), ticket_url: `https://${s.host}/t/1` })}, '{}', ${s.id}, 0.75, 'queued') returning id`;
    const [item] = await env.admin.sql<{ id: string }[]>`
      insert into public.verification_queue (candidate_id, reason_codes, due_by) values (${candidate!.id}, '{mid_confidence}', now() + interval '2 hours') returning id`;
    await staffDoes("queue.decide", { itemId: item!.id, decision: "publish" });
    const [approved] = await env.admin.sql<{ id: string }[]>`select id from public.events where ticket_url = ${`https://${s.host}/t/1`}`;
    const { eventId: changed } = await otherFirst();
    await staffDoes("event.edit", { eventId: changed, changes: { ticket_url: "https://tickets.example/by-staff" }, reason: "A reason for the test" });
    for (const eventId of [approved!.id, changed]) {
      const name = await joins(eventId);
      expect((await shown(eventId)).source).toEqual({ name, url: null });
    }
  });

  it("two listings merged by staff", async () => {
    const { eventId: kept } = await otherFirst();
    const p = await fromPartner();
    await staffDoes("merge.create", { kind: "event", keptId: kept, mergedId: p.eventId, reason: "A reason for the test" });
    expect((await shown(kept)).source).toEqual({ name: p.name, url: null });
  });

  it("a partner keeps its own link on another site, alone and when a second source joins", async () => {
    const eventId = await event();
    const link = `https://tickets.example/${eventId}`;
    await env.admin.sql`update public.events set ticket_url = ${link} where id = ${eventId}`;
    const name = await joins(eventId, link);
    expect((await shown(eventId)).source).toEqual({ name, url: link });
    const s = await source("feed", "Inner name of a reader");
    await found(eventId, s.id, `https://${s.host}/e/1`, {});
    expect((await shown(eventId)).source).toEqual({ name, url: link });
  });

  it("a link on the partner's own site is not enough: it must be the one the partner sent", async () => {
    const p = await fromPartner();
    await env.admin.sql`update public.events set ticket_url = ${`https://tickets.${p.host}/e/${p.eventId}`} where id = ${p.eventId}`;
    expect((await shown(p.eventId)).source).toEqual({ name: p.name, url: null });
  });
});
