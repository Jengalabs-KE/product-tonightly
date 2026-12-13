/**
 * pui41: buzz on the place and event replies, and the "Why it's buzzing" sheet.
 * GET /places/:id and GET /events/:id carry an optional `buzz`; GET /places/:id/buzz and
 * GET /events/:id/buzz return `{ buzz, sheet }`. Needs the database, so the server's batched gate runs it.
 * Everything here is made up: invented venues, sources and accounts, with no real person or contact.
 */
import { randomBytes, randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { caller, expectApiError, nairobi, seedPlaces, signIn, testEnv, type TestEnv } from "../helpers";

let env: TestEnv;
let city: string;
beforeAll(async () => {
  env = await testEnv();
  city = await nairobi(env);
});
afterAll(async () => env.close());

const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000);

/** A live made-up event. `startsInHours` 30 and a fresh check means no warning. */
async function event(over: { status?: string; startsInHours?: number; checkedHoursAgo?: number | null; listing?: string } = {}): Promise<string> {
  const [place] = await seedPlaces(env, 1);
  const checked = over.checkedHoursAgo === undefined ? 1 : over.checkedHoursAgo;
  const [e] = await env.admin.sql<{ id: string }[]>`
    insert into public.events (title, category, starts_at, ends_at, city_id, listing_status, label, place_id, status, last_checked)
    values (${`Test Buzz Night ${randomUUID().slice(0, 6)}`}, 'events',
            now() + make_interval(hours => ${over.startsInHours ?? 30}), now() + make_interval(hours => ${(over.startsInHours ?? 30) + 4}),
            ${city}, ${over.listing ?? "live"}, 'verified', ${place!}, ${over.status ?? "scheduled"},
            ${checked === null ? null : hoursAgo(checked)})
    returning id`;
  return e!.id;
}

interface Row {
  label?: "selling_fast" | "talked_about" | "saved_on_plansy" | null;
  mentions?: number;
  families?: string[];
  byFamily?: Record<string, { mentions: number; voices: number; points: number }>;
  plansyPeople?: number;
  rising?: boolean;
  ticket?: { signal: string; source: string; seenHoursAgo: number } | null;
  held?: boolean;
  computedHoursAgo?: number;
}

/** What the hourly job would have stored in ranking.buzz for the item. */
async function setBuzz(kind: "place" | "event", id: string, r: Row = {}): Promise<void> {
  const label = r.label === undefined ? "talked_about" : r.label;
  const ticket = r.ticket ? { signal: r.ticket.signal, source: r.ticket.source, seen_at: hoursAgo(r.ticket.seenHoursAgo).toISOString() } : null;
  await env.admin.sql`
    insert into ranking.buzz (kind, id, city_id, label, mentions, families, by_family, score, week_points, baseline, rising, plansy_people,
                              ticket, newest_at, day_points, suspect_share, held, held_reason, computed_at)
    values (${kind}, ${id}, ${city}, ${label}, ${r.mentions ?? 47}, ${r.families ?? ["instagram", "plansy"]},
            ${env.admin.sql.json(r.byFamily ?? { instagram: { mentions: 41, voices: 23, points: 30 }, plansy: { mentions: 6, voices: 6, points: 6 } })},
            30, 30, 5, ${r.rising ?? false}, ${r.plansyPeople ?? 0}, ${ticket ? env.admin.sql.json(ticket) : null}, ${hoursAgo(3)}, 5, 0,
            ${r.held ?? false}, ${r.held ? "jumped_in_a_day" : null}, ${hoursAgo(r.computedHoursAgo ?? 2)})
    on conflict (kind, id) do update set label = excluded.label, mentions = excluded.mentions, families = excluded.families,
      by_family = excluded.by_family, rising = excluded.rising, plansy_people = excluded.plansy_people, ticket = excluded.ticket,
      held = excluded.held, held_reason = excluded.held_reason, computed_at = excluded.computed_at`;
}

/** An outside post or page the label counted: made-up source, a link (or none) and the time it was seen. */
async function observation(kind: "place" | "event", id: string, o: { name: string; url: string | null; hoursAgo: number; family?: string }): Promise<void> {
  const [s] = await env.admin.sql<{ id: string }[]>`
    insert into public.sources (key, type, name, url_or_handle, licence_class)
    values (${`b41_${randomUUID().slice(0, 12)}`}, 'site', ${o.name}, ${`b41-${randomUUID()}`}, 'public_page') returning id`;
  await env.admin.sql`
    insert into ranking.buzz_observations (kind, item_id, source_id, family, channel, day, voice_key, voices, mentions, url, observed_at)
    values (${kind}, ${id}, ${s!.id}, ${o.family ?? "press"}, 'mention', ${hoursAgo(o.hoursAgo).toISOString().slice(0, 10)},
            ${randomBytes(16).toString("hex")}, 1, 1, ${o.url}, ${hoursAgo(o.hoursAgo)})`;
}

