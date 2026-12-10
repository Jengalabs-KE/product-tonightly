import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../../src/config";
import { produceFavouritePlaceEvents, rankingIdeas, type ProducerEnv } from "../../src/producers";
import { produceSavedPlaceAlerts } from "../../src/producers/saved-place";
import { zoned } from "../../src/time";
import { area, closeAll, nairobi, owner, person, place, rows, service } from "./world";

/**
 * Area advisories (ps30 fix 1) in the notify pushes and the shared SQL helper, on the real tables.
 * Written for the server (Docker); not run in the cloud session that wrote it.
 * Each test makes its own made-up city and area, or a made-up advisory it removes afterwards.
 */
const TZ = "Africa/Nairobi";
const cfg = DEFAULT_CONFIG;
const made: string[] = [];

afterAll(async () => {
  for (const id of made) await owner()`delete from public.area_advisories where id = ${id}`;
  await closeAll();
});

async function advisory(areaId: string, level: "warn" | "hide", first: string, last = first) {
  const [a] = await owner()<{ id: string }[]>`
    insert into public.area_advisories (area_id, first_day, last_day, level, message)
    values (${areaId}, ${first}::date, ${last}::date, ${level}, 'Made-up march: roads closed in the area.') returning id`;
  made.push(a!.id);
  return a!.id;
}

describe("private.area_hidden_at and the area fallback", () => {
  it("hides only on the advisory's Nairobi days, only for 'hide', and not once lifted", async () => {
    const west = await area("westlands");
    const id = await advisory(west, "hide", "2027-03-10", "2027-03-11");
    const hidden = async (at: string) => (await owner()<{ h: boolean }[]>`select private.area_hidden_at(${west}::uuid, ${at}::timestamptz) as h`)[0]!.h;
    expect(await hidden("2027-03-09T20:59:59Z")).toBe(false); // 23:59:59 on the 9th in Nairobi
    expect(await hidden("2027-03-09T21:00:00Z")).toBe(true); // 00:00 on the 10th
    expect(await hidden("2027-03-11T20:59:59Z")).toBe(true);
    expect(await hidden("2027-03-11T21:00:00Z")).toBe(false);
    await owner()`update public.area_advisories set lifted_at = now() where id = ${id}`;
    expect(await hidden("2027-03-10T12:00:00Z")).toBe(false);
    const warn = await advisory(west, "warn", "2027-03-20");
    expect(warn).toBeTruthy();
    expect(await hidden("2027-03-20T12:00:00Z")).toBe(false);
    expect((await owner()<{ h: boolean }[]>`select private.area_hidden_at(null, now()) as h`)[0]!.h).toBe(false);
  });

  it("an event with no place, and a place with no area, take the area whose polygon covers them", async () => {
    const slug = `test-adv-${randomUUID().slice(0, 8)}`;
    const [c] = await owner()<{ id: string }[]>`insert into public.cities (slug, name, country, time_zone, currency) values (${slug}, 'Test Advisory City', 'KE', 'Africa/Nairobi', 'KES') returning id`;
    const [a] = await owner()<{ id: string }[]>`
      insert into public.areas (city_id, slug, name, polygon)
      values (${c!.id}, 'test-centre', 'Test Centre', extensions.st_multi(extensions.st_makeenvelope(36.79, -1.28, 36.81, -1.26, 4326))::extensions.geography) returning id`;
    const [e] = await owner()<{ id: string }[]>`
      insert into public.events (title, category, starts_at, city_id, listing_status, label, venue_text, venue_location)
      values ('Test Advisory Concert', 'events', '2027-03-10T17:00:00Z', ${c!.id}, 'live', 'found', 'Made-up hall',
              extensions.st_setsrid(extensions.st_makepoint(36.8, -1.27), 4326)::extensions.geography) returning id`;
    const [p] = await owner()<{ id: string }[]>`
      insert into public.places (name, category, location, city_id, listing_status, currency)
      values ('Test Advisory Loose Bar', 'drinks', extensions.st_setsrid(extensions.st_makepoint(36.805, -1.265), 4326)::extensions.geography, ${c!.id}, 'live', 'KES') returning id`;
    await owner()`update public.places set area_id = null where id = ${p!.id}`;
    const [row] = await owner()<{ e: string; p: string }[]>`select private.event_area(${e!.id}::uuid) as e, private.place_area(${p!.id}::uuid) as p`;
    expect(row).toEqual({ e: a!.id, p: a!.id });
    await advisory(a!.id, "hide", "2027-03-10");
    const [h] = await owner()<{ h: boolean }[]>`select private.area_hidden_at(private.event_area(${e!.id}::uuid), '2027-03-10T17:00:00Z'::timestamptz) as h`;
    expect(h!.h).toBe(true);
  });

  it("is callable by the role notify runs as", async () => {
    const west = await area("westlands");
    const got = await service().service(null, (tx) => tx<{ h: boolean }[]>`select private.area_hidden_at(${west}::uuid, now()) as h`);
    expect(got).toHaveLength(1);
  });
});

