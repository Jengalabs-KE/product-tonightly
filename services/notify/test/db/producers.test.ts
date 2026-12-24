import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { MockPush } from "../../src/channels/mock";
import { DEFAULT_CONFIG } from "../../src/config";
import {
  produceFavouritePlaceEvents,
  produceNewNearYou,
  produceOpeningSoon,
  produceReminders,
  produceReviewNudges,
  produceThursdayIdeas,
  rankingIdeas,
  type IdeasSource,
  type ProducerEnv,
} from "../../src/producers";
import { Notifier } from "../../src/service";
import { addDays, localParts, zoned } from "../../src/time";
import { area, closeAll, crew, nairobi, owner, person, place, plan, rows, service, type Person } from "./world";

const TZ = "Africa/Nairobi";
const at = (hhmm: string, date = "2027-02-05") => zoned(date, hhmm, TZ); // Friday 5 Feb 2027
const cfg = DEFAULT_CONFIG;

afterAll(closeAll);

const run = <T>(fn: (env: ProducerEnv) => (tx: Parameters<Parameters<ReturnType<typeof service>["service"]>[1]>[0]) => Promise<T>, env: Omit<ProducerEnv, "cfg">) =>
  service().service(null, (tx) => fn({ cfg, ...env })(tx));
const reminders = (now: Date, onlyUserId?: string) => run((e) => (tx) => produceReminders(tx, e), { now, onlyUserId });
const types = async (p: Person) => (await rows(p.id)).map((r) => `${r.type}:${String(r.payload.when ?? "")}`.replace(/:$/, ""));

async function group() {
  const amani = await person("Amani");
  const otieno = await person("Otieno");
  const wanjiru = await person("Wanjiru");
  const kevin = await person("Kevin");
  const grace = await person("Grace");
  return { amani, otieno, wanjiru, kevin, grace };
}