const BUZZ_WORDS = /selling_fast|talked_about|saved_on_plansy|this week|Venues cannot pay|Selling fast|Talked about/;

async function bodyOf(res: Response): Promise<{ text: string; json: Record<string, unknown> }> {
  const text = await res.text();
  return { text, json: JSON.parse(text) as Record<string, unknown> };
}

describe("a labelled place and a labelled event return buzz and a sheet", () => {
  it("place: the detail reply carries buzz, and the buzz route carries buzz and the sheet", async () => {
    const [id] = await seedPlaces(env, 1);
    await setBuzz("place", id!);
    await observation("place", id!, { name: "City Guide Test", url: "https://guide.example.test/best-bars", hoursAgo: 5 });
    const visitor = caller(env);
    const { place } = await visitor.client.call("getPlace", { params: { placeId: id! } });
    expect(place.buzz).toMatchObject({
      label: "talked_about", pill: "40+ this week", mentions: 47, families: ["instagram", "plansy"], ticket: null,
      line: "40+ mentions this week · Instagram, Plansy",
    });
    expect(place.buzz!.asOf).toMatch(/^\d{4}-\d\d-\d\dT/);
    const reply = await visitor.client.call("getPlaceBuzz", { params: { placeId: id! } });
    expect(reply.buzz).toEqual(place.buzz);
    expect(reply.sheet).toMatchObject({ title: "Where this buzz comes from", ticketLine: null });
    expect(reply.sheet!.families.map((f) => f.text)).toContain("Instagram: 41 posts by 23 accounts");
    expect(reply.sheet!.links).toEqual([{ family: "press", source: "City Guide Test", url: "https://guide.example.test/best-bars", when: "5 hours ago" }]);
    expect(reply.sheet!.footer).toMatch(/Updated 2 hours ago\. Venues cannot pay for this\.$/);
  });

  it("event: Selling fast carries the seller's name, signal and time, and the ticket line", async () => {
    const id = await event();
    await setBuzz("event", id, { label: "selling_fast", mentions: 0, families: [], byFamily: {}, ticket: { signal: "few_left", source: "Mookh Test Tickets", seenHoursAgo: 1 } });
    const visitor = caller(env);
    const { event: e } = await visitor.client.call("getEvent", { params: { eventId: id } });
    expect(e.buzz).toMatchObject({ label: "selling_fast", pill: "Selling fast", ticket: { signal: "few_left", source: "Mookh Test Tickets" } });
    expect(Date.parse(e.buzz!.ticket!.seenAt)).toBeGreaterThan(Date.now() - 2 * 3_600_000);
    const reply = await visitor.client.call("getEventBuzz", { params: { eventId: id } });
    expect(reply.buzz).toEqual(e.buzz);
    expect(reply.sheet!.ticketLine).toBe("Mookh Test Tickets shows few tickets left · checked 1 hour ago");
  });
});

