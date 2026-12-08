/**
 * ps14: a staff member builds and publishes a collection through `POST /admin/actions/{name}` on the
 * built app, and it appears at GET /feeds/collections. Real local test database; the auth server is a
 * stand-in (../admin/fake-auth.ts). Refused calls change nothing.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { buildApp } from "../../src/app";
import { adminApp } from "../../src/modules/admin";
import { ANON_KEY, AUTH_URL, authFetch, staffToken } from "../admin/fake-auth";
import { caller, seedEvent, seedPlaces, signIn, testEnv, type TestEnv } from "../helpers";

let env: TestEnv;
let places: string[];
let founder: string;
let curator: string;
let moderator: string;
let consumer: Awaited<ReturnType<typeof signIn>>;
const slugs = [`t-admin-${randomUUID().slice(0, 8)}`, `t-admin-${randomUUID().slice(0, 8)}`] as const;

async function staff(role: string): Promise<string> {
  const person = await signIn(env);
  await env.admin.sql`insert into public.staff_roles (user_id, role) values (${person.userId}, ${role})`;
  return person.userId;
}

beforeAll(async () => {
  vi.stubEnv("ADMIN_AUTH_URL", AUTH_URL);
  vi.stubEnv("ADMIN_AUTH_ANON_KEY", ANON_KEY);
  vi.stubGlobal("fetch", authFetch);
  env = await testEnv();
  places = await seedPlaces(env, 3);
  for (const id of places) await env.admin.sql`update public.places set last_verified = now() where id = ${id}`;
  [founder, curator, moderator] = [await staff("founder"), await staff("curator"), await staff("moderator")];
  consumer = await signIn(env);
});
afterAll(async () => {
  for (const slug of slugs) {
    await env.admin.sql`delete from public.curated_collections where slug = ${slug}`;
    await env.admin.sql`delete from public.app_config where key = ${`collections.def.${slug.replace(/-/g, "_")}`}`;
  }
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  await env.close();
});

async function act(token: string | null, name: string, body: unknown, app = env.app) {
  const res = await app.request(`http://api.test/admin/actions/${name}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: (await res.json()) as { ok: boolean; result?: Record<string, unknown>; error?: { code: string; message: string } } };
}

async function done(userId: string, name: string, body: unknown): Promise<Record<string, unknown>> {
  const r = await act(await staffToken(userId), name, body);
  expect(r.body, name).toMatchObject({ ok: true });
  return r.body.result!;
}

const listed = async () => (await caller(env).client.call("getFeed", { params: { feed: "collections" }, query: { pageSize: 50 } })).items;

/** Everything an action could change: the collections, the rules and the audit rows of staff actions. */
async function state() {
  const [r] = await env.admin.sql<{ s: string }[]>`
    select concat_ws('|',
      (select coalesce(string_agg(c::text, ',' order by c.id), '') from public.curated_collections c),
      (select coalesce(string_agg(a::text, ',' order by a.key), '') from public.app_config a where a.key like 'collections.def.%'),
      (select count(*) from public.audit_log where action like 'admin.%')) as s`;
  return r!.s;
}

const def = (slug: string, kind: "places" | "events") => ({
  slug, title: `Fixture ${slug}`, occasion: "test", kind, min_items: 2, max_items: 5, recheck_days: 30, must: ["a person looked"], never: [],
});

let collectionId: string;

