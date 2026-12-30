/** The event and the list of events say where the event was found: "via NAME". Made-up data. Needs the test database. */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { caller, seedEvent, seedPlaces, testEnv, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

async function source(type: "partner" | "feed", name: string, reliability = 0.9) {
  const key = `via-${randomUUID().slice(0, 8)}`;
  const [s] = await env.admin.sql<{ id: string }[]>`
    insert into public.sources (key, type, name, url_or_handle, risk_tier, reliability, licence_class)
    values (${key}, ${type}, ${name}, ${`discovery:${key}`}, 1, ${reliability}, ${type === "partner" ? "partner" : "public_page"}) returning id`;
  return { id: s!.id, host: `${key}.example` };
}
const found = (eventId: string, sourceId: string, url: string, evidence: Record<string, unknown>) =>
  env.admin.sql`insert into public.event_sources (event_id, source_id, url, evidence) values (${eventId}, ${sourceId}, ${url}, ${env.admin.sql.json(evidence as never)})`;
async function event(): Promise<string> {
  const [p] = await seedPlaces(env, 1);
  return seedEvent(env, p!);
}
const shown = async (eventId: string) => (await caller(env).client.call("getEvent", { params: { eventId } })).event;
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
  return { ...s, name, eventId, link };
}

describe("where an event was found", () => {
  it("a partner's event names the partner and links to the event there, on the page and in the list", async () => {
    const p = await fromPartner();
    expect((await shown(p.eventId)).source).toEqual({ name: p.name, url: p.link });
    expect((await listed(p.eventId)).source).toEqual({ name: p.name, url: p.link });
    expect(JSON.stringify(await shown(p.eventId))).not.toContain("private/feed");
  });

  it("another source is named only when its credit is stored", async () => {
    const s = await source("feed", "Inner name of a reader");
    const [kept, none] = [await event(), await event()];
    await found(kept, s.id, `https://${s.host}/e/1`, { credit: "Made-up Listings" });
    await found(none, s.id, `https://${s.host}/e/2`, { title: "page" });
    expect((await shown(kept)).source).toEqual({ name: "Made-up Listings", url: `https://${s.host}/e/1` });
    expect(await shown(none)).not.toHaveProperty("source");
    expect(await listed(none)).not.toHaveProperty("source");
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