describe("reminders: the day before, 2 hours before, leave now", () => {
  it("each at its time, once, to the right people", async () => {
    const g = await group();
    const p = await plan(g.amani, {
      start: at("20:00", "2027-02-06"),
      status: "booked",
      members: [{ person: g.otieno }, { person: g.wanjiru, state: "maybe" }, { person: g.kevin, state: "out" }, { person: g.grace, approved: false }],
    });
    expect(await reminders(at("17:59"))).toBe(0);
    await reminders(at("18:00"));
    await reminders(at("18:05"));
    expect(await types(g.amani)).toEqual(["plan_reminder:day_before"]);
    expect(await types(g.otieno)).toEqual(["plan_reminder:day_before"]);
    expect(await types(g.wanjiru)).toEqual(["plan_reminder:day_before"]); // maybe: only the day before
    expect(await types(g.kevin)).toEqual([]);
    expect(await types(g.grace)).toEqual([]);

    await reminders(at("17:00", "2027-02-06"));
    expect(await types(g.otieno)).toEqual(["plan_reminder:day_before"]);
    await reminders(at("18:00", "2027-02-06"));
    await reminders(at("18:40", "2027-02-06"));
    await reminders(at("19:15", "2027-02-06"));
    await reminders(at("19:30", "2027-02-06"));
    // A plan made ahead gets the day-before reminder only: no "2 hours before", no leave-now.
    expect(await types(g.otieno)).toEqual(["plan_reminder:day_before"]);
    expect(await types(g.wanjiru)).toEqual(["plan_reminder:day_before"]);
    const [first] = await rows(g.otieno.id);
    expect(first!.dedupeKey).toBe(`plan_reminder:day_before:${p.id}:${at("20:00", "2027-02-06").toISOString()}`);
  });

  it("a Plan that moves: the old reminder goes stale, a new one is made for the new time", async () => {
    const g = await group();
    const p = await plan(g.amani, { start: at("20:00", "2027-02-06"), status: "booked" });
    await reminders(at("19:16", "2027-02-06"), g.amani.id);
    const moved = at("21:00", "2027-02-06");
    await owner()`update public.plans set agreed_window = tstzrange(${moved}, ${new Date(moved.getTime() + 3 * 3_600_000)}) where id = ${p.id}`;
    const n = new Notifier({ db: service(), push: new MockPush(), clock: () => at("19:20", "2027-02-06"), config: cfg });
    await n.drain(100, { userId: g.amani.id });
    expect((await rows(g.amani.id))[0]).toMatchObject({ state: "suppressed", suppressionReason: "stale" });
    await reminders(at("20:16", "2027-02-06"), g.amani.id);
    const all = await rows(g.amani.id);
    expect(all).toHaveLength(2);
    expect(all[1]!.payload.start).toBe(moved.toISOString());
  });

  it("a confirmed booking's time wins over the agreed window", async () => {
    const g = await group();
    const p = await plan(g.amani, { start: at("20:00", "2027-02-06"), status: "booked" });
    const slot = at("19:30", "2027-02-06");
    await owner()`insert into public.bookings (plan_id, place_id, requested_by, attempt, route, state, requested_slot, confirmed_slot, confirmed_by, party_size, code)
                  values (${p.id}, ${p.placeId}, ${g.amani.id}, 1, 'whatsapp', 'confirmed', ${slot}, ${slot}, 'venue', 4, ${`TNL-${randomUUID().slice(0, 4).toUpperCase()}`})`;
    await reminders(at("18:50", "2027-02-06"), g.amani.id);
    expect(await types(g.amani)).toEqual(["plan_reminder:leave_now"]);
    const [row] = await rows(g.amani.id);
    expect(row!.payload.start).toBe(slot.toISOString());
  });

  it("a plan made the same day gets leave-now only; someone with no day-before reminder still gets it", async () => {
    const g = await group();
    // Made the same day: nobody had the day-before reminder.
    await plan(g.amani, { start: at("20:00", "2027-02-06"), status: "booked", members: [{ person: g.otieno }, { person: g.wanjiru, state: "maybe" }] });
    // Made ahead: Otieno had the day-before reminder; Wanjiru joined after it and so had none.
    const ahead = await plan(g.amani, { start: at("20:00", "2027-02-06"), status: "booked", members: [{ person: g.kevin }, { person: g.grace }] });
    const key = `plan_reminder:day_before:${ahead.id}:${at("20:00", "2027-02-06").toISOString()}`;
    await owner()`insert into public.notifications (user_id, type, payload, dedupe_key, state, channel, class, sent_at, created_at, updated_at)
                  values (${g.kevin.id}, 'plan_reminder', ${owner().json({ planId: ahead.id, when: "day_before" })}, ${key}, 'sent', 'push', 'plan', ${at("18:00")}, ${at("18:00")}, ${at("18:00")})`;
    await reminders(at("17:00", "2027-02-06"));
    expect(await types(g.otieno)).toEqual([]); // no "2 hours before"
    await reminders(at("19:16", "2027-02-06"));
    await reminders(at("19:30", "2027-02-06"));
    expect(await types(g.otieno)).toEqual(["plan_reminder:leave_now"]);
    expect(await types(g.wanjiru)).toEqual([]); // maybe: never leave-now
    expect(await types(g.kevin)).toEqual(["plan_reminder:day_before"]); // only the day-before one he already had
    expect(await types(g.grace)).toEqual(["plan_reminder:leave_now"]); // none for this start time: leave-now
    expect((await rows(g.grace.id))[0]!.payload.planId).toBe(ahead.id);
  });

  it("parties switched off: no party reminder is written, and a plan still reminds", async () => {
    const host = await person("Kevin");
    const p = await plan(host, { kind: "party", start: at("20:00", "2027-02-06"), status: "gathering" });
    const dinner = await plan(host, { start: at("20:00", "2027-02-06"), status: "booked" });
    const off = (now: Date) => run((e) => (tx) => produceReminders(tx, e), { now, onlyUserId: host.id, parties: false });
    await off(at("18:00"));
    await off(at("17:00", "2027-02-06"));
    const sent = await rows(host.id);
    expect(sent.map((r) => r.payload.planId)).not.toContain(p.id);
    expect(sent.map((r) => r.payload.planId)).toContain(dinner.id);
  });

  it("parties: the day before and 3 hours before, to accepted guests who are going", async () => {
    const host = await person("Kevin");
    const zawadi = await person("Zawadi");
    const juma = await person("Juma");
    const p = await plan(host, { kind: "party", start: at("20:00", "2027-02-06"), status: "gathering" });
    await owner()`insert into public.party_rsvps (plan_id, user_id, answer, accepted) values (${p.id}, ${zawadi.id}, 'going', true), (${p.id}, ${juma.id}, 'going', false)`;
    await reminders(at("18:00"));
    await reminders(at("17:00", "2027-02-06"));
    await reminders(at("19:15", "2027-02-06"));
    expect(await types(zawadi)).toEqual(["party_reminder:day_before", "party_reminder:soon"]);
    expect(await types(host)).toEqual(["party_reminder:day_before", "party_reminder:soon"]);
    expect(await types(juma)).toEqual([]);
    const n = new Notifier({ db: service(), push: new MockPush(), clock: () => at("17:01", "2027-02-06"), config: cfg });
    await n.drain(100, { userId: zawadi.id });
    expect((await rows(zawadi.id))[1]).toMatchObject({ state: "sent", class: "tonight", content: { title: "Party soon", body: "Zawadi turns 21 at 8pm. Directions are in the app." } });
  });
});