describe("the three pushes", () => {
  it("event at your favourite place: not for a hidden area's event, still for another area's", async () => {
    const hiddenVenue = await place("Test Hidden Taproom", { areaSlug: "westlands" });
    const otherVenue = await place("Test Other Taproom", { areaSlug: "kilimani" });
    const amani = await person("Amani");
    const otieno = await person("Otieno");
    await owner()`insert into public.saves (user_id, place_id) values (${amani.id}, ${hiddenVenue}), (${otieno.id}, ${otherVenue})`;
    const now = zoned("2027-03-09", "11:00", TZ);
    const startsAt = zoned("2027-03-10", "20:00", TZ);
    for (const venue of [hiddenVenue, otherVenue]) {
      await owner()`insert into public.events (place_id, title, category, starts_at, listing_status, label, status, city_id, confidence, time_zone, first_seen)
                    values (${venue}, 'Jazz night', 'events', ${startsAt}, 'live', 'verified', 'scheduled', ${await nairobi()}, 0.95, ${TZ}, ${now})`;
    }
    await advisory(await area("westlands"), "hide", "2027-03-10");
    const env: ProducerEnv = { cfg, now };
    for (const p of [amani, otieno]) await service().service(null, (tx) => produceFavouritePlaceEvents(tx, { ...env, onlyUserId: p.id }));
    expect((await rows(amani.id)).map((r) => r.type)).toEqual([]);
    expect((await rows(otieno.id)).map((r) => r.type)).toEqual(["favourite_place_event"]);
  });

  it("weekend ideas: nothing from a hidden area on that Saturday, other ideas still come", async () => {
    const amani = await person("Amani");
    const hiddenVenue = await place("Test Hidden Grill", { areaSlug: "westlands", category: "drinks" });
    const otherVenue = await place("Test Other Grill", { areaSlug: "kilimani", category: "drinks" });
    const saturday = "2027-03-13";
    for (const [venue, title] of [[hiddenVenue, "Hidden night"], [otherVenue, "Other night"]] as const) {
      await owner()`insert into public.events (place_id, title, category, starts_at, listing_status, label, status, city_id, confidence, time_zone)
                    values (${venue}, ${title}, 'events', ${zoned(saturday, "20:00", TZ)}, 'live', 'verified', 'scheduled', ${await nairobi()}, 0.95, ${TZ})`;
    }
    await advisory(await area("westlands"), "hide", saturday);
    const got = await service().service(null, (tx) => rankingIdeas.forUser(tx, amani.id, zoned(saturday, "12:00", TZ)));
    expect(got.map((i) => i.title)).not.toContain("Hidden night");
    expect(got.map((i) => i.title)).toContain("Other night");
  });
});

describe("saved-place alerts, the notify.alerts path", () => {
  it("no event push for a hidden area's event, no offer push for a place hidden today or tomorrow, other alerts go", async () => {
    const hiddenVenue = await place("Test Hidden Bar", { areaSlug: "westlands" });
    const otherVenue = await place("Test Other Bar", { areaSlug: "kilimani" });
    const amani = await person("Amani", { marketing: true });
    const otieno = await person("Otieno", { marketing: true });
    await owner()`insert into public.saves (user_id, place_id) values (${amani.id}, ${hiddenVenue}), (${otieno.id}, ${otherVenue})`;
    const now = zoned("2027-03-09", "11:00", TZ);
    const startsAt = zoned("2027-03-10", "20:00", TZ);
    for (const venue of [hiddenVenue, otherVenue]) {
      await owner()`insert into public.events (place_id, title, category, starts_at, listing_status, label, status, city_id, confidence, time_zone, first_seen)
                    values (${venue}, 'Jazz night', 'events', ${startsAt}, 'live', 'verified', 'scheduled', ${await nairobi()}, 0.95, ${TZ}, ${now})`;
    }
    await advisory(await area("westlands"), "hide", "2027-03-10");
    const env: ProducerEnv = { cfg, now };
    for (const p of [amani, otieno]) await service().service(null, (tx) => produceSavedPlaceAlerts(tx, { ...env, onlyUserId: p.id }));
    expect((await rows(amani.id)).map((r) => r.type)).toEqual([]);
    expect((await rows(otieno.id)).map((r) => r.type)).toEqual(["favourite_place_event"]);
  });

  it("offer push: not for a place hidden tomorrow, still for another area's", async () => {
    const hiddenVenue = await place("Test Hidden Deli", { areaSlug: "westlands" });
    const otherVenue = await place("Test Other Deli", { areaSlug: "kilimani" });
    const amani = await person("Amani", { marketing: true });
    const otieno = await person("Otieno", { marketing: true });
    await owner()`insert into public.saves (user_id, place_id) values (${amani.id}, ${hiddenVenue}), (${otieno.id}, ${otherVenue})`;
    const now = zoned("2027-03-09", "11:00", TZ);
    for (const venue of [hiddenVenue, otherVenue]) {
      await owner()`insert into public.deals (place_id, title, terms, listing_status, valid_to, created_at)
                    values (${venue}, 'Two for one', 'Made-up terms', 'live', '2027-03-20'::date, ${new Date(now.getTime() - 3_600_000)})`;
    }
    await advisory(await area("westlands"), "hide", "2027-03-10");
    const env: ProducerEnv = { cfg, now };
    for (const p of [amani, otieno]) await service().service(null, (tx) => produceSavedPlaceAlerts(tx, { ...env, onlyUserId: p.id }));
    expect((await rows(amani.id)).map((r) => r.type)).toEqual([]);
    expect((await rows(otieno.id)).map((r) => r.type)).toEqual(["deal_alert"]);
  });
});
