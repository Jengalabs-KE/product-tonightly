/**
 * Someone who said they are under 18 is not shown or offered 18+ places anywhere (pxanyage, decision 58).
 * Each test asks the same thing as three people: one who said it, one who said nothing (who sees everything),
 * and, for the public lists, a signed-out browser with and without our web server's header.
 * Every name and place is made up.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { LEAVE_OUT_18_HEADER } from "../../src/lib/age";
import { caller, expectApiError, nairobi, seedEvent, seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";
import { call, lockedPlan, ok, record, type Crew, type Person } from "./bookings-self-helpers";

let env: TestEnv;
let young: Person;
let quiet: Person;
beforeAll(async () => {
  env = await testEnv();
  young = await under18();
  quiet = await signIn(env);
});
afterAll(async () => env.close());

const OWN = /you told us you're under 18/;
const GENERAL = /doesn't fit everyone's needs/;
const WEB = { [LEAVE_OUT_18_HEADER]: "1" };

async function under18(): Promise<Person> {
  const p = await signIn(env);
  await p.client.call("updateMe", { body: { saidUnder18: true } });
  return p;
}
const word = () => `zq${randomUUID().replace(/-/g, "").slice(0, 10)}`;

/** Two made-up places whose names share one word: one for everyone, one with the limit. */
async function pair(limit = 18) {
  const mark = word();
  const [open, adult] = await seedPlaces(env, 2);
  await env.admin.sql`update public.places set name = ${`Test ${mark} cafe`} where id = ${open!}`;
  await env.admin.sql`update public.places set name = ${`Test ${mark} bar`}, age_limit = ${limit}, category = 'drinks' where id = ${adult!}`;
  return { mark, open: open!, adult: adult! };
}

async function thing(placeId: string | null, ageLimit: number | null = null, title = `Test thing ${word()}`): Promise<string> {
  const [a] = await env.admin.sql<{ id: string }[]>`
    insert into public.activities (city_id, area_id, title, kind, place_id, point, day_parts, last_checked, listing_status, age_limit)
    select c.id, (select id from public.areas where city_id = c.id order by slug limit 1), ${title}, 'outdoors', ${placeId},
           extensions.st_setsrid(extensions.st_makepoint(36.8, -1.28), 4326)::extensions.geography, '{evening}', now(), 'live', ${ageLimit}
      from public.cities c where c.slug = 'nairobi' returning id`;
  const tag = word();
  const [s] = await env.admin.sql<{ id: string }[]>`insert into public.sources (key, type, name, url_or_handle, licence_class, reliability)
    values (${`test_${tag}`}, 'site', ${`Made-up source ${tag}`}, ${`https://${tag}.example`}, 'open', 0.7) returning id`;
  await env.admin.sql`insert into public.activity_sources (activity_id, source_id, url) values (${a!.id}, ${s!.id}, ${`https://${tag}.example/x`})`;
  return a!.id;
}

/** Runs one read as each kind of visitor and says which of these IDs each was shown. */
async function shown(read: (who: ReturnType<typeof caller>) => Promise<string[]>, all: string[]) {
  const only = async (who: ReturnType<typeof caller>) => (await read(who)).filter((id) => all.includes(id)).sort();
  return { young: await only(young), web: await only(caller(env, { headers: WEB })), quiet: await only(quiet), signedOut: await only(caller(env)) };
}
const leavesOut = (open: string[], adult: string[]) => {
  const few = [...open].sort();
  const every = [...open, ...adult].sort();
  return { young: few, web: few, quiet: every, signedOut: every };
};