describe("publishing through the route", () => {
  it("defines, starts, fills and publishes, and the collection appears in the feed", async () => {
    await done(founder, "collection.define", { definitions: [def(slugs[0], "places"), def(slugs[1], "events")] });
    collectionId = (await done(curator, "collection.start", { slug: slugs[0] })).id as string;
    for (const placeId of places) await done(curator, "collection.add", { collectionId, placeId, confirmed: ["must:0"] });
    await done(curator, "collection.remove", { collectionId, placeId: places[2], reason: "made-up reason" });
    expect((await listed()).map((i) => i.id)).not.toContain(collectionId);

    expect(await done(curator, "collection.publish", { collectionId })).toMatchObject({ id: collectionId, items: 2 });
    expect((await listed()).find((i) => i.id === collectionId)).toMatchObject({ kind: "list", display: { places: 2, kind: "curated" } });

    const [log] = await env.admin.sql<{ n: number }[]>`
      select count(*)::int as n from public.audit_log where action = 'admin.collection.publish' and target_id = ${collectionId} and actor = ${curator}`;
    expect(log!.n).toBe(1);

    await done(curator, "collection.unpublish", { collectionId, reason: "made-up reason" });
    expect((await listed()).map((i) => i.id)).not.toContain(collectionId);
  });

  it("does the same for events", async () => {
    const events = [await seedEvent(env, places[0]!), await seedEvent(env, places[1]!)];
    const id = (await done(curator, "collection.start", { slug: slugs[1] })).id as string;
    for (const eventId of events) await done(curator, "collection.addEvent", { collectionId: id, eventId, confirmed: ["must:0"] });
    await done(curator, "collection.publish", { collectionId: id });
    expect((await listed()).find((i) => i.id === id)).toMatchObject({ display: { events: 2 } });
    expect(await done(curator, "collection.removeEvent", { collectionId: id, eventId: events[0], reason: "made-up reason" })).toMatchObject({ unpublished: true });
  });

  it("passes on the database's own refusal in the contract's codes", async () => {
    const twice = await act(await staffToken(curator), "collection.start", { slug: slugs[0] });
    expect(twice).toMatchObject({ status: 409, body: { error: { code: "conflict", message: "this collection is already started" } } });
    const missing = await act(await staffToken(curator), "collection.publish", { collectionId: randomUUID() });
    expect(missing).toMatchObject({ status: 404, body: { error: { code: "not_found" } } });
    const unconfirmed = await act(await staffToken(curator), "collection.add", { collectionId, placeId: places[2] });
    expect(unconfirmed).toMatchObject({ status: 400, body: { error: { code: "invalid" } } });
    expect(unconfirmed.body.error!.message).toContain("a person looked");
  });
});

describe("refused, and nothing changes", () => {
  const cases: [string, () => Promise<string | null>, number, string][] = [
    ["no token", async () => null, 401, "unauthenticated"],
    ["a bad token", async () => staffToken(curator, { forged: true }), 401, "unauthenticated"],
    ["an expired token", async () => staffToken(curator, { expired: true }), 401, "unauthenticated"],
    ["a consumer-app user's own token", async () => consumer.token, 401, "unauthenticated"],
    ["a person who is not staff", async () => staffToken(consumer.userId), 403, "forbidden"],
    ["staff without the role", async () => staffToken(moderator), 403, "forbidden"],
  ];

  it.each(cases)("%s", async (_what, token, status, code) => {
    const before = await state();
    // The collection holds two venues, so an accepted publish would go through.
    expect(await act(await token(), "collection.publish", { collectionId })).toMatchObject({ status, body: { ok: false, error: { code } } });
    expect(await state()).toBe(before);
  });

  it("a suspended staff member", async () => {
    const gone = await staff("curator");
    await env.admin.sql`update public.users set status = 'suspended' where id = ${gone}`;
    const before = await state();
    expect(await act(await staffToken(gone), "collection.publish", { collectionId })).toMatchObject({ status: 403 });
    expect(await state()).toBe(before);
  });

  it("no second factor on staging", async () => {
    const staging = adminApp({ ...env.deps, config: { ...env.config, env: "staging" } }, { auth: { url: AUTH_URL, anonKey: ANON_KEY } });
    const before = await state();
    const r = await act(await staffToken(curator, { aal: "aal1" }), "collection.publish", { collectionId }, staging);
    expect(r).toMatchObject({ status: 401, body: { error: { code: "unauthenticated" } } });
    expect(await state()).toBe(before);
  });

  it("an unknown action and bad input", async () => {
    const before = await state();
    expect(await act(await staffToken(founder), "collection.delete", { collectionId })).toMatchObject({ status: 400, body: { error: { code: "invalid" } } });
    expect(await act(await staffToken(founder), "collection.publish", { collectionId: "x" })).toMatchObject({ status: 400, body: { error: { code: "invalid" } } });
    expect(await state()).toBe(before);
  });

  it("the route is closed on an app started without the settings", async () => {
    vi.stubEnv("ADMIN_AUTH_URL", "");
    const closed = buildApp(env.deps);
    vi.stubEnv("ADMIN_AUTH_URL", AUTH_URL);
    const before = await state();
    expect(await act(await staffToken(curator), "collection.publish", { collectionId }, closed)).toMatchObject({ status: 503, body: { error: { code: "unavailable" } } });
    expect(await state()).toBe(before);
  });
});