describe("the morning after", () => {
  it("one 'How was it?' per Plan, at 10:00, to the people who went", async () => {
    const g = await group();
    const p = await plan(g.amani, { start: at("20:00"), status: "booked", members: [{ person: g.otieno }, { person: g.kevin, state: "out" }], placeName: "Hornbill Taproom" });
    const now = at("10:00", "2027-02-06");
    await run((e) => (tx) => produceReviewNudges(tx, e), { now });
    await run((e) => (tx) => produceReviewNudges(tx, e), { now });
    expect(await types(g.otieno)).toEqual(["review_nudge"]);
    expect(await types(g.kevin)).toEqual([]);
    const n = new Notifier({ db: service(), push: new MockPush(), clock: () => now, config: cfg });
    await n.drain(100, { userId: g.otieno.id });
    expect((await rows(g.otieno.id))[0]).toMatchObject({ state: "sent", content: { body: "How was Hornbill Taproom? Rate it in one tap.", url: `tonightly://plan/${p.id}/take` } });
  });
});

describe("the morning after, already asked in the app", () => {
  it("queues nothing for a person who answered, was shown the in-app ask, or wrote a Take", async () => {
    const g = await group();
    const p = await plan(g.amani, {
      start: at("20:00"),
      status: "booked",
      members: [{ person: g.otieno }, { person: g.kevin }, { person: g.wanjiru }, { person: g.grace }],
      placeName: "Hornbill Taproom",
    });
    // Otieno answered "No" and Wanjiru "Yes" in the app; Kevin was shown the in-app ask;
    // Grace wrote a Take from the Plan; Amani is asked as before.
    await owner()`insert into public.plan_night (plan_id, user_id, went, went_at) values (${p.id}, ${g.otieno.id}, false, now())`;
    await owner()`insert into public.plan_night (plan_id, user_id, went, went_at) values (${p.id}, ${g.wanjiru.id}, true, now())`;
    await owner()`insert into public.notifications (user_id, type, state, dedupe_key) values (${g.kevin.id}, 'review_nudge', 'opened', ${"did_you_go:" + p.id})`;
    await owner()`insert into public.takes (author_id, plan_id, place_id, overall) values (${g.grace.id}, ${p.id}, ${p.placeId}, 4)`;
    await run((e) => (tx) => produceReviewNudges(tx, e), { now: at("10:00", "2027-02-06") });
    expect(await types(g.otieno)).toEqual([]);
    expect(await types(g.wanjiru)).toEqual([]);
    expect(await types(g.grace)).toEqual([]);
    // Kevin's only row is the in-app one the test inserted: the producer queued no push.
    expect((await rows(g.kevin.id)).map((r) => r.dedupeKey)).toEqual(["did_you_go:" + p.id]);
    expect(await types(g.amani)).toEqual(["review_nudge"]);
  });
});