describe("lists and pages", () => {
  it.each([18, 21])("place search by name and ranked search leave out a %i+ place", async (limit) => {
    const { mark, open, adult } = await pair(limit);
    expect(await shown(async (w) => (await w.client.call("searchPlaces", { query: { q: mark } })).places.map((p) => p.id), [open, adult]))
      .toEqual(leavesOut([open], [adult]));
    expect(await shown(async (w) => (await w.client.call("search", { query: { q: mark, limit: 30 } })).results.map((p) => p.id), [open, adult]))
      .toEqual(leavesOut([open], [adult]));
  });

  it("the event list leaves out an 18+ event and an event at an 18+ venue; no limit stays", async () => {
    const { open, adult } = await pair();
    const free = await seedEvent(env, open);
    const own = await seedEvent(env, open);
    await env.admin.sql`update public.events set age_limit = 18 where id = ${own}`;
    const atBar = await seedEvent(env, adult);
    const cityId = await nairobi(env);
    const got = await shown(async (w) => {
      const ids: string[] = [];
      for (const placeId of [open, adult]) ids.push(...(await w.client.call("listEvents", { query: { cityId, placeId } })).events.map((e) => e.id));
      return ids;
    }, [free, own, atBar]);
    expect(got).toEqual(leavesOut([free], [own, atBar]));
  });

  it("things to do leave out an 18+ one and one at an 18+ place", async () => {
    const { adult } = await pair();
    const mark = word();
    const free = await thing(null, null, `Walk ${mark}`);
    const own = await thing(null, 18, `Tasting ${mark}`);
    const atBar = await thing(adult, null, `Quiz ${mark}`);
    expect(await shown(async (w) => (await w.client.call("listActivities", { query: { q: mark, limit: 48 } })).activities.map((a) => a.id), [free, own, atBar]))
      .toEqual(leavesOut([free], [own, atBar]));
  });

  it("an 18+ page is not opened for them, and says why; everyone else sees it with the stricter limit", async () => {
    const { adult } = await pair(21);
    const event = await seedEvent(env, adult);
    await env.admin.sql`update public.events set age_limit = 18 where id = ${event}`;
    const activity = await thing(adult);
    for (const who of [young, caller(env, { headers: WEB })]) {
      expect((await expectApiError(who.client.call("getPlace", { params: { placeId: adult } }), 404, "not_found")).message).toMatch(OWN);
      expect((await expectApiError(who.client.call("getEvent", { params: { eventId: event } }), 404, "not_found")).message).toMatch(OWN);
      expect((await expectApiError(who.client.call("getActivity", { params: { activityId: activity } }), 404, "not_found")).message).toMatch(OWN);
    }
    for (const who of [quiet, caller(env)]) {
      expect((await who.client.call("getPlace", { params: { placeId: adult } })).place.ageLimit).toBe(21);
      expect((await who.client.call("getEvent", { params: { eventId: event } })).event.ageLimit).toBe(21);
      expect((await who.client.call("getActivity", { params: { activityId: activity } })).activity.ageLimit).toBe(21);
    }
  });

  it("Trending now and Today leave them out, from the trending rows too", async () => {
    const slug = `test-u18-${randomUUID().slice(0, 8)}`;
    const [c] = await env.admin.sql<{ id: string }[]>`insert into public.cities (slug, name, country, time_zone, currency) values (${slug}, 'Test Age City', 'KE', 'Africa/Nairobi', 'KES') returning id`;
    const { open, adult } = await pair();
    await env.admin.sql`update public.places set city_id = ${c!.id} where id = any(${[open, adult]}::uuid[])`;
    const atBar = await seedEvent(env, adult);
    const free = await seedEvent(env, open);
    await env.admin.sql`update public.events set city_id = ${c!.id} where id = any(${[atBar, free]}::uuid[])`;
    for (const target of [{ placeId: open }, { placeId: adult }, { eventId: atBar }, { eventId: free }] as { placeId?: string; eventId?: string }[])
      for (let i = 0; i < 5; i++) {
        const p = await signIn(env);
        const at = new Date(Date.now() - (2 + i) * 3_600_000);
        await env.admin.sql`insert into public.saves (user_id, place_id, event_id, created_at) values (${p.userId}, ${target.placeId ?? null}, ${target.eventId ?? null}, ${at})`;
        await env.admin.sql`insert into pseudo.pseudonym_keys (user_id) values (${p.userId}) on conflict do nothing`;
        await env.admin.sql`insert into public.events_raw (pseudo_user_id, name, occurred_at, place_id, event_id, properties)
          select pseudo_id, ${target.eventId ? "ticket_link_tapped" : "outbound_link_tapped"}, ${at}, ${target.placeId ?? null}, ${target.eventId ?? null}, '{}'::jsonb
            from pseudo.pseudonym_keys where user_id = ${p.userId}`;
      }
    const ops = await signIn(env);
    await env.admin.sql`insert into public.staff_roles (user_id, role) values (${ops.userId}, 'ops'), (${ops.userId}, 'curator')`;
    await ops.client.call("staffTrendingRefresh", {});
    const { entries } = await ops.client.call("staffTrendingQueue", { query: { cityId: c!.id } });
    expect(entries).toHaveLength(4);
    for (const e of entries) await ops.client.call("staffTrendingDecide", { params: { entryId: e.id }, body: { decision: "publish" } });
    for (const [kind, yes, no] of [["place", open, adult], ["event", free, atBar]] as const)
      expect(await shown(async (w) => (await w.client.call("getTrending", { query: { cityId: c!.id, kind } })).items.map((i) => (i.place ?? i.event)!.id), [yes, no]))
        .toEqual(leavesOut([yes], [no]));
    const today = async (w: ReturnType<typeof caller>) =>
      [...new Set((await w.client.call("getToday", { query: { city: slug, chip: "tomorrow" } })).rows.flatMap((r: { cards: { id: string }[] }) => r.cards.map((x) => x.id)))];
    const seen = await shown(today, [open, adult, free, atBar]);
    for (const list of [seen.young, seen.web]) {
      expect(list).not.toContain(adult);
      expect(list).not.toContain(atBar);
      expect(list.length).toBeGreaterThan(0);
    }
    expect(seen.quiet).toEqual(expect.arrayContaining([adult, atBar]));
    expect(seen.signedOut).toEqual(expect.arrayContaining([adult, atBar]));
  });

  it("an opened collection leaves out an 18+ place and an event at an 18+ venue", async () => {
    const { open, adult } = await pair();
    const free = await seedEvent(env, open);
    const atBar = await seedEvent(env, adult);
    for (const [yes, no, key] of [[open, adult, "place_id"], [free, atBar, "event_id"]] as const) {
      const id = randomUUID();
      await env.admin.sql`insert into public.curated_collections (id, city_id, title, items, published)
        values (${id}, ${await nairobi(env)}, ${`Fixture list ${id.slice(0, 6)}`}, ${env.admin.sql.json([{ [key]: yes }, { [key]: no }])}, true)`;
      expect(await shown(async (w) => (await w.client.call("getFeed", { params: { feed: "collections" }, query: { collectionId: id, pageSize: 50 } })).items.map((i) => i.id), [yes, no]))
        .toEqual(leavesOut([yes], [no]));
      await env.admin.sql`delete from public.curated_collections where id = ${id}`;
    }
  });

  it("the editors' picks leave out an 18+ place", async () => {
    const { open, adult } = await pair();
    const slug = `test-u18-${randomUUID().slice(0, 8)}`;
    const [a] = await env.admin.sql<{ id: string }[]>`insert into public.areas (city_id, slug, name) values (${await nairobi(env)}, ${slug}, 'Test Age Area') returning id`;
    const more = [open, adult, ...(await seedPlaces(env, 8))];
    await env.admin.sql`update public.places set area_id = ${a!.id}, last_verified = now() - interval '2 days', status = 'open' where id = any(${more}::uuid[])`;
    for (const [i, id] of more.entries())
      await env.admin.sql`insert into public.editorial_picks (area_id, month, place_id, reason, position, published, published_at)
        values (${a!.id}, private.editorial_month(${a!.id}::uuid), ${id}, ${`Test reason for pick number ${i + 1}.`}, ${i + 1}, true, now())`;
    expect(await shown(async (w) => (await w.client.call("getEditorial", { query: { areaId: a!.id } })).items.map((p) => p.place.id), [open, adult]))
      .toEqual(leavesOut([open], [adult]));
  });

  it("their saved list hides an 18+ place saved before, and shows it again when they take the answer back", async () => {
    const me = await signIn(env);
    const { open, adult } = await pair();
    for (const placeId of [open, adult]) await me.client.call("createSave", { body: { placeId } });
    const saved = async () => (await me.client.call("listSaves", { query: {} })).saves.map((s) => s.placeId).sort();
    expect(await saved()).toEqual([open, adult].sort());
    await me.client.call("updateMe", { body: { saidUnder18: true } });
    expect(await saved()).toEqual([open]);
    await me.client.call("updateMe", { body: { saidUnder18: false } });
    expect(await saved()).toEqual([open, adult].sort());
  });

  it("the header only leaves out: it opens nothing, and any other value is no answer", async () => {
    const { mark, open, adult } = await pair();
    const ids = async (value: string) => (await caller(env, { headers: { [LEAVE_OUT_18_HEADER]: value } }).client.call("searchPlaces", { query: { q: mark } })).places.map((p) => p.id).sort();
    expect(await ids("0")).toEqual([open, adult].sort());
    // Someone who said it still has them left out, whatever the header says.
    const p = await caller(env, { token: young.token, headers: { [LEAVE_OUT_18_HEADER]: "0" } }).client.call("searchPlaces", { query: { q: mark } });
    expect(p.places.map((x) => x.id)).toEqual([open]);
  });
});