describe("no label, held, opted out or cancelled: null for both, and no word of buzz", () => {
  async function expectNone(kind: "place" | "event", id: string): Promise<void> {
    const visitor = caller(env);
    const route = kind === "place" ? `/places/${id}` : `/events/${id}`;
    const detail = await bodyOf(await visitor.raw("GET", route));
    const item = (kind === "place" ? detail.json.place : detail.json.event) as { buzz?: unknown };
    expect(item.buzz ?? null).toBeNull();
    expect(detail.text).not.toMatch(BUZZ_WORDS);
    const sheet = await bodyOf(await visitor.raw("GET", `${route}/buzz`));
    expect(sheet.json).toEqual({ buzz: null, sheet: null });
    expect(sheet.text).not.toMatch(BUZZ_WORDS);
  }

  it("an item with no label", async () => {
    const [p] = await seedPlaces(env, 1);
    await expectNone("place", p!); // no row at all
    const e = await event();
    await setBuzz("event", e, { label: null }); // a row with no label
    await expectNone("event", e);
  });

  it("a held item", async () => {
    const [p] = await seedPlaces(env, 1);
    await setBuzz("place", p!, { held: true });
    await observation("place", p!, { name: "Held Test", url: "https://held.example.test/x", hoursAgo: 2 });
    await expectNone("place", p!);
    const e = await event();
    await setBuzz("event", e, { held: true });
    await expectNone("event", e);
  });

  it("an opted-out item", async () => {
    const [p] = await seedPlaces(env, 1);
    await setBuzz("place", p!);
    await observation("place", p!, { name: "Opt Out Test", url: "https://optout.example.test/x", hoursAgo: 2 });
    await env.admin.sql`insert into ranking.buzz_optouts (kind, id, reason) values ('place', ${p!}, 'venue asked')`;
    await expectNone("place", p!);
    const e = await event();
    await setBuzz("event", e);
    await env.admin.sql`insert into ranking.buzz_optouts (kind, id, reason) values ('event', ${e}, 'venue asked')`;
    await expectNone("event", e);
  });

  it("a cancelled event, even with a label stored", async () => {
    const e = await event({ status: "cancelled" });
    await setBuzz("event", e);
    await expectNone("event", e);
  });

  it("an item that is not listed answers not found on the buzz routes", async () => {
    const [p] = await seedPlaces(env, 1);
    await env.admin.sql`update public.places set listing_status = 'hidden' where id = ${p!}`;
    await setBuzz("place", p!);
    await expectApiError(caller(env).client.call("getPlaceBuzz", { params: { placeId: p! } }), 404, "not_found");
    const e = await event({ listing: "hidden" });
    await expectApiError(caller(env).client.call("getEventBuzz", { params: { eventId: e } }), 404, "not_found");
    await expectApiError(caller(env).client.call("getPlaceBuzz", { params: { placeId: randomUUID() } }), 404, "not_found");
  });
});

describe("Selling fast ends 48 hours after the ticket signal", () => {
  it("a label whose ticket signal is older than 48 hours is returned as no label", async () => {
    const stale = await event();
    await setBuzz("event", stale, { label: "selling_fast", mentions: 0, families: [], byFamily: {}, ticket: { signal: "few_left", source: "Mookh Test Tickets", seenHoursAgo: 49 }, computedHoursAgo: 0 });
    const fresh = await event();
    await setBuzz("event", fresh, { label: "selling_fast", mentions: 0, families: [], byFamily: {}, ticket: { signal: "few_left", source: "Mookh Test Tickets", seenHoursAgo: 47 }, computedHoursAgo: 0 });
    const visitor = caller(env);
    expect(await visitor.client.call("getEventBuzz", { params: { eventId: stale } })).toEqual({ buzz: null, sheet: null });
    expect((await visitor.client.call("getEvent", { params: { eventId: stale } })).event.buzz ?? null).toBeNull();
    expect((await visitor.client.call("getEventBuzz", { params: { eventId: fresh } })).buzz?.label).toBe("selling_fast");
    expect((await visitor.client.call("getEvent", { params: { eventId: fresh } })).event.buzz?.label).toBe("selling_fast");
  });
});

describe("a warning on the card hides the label (buzzAllowedWith)", () => {
  it("sold out, not re-checked yet and cancelled each hide it; a checked, on-sale event shows it", async () => {
    const soldOut = await event({ status: "sold_out" });
    const notRechecked = await event({ startsInHours: 24, checkedHoursAgo: 72 });
    const neverChecked = await event({ startsInHours: 24, checkedHoursAgo: null });
    const fine = await event();
    for (const id of [soldOut, notRechecked, neverChecked, fine]) await setBuzz("event", id);
    const visitor = caller(env);
    for (const id of [soldOut, notRechecked, neverChecked]) {
      expect(await visitor.client.call("getEventBuzz", { params: { eventId: id } })).toEqual({ buzz: null, sheet: null });
      expect((await visitor.client.call("getEvent", { params: { eventId: id } })).event.buzz ?? null).toBeNull();
    }
    expect((await visitor.client.call("getEventBuzz", { params: { eventId: fine } })).buzz).not.toBeNull();
    // An event far off is not "not re-checked" for an old check.
    const far = await event({ startsInHours: 24 * 10, checkedHoursAgo: 100 });
    await setBuzz("event", far);
    expect((await visitor.client.call("getEventBuzz", { params: { eventId: far } })).buzz).not.toBeNull();
  });
});