describe("Thursday weekend ideas", () => {
  const ideas: IdeasSource = {
    async forUser() {
      return [
        { kind: "place", id: randomUUID(), title: "Hornbill Taproom" },
        { kind: "event", id: randomUUID(), title: "Salsa night" },
        { kind: "place", id: randomUUID(), title: "Saffron Yard" },
      ];
    },
  };
  const thursday = at("16:00", "2027-02-04");
  const produce = (now: Date, onlyUserId?: string) => run((e) => (tx) => produceThursdayIdeas(tx, e), { now, onlyUserId, ideas });

  it("only on Thursdays, one a week, for the person's most active Crew", async () => {
    const g = await group();
    const quiet = await crew("Old crew", [g.amani, g.otieno], at("10:00", "2027-01-20"));
    const busy = await crew("Friday crew", [g.amani, g.otieno, g.wanjiru], at("10:00", "2027-01-25"));
    await owner()`insert into public.plans (organiser_id, title, crew_id, created_at, plan_date) values (${g.amani.id}, 'Last week', ${busy}, ${at("10:00", "2027-01-29")}, '2027-01-30')`;
    expect(await produce(at("16:00", "2027-02-03"), g.amani.id)).toBe(0); // Wednesday
    await produce(thursday, g.amani.id);
    await produce(thursday, g.amani.id);
    const r = await rows(g.amani.id);
    expect(r.map((x) => x.type)).toEqual(["thursday_plan"]);
    expect(r[0]!.payload.crewId).toBe(busy);
    expect(r[0]!.payload.crewId).not.toBe(quiet);
    expect(r[0]!.dedupeKey).toBe("thursday_plan:2027-W05");
  });

  it("skips a muted Crew, and people who already have a Saturday plan", async () => {
    const g = await group();
    const c = await crew("Friday crew", [g.amani, g.otieno, g.wanjiru], at("10:00", "2027-02-01"));
    await owner()`insert into public.notification_prefs (user_id, type, muted_crews) values (${g.otieno.id}, 'thursday_plan', ${[c]}::uuid[])`;
    await plan(g.wanjiru, { start: at("20:00", "2027-02-06"), date: "2027-02-06" });
    for (const p of [g.amani, g.otieno, g.wanjiru]) await produce(thursday, p.id);
    expect(await types(g.amani)).toEqual(["thursday_plan"]);
    expect(await types(g.otieno)).toEqual([]);
    expect(await types(g.wanjiru)).toEqual([]);
  });

  it("delivered with the three ideas and a link to start a plan with the Crew", async () => {
    const g = await group();
    const c = await crew("Friday crew", [g.amani, g.otieno], at("10:00", "2027-02-01"));
    await produce(thursday, g.otieno.id);
    const n = new Notifier({ db: service(), push: new MockPush(), clock: () => thursday, config: cfg });
    await n.drain(100, { userId: g.otieno.id });
    expect((await rows(g.otieno.id))[0]).toMatchObject({
      state: "sent",
      class: "alert",
      content: { body: "3 ideas for this weekend with Friday crew: Hornbill Taproom, Salsa night, Saffron Yard. Start a plan?", url: `tonightly://crew/${c}/new-plan` },
    });
  });

  it("the real ideas come from B25's This weekend feed", async () => {
    const amani = await person("Amani");
    const venue = await place("Hornbill Taproom", { areaSlug: "westlands", category: "drinks" });
    // The coming Saturday in real time, since the feed reads the live tables.
    const today = localParts(new Date(), TZ);
    const saturday = addDays(today.date, (5 - today.weekday + 7) % 7 || 7);
    await owner()`insert into public.events (place_id, title, category, starts_at, listing_status, label, status, city_id, confidence, time_zone)
                  values (${venue}, 'Salsa night', 'events', ${zoned(saturday, "20:00", TZ)}, 'live', 'verified', 'scheduled', ${await nairobi()}, 0.95, ${TZ})`;
    const got = await service().service(null, (tx) => rankingIdeas.forUser(tx, amani.id, zoned(saturday, "12:00", TZ)));
    expect(got.map((i) => i.title)).toContain("Salsa night");
    // The bar itself is live and in the feed, but is never one of our own ideas.
    expect(got.map((i) => i.id)).not.toContain(venue);
    expect(got.length).toBeLessThanOrEqual(3);
  });
});