describe("a group plan counts the venue's limit", () => {
  it.each(["event", "thing"] as const)("an %s with no limit of its own at an 18+ venue is ruled out when someone said it, and picked when nobody did", async (kind) => {
    for (const said of [true, false]) {
      const org = await signIn(env);
      const friend = said ? await under18() : await signIn(env);
      const { adult } = await pair();
      const { plan } = await org.client.call("createPlan", { body: { occasion: "drinks", ...tomorrowEvening(), preset: "simple", options: [(await seedPlaces(env, 1))[0]!] } });
      await friend.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
      const target = kind === "event" ? { eventId: await seedEvent(env, adult) } : { activityId: await thing(adult) };
      const { start } = tomorrowEvening().proposedWindow;
      if (target.eventId) await env.admin.sql`update public.events set starts_at = ${start}, ends_at = ${start}::timestamptz + interval '4 hours' where id = ${target.eventId}`;
      const { pitch } = await org.client.call("createPitch", { params: { planId: plan.id }, body: { ...target, source: "search" } as never });
      expect(pitch.target!.ageLimit).toBe(18);
      for (const how of ["pick", "outside"] as const) {
        const lock = org.client.call("updatePlan", { params: { planId: plan.id }, body: { lock: { pitchId: pitch.id, how } } });
        if (!said) {
          expect((await lock).plan.status).toBe("locked");
          break;
        }
        const e = await expectApiError(lock, 409, "conflict");
        expect(e.message).toMatch(GENERAL);
        expect(e.message).not.toMatch(/18/);
      }
    }
  });
});

