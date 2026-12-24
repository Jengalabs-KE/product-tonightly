/**
 * Someone who said they are under 18 is not shown or offered 18+ places anywhere (pxanyage, decision 60).
 * Each test asks the same thing as three people: one who said it, one who said nothing (who sees everything),
 * and, for the public lists, a signed-out browser with and without our web server's header.
 * Every name and place is made up.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { MockPush, Notifier } from "../../src/modules/whatsapp/notify-lib";
import { LEAVE_OUT_18_HEADER } from "../../src/lib/age";
import { buildRepeatDraft } from "../../src/modules/plans/repeat";
import { caller, expectApiError, nairobi, seedEvent, seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";
import { call, lockedPlan, ok, record, type Crew, type Person } from "./bookings-self-helpers";

let env: TestEnv;
let young: Person;
let quiet: Person;
beforeAll(async () => {
  env = await testEnv({ parties: true }); // One group below is about parties, which are off unless switched on.
  young = await under18();
  quiet = await signIn(env);
});
afterAll(async () => env.close());

const OWN = /you told us you're under 18/;
const GENERAL = /doesn't fit everyone's needs/;
const WEB = { [LEAVE_OUT_18_HEADER]: "1" };

const say = (p: Person, saidUnder18 = true) => p.client.call("updateMe", { body: { saidUnder18 } });
async function under18(): Promise<Person> {
  const p = await signIn(env);
  await say(p);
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
    // Filed under food: a bar would be left out for everybody (bars are not a default suggestion).
    await env.admin.sql`update public.places set city_id = ${c!.id}, category = 'food' where id = any(${[open, adult]}::uuid[])`;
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
      const org = await signIn(env);
      const friend = theirs ? await under18() : await signIn(env);
      const { open, adult } = await pair();
      const { plan } = await org.client.call("createPlan", { body: { occasion: "drinks", ...tomorrowEvening(), preset: "simple", options: [open, adult] } });
      if (mine) await say(org);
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

describe("alerts for a freed table or ticket", () => {
  const HIDDEN = "A listing that is no longer shown";
  const day = (n: number) => new Date(Date.now() + 3 * 3_600_000 + n * 86_400_000).toISOString().slice(0, 10);
  const at = (n: number, hhmm: string) => new Date(`${day(n)}T${hhmm}:00+03:00`);
  const table = (placeId: string) => ({ kind: "table" as const, placeId, day: day(2), from: "19:00", to: "21:00", partySize: 4 });

  it("they cannot switch one on for an 18+ place, or for an event that is 18+ or at an 18+ place", async () => {
    const { open, adult } = await pair();
    const atVenue = await seedEvent(env, adult);
    const own = await seedEvent(env, open);
    await env.admin.sql`update public.events set age_limit = 18 where id = ${own}`;
    await env.admin.sql`update public.events set status = 'sold_out' where id = any(${[atVenue, own]}::uuid[])`;
    for (const body of [table(adult), { kind: "ticket" as const, eventId: atVenue }, { kind: "ticket" as const, eventId: own }]) {
      expect((await expectApiError(young.client.call("createFreedAlert", { body }), 409, "conflict")).message).toMatch(OWN);
    }
    expect((await young.client.call("createFreedAlert", { body: table(open) })).alert.placeId).toBe(open);
    const other = await signIn(env);
    expect((await other.client.call("createFreedAlert", { body: table(adult) })).alert.placeId).toBe(adult);
  });

  it("one switched on before they said it is listed without its name, and named again when they take it back", async () => {
    const me = await signIn(env);
    const { mark, open, adult } = await pair();
    const eventId = await seedEvent(env, adult);
    await env.admin.sql`update public.events set status = 'sold_out', title = ${`Test ${mark} night`} where id = ${eventId}`;
    await me.client.call("createFreedAlert", { body: table(open) });
    await me.client.call("createFreedAlert", { body: table(adult) });
    await me.client.call("createFreedAlert", { body: { kind: "ticket", eventId } });
    const names = async () => (await me.client.call("listFreedAlerts")).alerts.map((a) => a.name).sort();
    const all = [`Test ${mark} bar`, `Test ${mark} cafe`, `Test ${mark} night`];
    expect(await names()).toEqual(all);
    await say(me);
    expect(await names()).toEqual([HIDDEN, HIDDEN, `Test ${mark} cafe`]);
    await say(me, false);
    expect(await names()).toEqual(all);
  });

  it.each(["before the booking is cancelled", "after the alert is queued", "never"])("said %s: the push goes only to someone who said nothing", async (when) => {
    const me = await signIn(env);
    await env.admin.sql`insert into public.consents (user_id, type, granted, wording_version, surface) values (${me.userId}, 'notifications', true, 'c-not-2', 'test')`;
    await env.admin.sql`insert into public.devices (user_id, push_token, platform) values (${me.userId}, ${`ExponentPushToken[test-${me.userId.slice(0, 8)}]`}, 'ios')`;
    const { adult } = await pair();
    await me.client.call("createFreedAlert", { body: table(adult) });
    if (when.startsWith("before")) await say(me);
    const slot = at(2, "20:00");
    const [b] = await env.admin.sql<{ id: string }[]>`
      insert into public.bookings (place_id, attempt, route, state, confirmed_by, requested_slot, confirmed_slot, party_size, code)
      values (${adult}, 1, 'call_self', 'confirmed', 'user_reported', ${slot}, ${slot}, 4, ${`TNL-${randomUUID().replace(/-/g, "").slice(0, 6).toUpperCase()}`}) returning id`;
    await env.admin.sql`update public.bookings set state = 'cancelled_by_user' where id = ${b!.id}`;
    if (when.startsWith("after")) await say(me);
    // Tomorrow noon by the notifier's clock, so quiet hours do not come into it (as in freed-alerts.test.ts).
    await env.admin.sql`update public.notifications set payload = payload || ${env.admin.sql.json({ expiresAt: at(2, "18:00").toISOString() })} where user_id = ${me.userId} and type = 'freed_up'`;
    await new Notifier({ db: env.deps.db, push: new MockPush(), clock: () => at(1, "12:00") }).drain(100, { userId: me.userId });
    const states = (await env.admin.sql<{ state: string }[]>`select state from public.notifications where user_id = ${me.userId} and type = 'freed_up'`).map((r) => r.state);
    expect(states).toEqual([when === "never" ? "sent" : "suppressed"]);
    // One already sent leaves their Activity when they say it, and comes back when they take it back.
    if (when !== "never") return;
    const activity = async () => (await me.client.call("listActivity", {})).items.filter((i) => i.type === "freed_up").length;
    expect(await activity()).toBe(1);
    await say(me);
    expect(await activity()).toBe(0);
    await say(me, false);
    expect(await activity()).toBe(1);
  });
});

describe("saving, suggesting and asking for one", () => {
  it("they cannot save an 18+ place or event; anyone else can", async () => {
    const { open, adult } = await pair();
    const eventId = await seedEvent(env, adult);
    for (const body of [{ placeId: adult }, { eventId }]) {
      expect((await expectApiError(young.client.call("createSave", { body }), 404, "not_found")).message).toMatch(OWN);
      expect((await quiet.client.call("createSave", { body })).save).toMatchObject(body);
    }
    expect((await young.client.call("createSave", { body: { placeId: open } })).save.placeId).toBe(open);
  });

  it("they cannot put one on a plan, at the start or later; a friend who said nothing can", async () => {
    const { open, adult } = await pair();
    const [third] = await seedPlaces(env, 1);
    const start = (who: Person, options: string[]) => who.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening(), preset: "simple", mode: "open", options } });
    expect((await expectApiError(start(young, [open, adult]), 409, "conflict")).message).toMatch(OWN);
    const { plan } = await start(young, [open, third!]);
    const friend = await signIn(env);
    await friend.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    const pitch = (who: Person) => who.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: adult } });
    expect((await expectApiError(pitch(young), 409, "conflict")).message).toMatch(OWN);
    expect((await pitch(friend)).pitch.placeId).toBe(adult);
  });

  it("asking for another place on a decided plan, they cannot name an 18+ one", async () => {
    const org = await signIn(env);
    const me = await signIn(env);
    const places = await seedPlaces(env, 2);
    const { adult } = await pair();
    const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening(), preset: "simple", options: places } });
    await me.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    const { pitches } = await org.client.call("listPitches", { params: { planId: plan.id } });
    const [A, B] = places.map((x) => pitches.find((p) => p.placeId === x)!.id);
    await me.client.call("castVote", { params: { planId: plan.id, pitchId: B! }, body: { value: "in" } });
    await org.client.call("updatePlan", { params: { planId: plan.id }, body: { lock: { pitchId: A!, how: "pick" } } });
    const ask = () => me.client.call("createRepickAsk", { params: { planId: plan.id }, body: { reason: "too_far", placeId: adult } });
    await say(me);
    expect((await expectApiError(ask(), 409, "conflict")).message).toMatch(OWN);
    await say(me, false);
    expect((await ask()).ask.placeId).toBe(adult);
  });

  it("repeating a plan leaves last time's 18+ place out of the suggestions", async () => {
    const org = await signIn(env);
    const { open, adult } = await pair();
    const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening(), preset: "simple", options: [open, adult] } });
    await env.admin.sql`update public.plans set status = 'happened' where id = ${plan.id}`;
    const offered = () => env.deps.db.service(null, async (tx) => (await buildRepeatDraft(tx, plan.id, org.userId)).suggestedOptions);
    expect([...(await offered())].sort()).toEqual([open, adult].sort());
    await say(org);
    expect(await offered()).toEqual([open]);
  });
});

describe("reviews and buzz", () => {
  it("an 18+ place's reviews, ratings, dishes and buzz are not opened; everyone else sees them", async () => {
    const { adult } = await pair();
    const eventId = await seedEvent(env, adult);
    for (const path of [`/places/${adult}/takes`, `/places/${adult}/dishes`, `/places/${adult}/ratings`, `/places/${adult}/buzz`, `/events/${eventId}/takes`, `/events/${eventId}/buzz`]) {
      const status = async (who: ReturnType<typeof caller>) => (await who.raw("GET", path)).status;
      expect([path, await status(young), await status(caller(env, { headers: WEB })), await status(quiet), await status(caller(env))]).toEqual([path, 404, 404, 200, 200]);
    }
  });

  it("a Take on an 18+ place is left out of someone's Takes and not opened; their own stays", async () => {
    const author = await signIn(env);
    const { open, adult } = await pair();
    const ids: string[] = [];
    for (const place of [open, adult]) {
      const [t] = await env.admin.sql<{ id: string }[]>`
        insert into public.takes (author_id, place_id, overall, body, status) values (${author.userId}, ${place}, 4, 'Made-up words', 'live') returning id`;
      ids.push(t!.id);
    }
    const list = async (who: ReturnType<typeof caller>) => ((await (await who.raw("GET", `/users/${author.userId}/takes`)).json()) as { takes: { id: string }[] }).takes.map((t) => t.id).sort();
    const open18 = async (who: ReturnType<typeof caller>) => (await who.raw("GET", `/takes/${ids[1]}`)).status;
    expect(await list(young)).toEqual([ids[0]]);
    expect(await list(caller(env, { headers: WEB }))).toEqual([ids[0]]);
    expect(await list(quiet)).toEqual([...ids].sort());
    expect([await open18(young), await open18(caller(env, { headers: WEB })), await open18(quiet), await open18(caller(env))]).toEqual([404, 404, 200, 200]);
    await say(author);
    expect(await list(author)).toEqual([...ids].sort());
    expect(await open18(author)).toBe(200);
  });
});