describe("alerts: favourite places, opening tomorrow, new near you", () => {
  async function event(placeId: string, o: { firstSeen: Date; startsAt: Date; label?: string; ageLimit?: number; status?: string }) {
    const [e] = await owner()<{ id: string }[]>`
      insert into public.events (place_id, title, category, starts_at, listing_status, label, status, city_id, confidence, time_zone, first_seen, age_limit)
      values (${placeId}, 'Jazz night', 'events', ${o.startsAt}, 'live', ${o.label ?? "verified"}, ${o.status ?? "scheduled"}, ${await nairobi()}, 0.95, ${TZ}, ${o.firstSeen}, ${o.ageLimit ?? null})
      returning id`;
    return e!.id;
  }
  const save = (p: Person, placeId: string) => owner()`insert into public.saves (user_id, place_id) values (${p.id}, ${placeId})`;

  it("often visited: a recorded yes alerts, no answer or a later no does not, a save still does", async () => {
    const yes = await person("Amani");
    const none = await person("Otieno");
    const later = await person("Wanjiru");
    const saver = await person("Kevin");
    const consent = (p: Person, g: boolean) =>
      owner()`insert into public.consents (user_id, type, granted, wording_version, surface) values (${p.id}, 'personalisation', ${g}, 'C-1', 'settings')`;
    await consent(yes, true);
    await consent(later, true);
    await consent(later, false);
    const venue = await place("Hornbill Taproom");
    for (const p of [yes, none, later, saver]) {
      await owner()`insert into public.visits (user_id, place_id, visit_date, evidence) values (${p.id}, ${venue}, '2027-01-10'::date, 'self'), (${p.id}, ${venue}, '2027-01-20'::date, 'self')`;
    }
    await save(saver, venue);
    const ok = await event(venue, { firstSeen: at("08:00"), startsAt: at("21:00", "2027-02-08") });
    for (const p of [yes, none, later, saver]) await run((e) => (tx) => produceFavouritePlaceEvents(tx, e), { now: at("11:00"), onlyUserId: p.id });
    expect((await rows(yes.id)).map((r) => r.payload.eventId)).toEqual([ok]);
    expect(await rows(none.id)).toEqual([]);
    expect(await rows(later.id)).toEqual([]);
    expect((await rows(saver.id)).map((r) => r.payload.eventId)).toEqual([ok]);
  });

  it("a new verified event at a saved place; 18+ and 21+ only leave out someone who said they are under 18", async () => {
    const quiet = await person("Amani");
    const said = await person("Tumaini", { saidUnder18: true });
    const born = await person("Zawadi", { dateOfBirth: "2010-05-01" });
    const adult = await person("Baraka", { dateOfBirth: "1990-05-01" });
    const now = at("11:00");
    for (const limit of [18, 21]) {
      const venue = await place(`Hornbill Taproom ${limit}`);
      for (const p of [quiet, said, born, adult]) await save(p, venue);
      const late = await event(venue, { firstSeen: at("08:00"), startsAt: at("21:00", "2027-02-08"), ageLimit: limit });
      const ok = await event(venue, { firstSeen: at("08:00"), startsAt: at("21:00", "2027-02-09") });
      await event(venue, { firstSeen: at("08:00"), startsAt: at("21:00", "2027-02-10"), label: "unconfirmed" });
      await event(venue, { firstSeen: at("08:00", "2027-02-01"), startsAt: at("21:00", "2027-02-11") });
      const got = async (p: { id: string }) => {
        await run((e) => (tx) => produceFavouritePlaceEvents(tx, e), { now, onlyUserId: p.id });
        return (await rows(p.id)).map((r) => r.payload.eventId);
      };
      // Nobody is asked: no answer leaves nothing out. The soonest event is the one sent.
      expect(await got(quiet)).toEqual([late]);
      expect(await got(adult)).toEqual([late]);
      expect(await got(said)).toEqual([ok]);
      expect(await got(born)).toEqual([ok]);
      await owner()`delete from public.notifications where user_id = any(${[quiet.id, said.id, born.id, adult.id]}::uuid[])`;
      await owner()`delete from public.saves where place_id = ${venue}`;
    }
  });

  it("an event already queued does not win the pick again: the next new one goes the next day", async () => {
    const amani = await person("Amani");
    const venue = await place("Hornbill Taproom");
    await save(amani, venue);
    const a = await event(venue, { firstSeen: at("10:00", "2027-02-04"), startsAt: at("21:00", "2027-02-08") });
    await run((e) => (tx) => produceFavouritePlaceEvents(tx, e), { now: at("11:00", "2027-02-04"), onlyUserId: amani.id });
    const b = await event(venue, { firstSeen: at("08:00"), startsAt: at("21:00", "2027-02-12") });
    await run((e) => (tx) => produceFavouritePlaceEvents(tx, e), { now: at("11:00"), onlyUserId: amani.id });
    expect((await rows(amani.id)).map((r) => r.payload.eventId)).toEqual([a, b]);
  });
  it("a saved place that opens tomorrow", async () => {
    const amani = await person("Amani");
    const venue = await place("Mercato Verde", { opensOn: "2027-02-06", status: "opening_soon" });
    await save(amani, venue);
    await run((e) => (tx) => produceOpeningSoon(tx, e), { now: at("11:00"), onlyUserId: amani.id });
    expect((await rows(amani.id)).map((r) => r.payload.placeId)).toEqual([venue]);
  });

  it("a place or event taken down after the alert was queued is never named", async () => {
    const amani = await person("Amani");
    const opening = await place("Teal Lantern", { opensOn: "2027-02-06", status: "opening_soon" });
    const venue = await place("Hornbill Taproom");
    await save(amani, opening);
    await save(amani, venue);
    const gig = await event(venue, { firstSeen: at("08:00"), startsAt: at("21:00", "2027-02-08") });
    await run((e) => (tx) => produceOpeningSoon(tx, e), { now: at("11:00"), onlyUserId: amani.id });
    await run((e) => (tx) => produceFavouritePlaceEvents(tx, e), { now: at("11:00"), onlyUserId: amani.id });
    await owner()`update public.places set listing_status = 'hidden' where id = ${opening}`;
    await owner()`update public.events set listing_status = 'removed' where id = ${gig}`;
    const n = new Notifier({ db: service(), push: new MockPush(), clock: () => at("11:05"), config: cfg });
    await n.drain(100, { userId: amani.id });
    const got = await rows(amani.id);
    expect(got.map((r) => r.type).sort()).toEqual(["favourite_place_event", "opening_soon"]);
    for (const r of got) expect(r).toMatchObject({ state: "suppressed", suppressionReason: "stale" });
    const [kept] = await owner()<{ n: number }[]>`select count(*)::int as n from public.notifications where user_id = ${amani.id} and content is not null`;
    expect(kept!.n).toBe(0);
  });

  it("a new place in the person's area that fits their taste, from B25's New this week feed", async () => {
    const now = new Date();
    const nyokabi = await person("Nyokabi");
    const noArea = await person("Baraka");
    const optedOut = await person("Imani");
    for (const p of [nyokabi, noArea, optedOut]) {
      await owner()`insert into public.taste_profiles (user_id, category_weights, personalisation) values (${p.id}, '{"drinks": 0.9, "food": 0.9}', true)`;
    }
    for (const p of [nyokabi, noArea]) {
      await owner()`insert into public.consents (user_id, type, granted, wording_version, surface) values (${p.id}, 'personalisation', true, 'C-1', 'settings')`;
    }
    await owner()`insert into public.user_profiles (user_id, home_area_id) values (${nyokabi.id}, ${await area("westlands")}), (${optedOut.id}, ${await area("westlands")})`;
    await owner()`insert into public.consents (user_id, type, granted, wording_version, surface) values (${optedOut.id}, 'personalisation', false, 'C-1', 'settings')`;
    // The bar fits their taste too, but a bar is never our own suggestion.
    await place("Skyline Bar", { areaSlug: "westlands", category: "drinks", firstSeen: new Date(now.getTime() - 86_400_000) });
    const grill = await place("Skyline Grill", { areaSlug: "westlands", category: "food", firstSeen: new Date(now.getTime() - 86_400_000) });
    for (const p of [nyokabi, noArea, optedOut]) await run((e) => (tx) => produceNewNearYou(tx, e), { now, onlyUserId: p.id });
    // Earlier runs on a reused database leave other new Westlands grills; any of them fits.
    const got = await rows(nyokabi.id);
    expect(got).toHaveLength(1);
    const [picked] = await owner()<{ areaId: string; category: string; firstSeen: Date }[]>`select area_id, category, first_seen from public.places where id = ${got[0]!.payload.placeId as string}`;
    expect(picked).toMatchObject({ areaId: await area("westlands"), category: "food" });
    expect(now.getTime() - picked!.firstSeen.getTime()).toBeLessThan(7 * 86_400_000);
    void grill;
    expect(await rows(noArea.id)).toEqual([]);
    expect(await rows(optedOut.id)).toEqual([]);
  });
});