describe("\"We decided in the chat\" and \"I decide\"", () => {
  const SEVEN = { day: new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10), time: "19:00" };

  it("an 18+ place decided in the chat is refused: the person is told why, the others are not", async () => {
    for (const [mine, theirs] of [[true, false], [false, true], [false, false]]) {
      const org = mine ? await under18() : await signIn(env);
      const friend = theirs ? await under18() : await signIn(env);
      const { open, adult } = await pair();
      const { plan } = await org.client.call("createPlan", { body: { occasion: "drinks", ...tomorrowEvening(), preset: "simple", options: [open, adult] } });
      await friend.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
      const { pitches } = await org.client.call("listPitches", { params: { planId: plan.id } });
      const lock = org.client.call("updatePlan", { params: { planId: plan.id }, body: { lock: { pitchId: pitches.find((p) => p.placeId === adult)!.id, how: "outside" } } });
      if (mine) expect((await expectApiError(lock, 409, "conflict")).message).toMatch(OWN);
      else if (theirs) expect((await expectApiError(lock, 409, "conflict")).message).toMatch(GENERAL);
      else expect((await lock).plan.status).toBe("locked");
    }
  });

  it("they cannot make an \"I decide\" plan at an 18+ place or event, or change one to it", async () => {
    const { open, adult } = await pair();
    const eventId = await seedEvent(env, adult);
    const make = (who: Person, card: object) => who.client.call("createIDecide", { body: { ...card, ...("placeId" in card ? { when: SEVEN } : {}), showName: true } as never });
    expect((await expectApiError(make(young, { placeId: adult }), 409, "conflict")).message).toMatch(OWN);
    expect((await expectApiError(make(young, { eventId }), 409, "conflict")).message).toMatch(OWN);
    expect((await make(quiet, { placeId: adult })).plan.status).toBe("voting");
    const { plan } = await make(young, { placeId: open });
    const change = young.client.call("changeIDecidePlace", { params: { planId: plan.id }, body: { rev: plan.version, placeId: adult } });
    expect((await expectApiError(change, 409, "conflict")).message).toMatch(OWN);
  });

  it("\"It's on\" at an 18+ place is refused when someone who is in said it, without naming them", async () => {
    for (const said of [true, false]) {
      const org = await signIn(env);
      const friend = said ? await under18() : await signIn(env);
      const { adult } = await pair();
      const { plan } = await org.client.call("createIDecide", { body: { placeId: adult, when: SEVEN, showName: true } });
      await friend.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
      const { plan: now } = await org.client.call("getPlan", { params: { planId: plan.id } });
      const on = org.client.call("confirmIDecide", { params: { planId: plan.id }, body: { rev: now.version } });
      if (said) {
        const e = await expectApiError(on, 409, "conflict");
        expect(e.message).toMatch(GENERAL);
        expect(e.message).not.toMatch(/18/);
      } else expect((await on).plan.loop!.iDecide!.phase).toBe("on");
    }
  });
});