describe("the sheet's links", () => {
  it("every link starts with http or https, newest first; rows with no link are not listed", async () => {
    const [p] = await seedPlaces(env, 1);
    await setBuzz("place", p!);
    await observation("place", p!, { name: "Oldest Test", url: "https://example.test/old", hoursAgo: 60 });
    await observation("place", p!, { name: "Newest Test", url: "http://example.test/new", hoursAgo: 1 });
    await observation("place", p!, { name: "Middle Test", url: "https://example.test/mid", hoursAgo: 20 });
    await observation("place", p!, { name: "No Link Test", url: null, hoursAgo: 2 });
    const { sheet } = await caller(env).client.call("getPlaceBuzz", { params: { placeId: p! } });
    expect(sheet!.links.map((l) => l.source)).toEqual(["Newest Test", "Middle Test", "Oldest Test"]);
    expect(sheet!.links.every((l) => /^https?:\/\//.test(l.url))).toBe(true);
  });

  it("a paused source is not listed", async () => {
    const [p] = await seedPlaces(env, 1);
    await setBuzz("place", p!);
    await observation("place", p!, { name: "Paused Test", url: "https://example.test/paused", hoursAgo: 1 });
    await observation("place", p!, { name: "Live Test", url: "https://example.test/live", hoursAgo: 2 });
    await env.admin.sql`update public.sources set paused = true where name = 'Paused Test'`;
    // Pausing a source drops the label of every item it spoke about at once (ps209, plan/20 S11).
    expect(await caller(env).client.call("getPlaceBuzz", { params: { placeId: p! } })).toEqual({ buzz: null, sheet: null });
    await setBuzz("place", p!); // the next hourly run puts the label back from the sources still on
    const { sheet } = await caller(env).client.call("getPlaceBuzz", { params: { placeId: p! } });
    expect(sheet!.links.map((l) => l.source)).toEqual(["Live Test"]);
  });
});

describe("counts: the pill is rounded down, the sheet is exact", () => {
  it("1,340 mentions: pill 1,300+, mentions 1340, sheet lines with the exact figures", async () => {
    const [p] = await seedPlaces(env, 1);
    await setBuzz("place", p!, { mentions: 1_340, families: ["instagram", "tiktok"], rising: true, byFamily: {
      instagram: { mentions: 1_127, voices: 311, points: 100 }, tiktok: { mentions: 213, voices: 99, points: 50 } } });
    const { buzz, sheet } = await caller(env).client.call("getPlaceBuzz", { params: { placeId: p! } });
    expect(buzz).toMatchObject({ pill: "1,300+ this week", mentions: 1_340 });
    expect(buzz!.pill.length).toBeLessThanOrEqual(32);
    expect(buzz!.line).toBe("1,300+ mentions this week · Instagram, TikTok · up from last week");
    expect(sheet!.families.map((f) => f.text)).toEqual(expect.arrayContaining(["Instagram: 1,127 posts by 311 accounts", "TikTok: 213 posts by 99 accounts"]));
  });

  it("a label that is too thin to word is no label, never a pill of zero", async () => {
    const [p] = await seedPlaces(env, 1);
    await setBuzz("place", p!, { mentions: 4 });
    expect(await caller(env).client.call("getPlaceBuzz", { params: { placeId: p! } })).toEqual({ buzz: null, sheet: null });
  });
});

describe("signed out and signed in", () => {
  it("return the same buzz field, whatever the person likes or has said", async () => {
    const [p] = await seedPlaces(env, 1);
    const e = await event();
    await setBuzz("place", p!);
    await setBuzz("event", e, { label: "selling_fast", mentions: 0, families: [], byFamily: {}, ticket: { signal: "tier_sold_out", source: "Mookh Test Tickets", seenHoursAgo: 3 } });
    const member = await signIn(env);
    const guest = await signIn(env, { guest: "Test" });
    const visitor = caller(env);
    for (const who of [member, guest]) {
      expect((await who.client.call("getPlace", { params: { placeId: p! } })).place.buzz).toEqual((await visitor.client.call("getPlace", { params: { placeId: p! } })).place.buzz);
      expect((await who.client.call("getEvent", { params: { eventId: e } })).event.buzz).toEqual((await visitor.client.call("getEvent", { params: { eventId: e } })).event.buzz);
      expect(await who.client.call("getPlaceBuzz", { params: { placeId: p! } })).toEqual(await visitor.client.call("getPlaceBuzz", { params: { placeId: p! } }));
      expect(await who.client.call("getEventBuzz", { params: { eventId: e } })).toEqual(await visitor.client.call("getEventBuzz", { params: { eventId: e } }));
    }
  });
});