describe("no reminder for a called-off event (pf20-fix2)", () => {
  /** A locked Plan whose winner is a made-up event with this status. */
  async function eventPlan(status: string) {
    const g = await group();
    const p = await plan(g.amani, { start: at("20:00"), status: "locked", members: [{ person: g.otieno }] });
    const eventId = randomUUID();
    await owner()`insert into public.events (id, title, category, starts_at, ends_at, city_id, listing_status, label, place_id, status)
                  values (${eventId}, 'Made-up Gig', 'events', ${at("20:00")}, ${at("23:00")}, ${await nairobi()}, 'live', 'verified', ${p.placeId}, ${status})`;
    await owner()`update public.pitches set place_id = null, event_id = ${eventId} where plan_id = ${p.id}`;
    return { g, p, eventId };
  }

  it.each(["cancelled", "postponed"])("%s: nothing is queued", async (status) => {
    const { g } = await eventPlan(status);
    await reminders(at("19:16"), g.otieno.id);
    expect(await types(g.otieno)).toEqual([]);
  });

  it("called off after it was queued: dropped at delivery", async () => {
    const { g, eventId } = await eventPlan("scheduled");
    await reminders(at("19:16"), g.otieno.id);
    expect(await types(g.otieno)).toEqual(["plan_reminder:leave_now"]);
    await owner()`update public.events set status = 'cancelled' where id = ${eventId}`;
    const push = new MockPush();
    const n = new Notifier({ db: service(), push, clock: () => at("19:17"), config: cfg });
    await n.drain(100, { userId: g.otieno.id });
    expect((await rows(g.otieno.id))[0]).toMatchObject({ state: "suppressed", suppressionReason: "stale" });
  });

  // pf20-fix3: an event called off during the vote can still win; the lock's own message must not say it is on.
  const told = async (status: string, type: string, extra: Record<string, string> = {}) => {
    const { g, p } = await eventPlan(status);
    await owner()`insert into public.notifications (user_id, type, payload, created_at) values (${g.otieno.id}, ${type}, ${owner().json({ planId: p.id, ...extra })}, ${at("14:00")})`;
    const push = new MockPush();
    await new Notifier({ db: service(), push, clock: () => at("14:01"), config: cfg }).drain(100, { userId: g.otieno.id });
    return (await rows(g.otieno.id))[0]!;
  };

  it.each(["cancelled", "postponed"])("%s: no \"It's on\" and no \"The plan changed\"", async (status) => {
    for (const type of ["plan_locked", "plan_place_changed"]) {
      expect(await told(status, type)).toMatchObject({ type, state: "suppressed", suppressionReason: "stale" });
    }
  });

  it.each(["cancelled", "postponed"])("%s: a move to a new day still reaches the group (pf20-fix4)", async (status) => {
    expect(await told(status, "plan_changed", { change: "time" })).toMatchObject({ type: "plan_changed", state: "sent", channel: "push" });
  });

  it.each(["scheduled", "sold_out"])("%s: both still go", async (status) => {
    for (const type of ["plan_locked", "plan_place_changed"]) expect(await told(status, type)).toMatchObject({ type, state: "sent" });
  });

  it.each([["cancelled", []], ["postponed", []], ["scheduled", ["review_nudge"]]])("%s: 'How was it?' the morning after", async (status, want) => {
    const { g } = await eventPlan(status);
    await run((e) => (tx) => produceReviewNudges(tx, e), { now: at("10:00", "2027-02-06"), onlyUserId: g.otieno.id });
    expect(await types(g.otieno)).toEqual(want);
  });
});