describe("booking", () => {
  async function crewAtBar(who: "org" | "member" | "nobody"): Promise<Crew> {
    const c = await lockedPlan(env);
    await env.admin.sql`update public.places set age_limit = 18 where id = ${c.placeId}`;
    if (who !== "nobody") await c[who].client.call("updateMe", { body: { saidUnder18: true } });
    return c;
  }

  it("your own booking and the desk's: refused for the person and for a group with them in; nobody saying it blocks nothing", async () => {
    for (const who of ["org", "member", "nobody"] as const) {
      const c = await crewAtBar(who);
      const self = await call(c.org, "POST", `/plans/${c.planId}/bookings/self`, record(c));
      const hold = await call(c.org, "POST", `/plans/${c.planId}/desk-requests`, { kind: "hold", placeId: c.placeId, slot: c.slot, partySize: 4 });
      if (who === "nobody") {
        expect(self.status).toBe(201);
        continue;
      }
      for (const r of [self, hold]) {
        expect(r.status).toBe(409);
        expect(r.json.error.message).toMatch(who === "org" ? OWN : GENERAL);
        if (who === "member") expect(r.json.error.message).not.toMatch(/18/);
      }
    }
  });

  it("Tilly's list, suggestion, draft and send leave out an 18+ venue", async () => {
    const mark = word();
    const [bar] = await seedPlaces(env, 1);
    await env.admin.sql`update public.places set name = ${`${mark} Terrace (demo)`}, category = 'drinks', age_limit = 18 where id = ${bar!}`;
    await env.admin.sql`insert into public.demo_venues (place_id, script, added_by) values (${bar!}, 'confirms', 'script')`;
    const list = async (w: Person) => (await ok(w, "GET", "/tilly/booking/places")).places.map((p: { placeId: string }) => p.placeId);
    expect(await list(young)).not.toContain(bar);
    expect(await list(quiet)).toContain(bar);
    const suggest = async (w: Person) => JSON.stringify(await ok(w, "POST", "/tilly/booking/suggest", { text: `Book ${mark} Terrace (demo) tomorrow at 7pm for 4` }));
    expect(await suggest(young)).not.toContain(bar);
    expect(await suggest(quiet)).toContain(bar);

    const c = await lockedPlan(env);
    const body = { placeId: bar!, slot: c.slot, partySize: 4, tableName: "Testname" };
    await c.member.client.call("updateMe", { body: { saidUnder18: true } });
    const no = await call(c.org, "POST", `/plans/${c.planId}/tilly-booking`, body);
    expect([no.status, no.json.error.message]).toEqual([409, "That place doesn't fit everyone's needs, so it can't be booked."]);
    // Taken back: the draft is made. Said again before the send: nothing goes to the venue.
    await c.member.client.call("updateMe", { body: { saidUnder18: false } });
    const { booking } = await ok(c.org, "POST", `/plans/${c.planId}/tilly-booking`, body, 201);
    await c.member.client.call("updateMe", { body: { saidUnder18: true } });
    const { approval } = await ok(c.org, "POST", "/approvals", { action: "booking_send", targetTable: "bookings", targetId: booking.id, details: booking.approvalDetails.booking_send }, 201);
    const sent = await call(c.org, "POST", `/plans/${c.planId}/tilly-booking/${booking.id}/send`, { approvalId: approval.id });
    expect(sent.status).toBe(409);
    const [m] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.booking_messages where booking_id = ${booking.id}`;
    expect(m!.n).toBe(0);
  });
});

describe("parties and older apps", () => {
  it("a party at an 18+ venue: they cannot host it there or say they are coming", async () => {
    const { adult } = await pair();
    const t = tomorrowEvening();
    const body = { title: "Test party", type: "birthday" as const, planDate: t.planDate, window: t.proposedWindow, placeId: adult };
    expect((await expectApiError(young.client.call("createParty", { body }), 409, "conflict")).message).toMatch(OWN);
    const view = await quiet.client.call("createParty", { body });
    const rsvp = (w: Person, answer: "going" | "cant") =>
      w.client.call("rsvpParty", { params: { planId: view.party.planId }, body: { linkCode: view.host!.linkCode, answer } });
    const guest = await under18();
    expect((await expectApiError(rsvp(guest, "going"), 403, "forbidden")).message).toBe("This party is 18+, and you told us you're under 18.");
    await rsvp(guest, "cant");
    await rsvp(await signIn(env), "going");
  });

  it("an older app's sign-in tick does not switch it off; only their own switch does", async () => {
    const me = await under18();
    expect(await me.client.call("updateMe", { body: { declared18Plus: true } })).toMatchObject({ saidUnder18: true, declared18Plus: false });
    expect(await me.client.call("updateMe", { body: { saidUnder18: false } })).toMatchObject({ saidUnder18: false });
    expect(await me.client.call("updateMe", { body: { declared18Plus: true } })).toMatchObject({ saidUnder18: false, declared18Plus: true });
  });
});
