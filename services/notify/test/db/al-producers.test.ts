import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { MockPush } from "../../src/channels/mock";
import { DEFAULT_CONFIG } from "../../src/config";
import type { IdeasSource, ProducerEnv } from "../../src/producers";
import { produceSavedPlaceAlerts, produceThursdayNudge } from "../../src/producers/index";
import { createNotifyJobs } from "../../src/jobs";
import { Notifier } from "../../src/service";
import { zoned } from "../../src/time";
import { closeAll, crew, nairobi, owner, person, place, rows, service, type Person } from "./world";

// AL producers on the real tables, with a fake clock. Thursday 4 Feb 2027 in Nairobi.
const TZ = "Africa/Nairobi";
const at = (hhmm: string, date = "2027-02-04") => zoned(date, hhmm, TZ);
const cfg = DEFAULT_CONFIG;
const THU = at("16:00");

afterAll(closeAll);

const ideas: IdeasSource = {
  async forUser() {
    return [
      { kind: "place", id: randomUUID(), title: "Hornbill Taproom" },
      { kind: "event", id: randomUUID(), title: "Salsa night" },
      { kind: "place", id: randomUUID(), title: "Saffron Yard" },
    ];
  },
};

const run = <T>(fn: (tx: Parameters<Parameters<ReturnType<typeof service>["service"]>[1]>[0], env: ProducerEnv) => Promise<T>, env: Omit<ProducerEnv, "cfg">) =>
  service().service(null, (tx) => fn(tx, { cfg, ideas, ...env }));
const nudge = (now: Date, who: Person) => run(produceThursdayNudge, { now, onlyUserId: who.id });
const personalisation = (p: Person, granted: boolean) =>
  owner()`insert into public.consents (user_id, type, granted, wording_version, surface) values (${p.id}, 'personalisation', ${granted}, 'C-1', 'settings')`;
const saved = (now: Date, who: Person) => run(produceSavedPlaceAlerts, { now, onlyUserId: who.id });
const types = async (p: Person) => (await rows(p.id)).map((r) => r.type);

/** A Crew plan with only a date, or a time window, in the Crew. */
async function crewPlan(organiser: Person, crewId: string, o: { date?: string; start?: Date; status?: string }) {
  const window = o.start ? `[${o.start.toISOString()},${new Date(o.start.getTime() + 3 * 3_600_000).toISOString()})` : null;
  await owner()`insert into public.plans (organiser_id, title, crew_id, city_id, status, plan_date, proposed_window, created_at)
                values (${organiser.id}, 'Weekend', ${crewId}, ${await nairobi()}, 'draft', ${o.date ?? null}::date, ${window}::tstzrange, ${at("10:00", "2027-02-01")})`;
  if (o.status) await owner()`update public.plans set status = ${o.status} where crew_id = ${crewId}`;
}

describe("Thursday nudge to the organiser of a Crew with no weekend plan", () => {
  it("fires on Thursday afternoon only, to the organiser only, once a week", async () => {
    const amani = await person("Amani");
    const otieno = await person("Otieno");
    await crew("Friday crew", [amani, otieno], at("10:00", "2027-02-01"));

    expect((await nudge(at("16:00", "2027-02-03"), amani)).queued).toBe(0); // Wednesday
    expect((await nudge(at("10:00"), amani)).queued).toBe(0); // Thursday morning
    expect((await nudge(at("19:00"), amani)).queued).toBe(0); // Thursday evening
    expect((await nudge(THU, amani)).queued).toBe(1);
    expect((await nudge(at("16:05"), amani)).queued).toBe(0);
    expect((await nudge(at("17:30"), amani)).queued).toBe(0);
    expect((await nudge(at("16:00", "2027-02-05"), amani)).queued).toBe(0); // Friday
    await nudge(THU, otieno);
    expect(await types(amani)).toEqual(["thursday_plan"]);
    expect(await types(otieno)).toEqual([]); // a member, not the organiser
    const r = (await rows(amani.id))[0]!;
    expect(r.dedupeKey).toBe("thursday_plan:2027-W05");
    expect(r.payload).toMatchObject({ organiser: true, expiresAt: at("21:00", "2027-02-05").toISOString() });

    // The next Thursday: one more.
    expect((await nudge(at("16:00", "2027-02-11"), amani)).queued).toBe(1);
    expect(await types(amani)).toEqual(["thursday_plan", "thursday_plan"]);
  });

  it("nothing for a Crew that already has a plan for the weekend (by date or by time); a called-off plan does not count", async () => {
    const [a, b, c, d, e, f, g, h] = await Promise.all(["Wanjiru", "Kevin", "Grace", "Zawadi", "Baraka", "Neema", "Juma", "Akinyi"].map((n) => person(n)));
    const byDate = await crew("Dated", [a!, b!], at("10:00", "2027-02-01"));
    await crewPlan(a!, byDate, { date: "2027-02-06" });
    const byTime = await crew("Timed", [c!, d!], at("10:00", "2027-02-01"));
    await crewPlan(c!, byTime, { start: at("20:00", "2027-02-07") });
    const cancelled = await crew("Called off", [e!, f!], at("10:00", "2027-02-01"));
    await crewPlan(e!, cancelled, { date: "2027-02-06", status: "cancelled" });
    const nextWeek = await crew("Next week", [g!, h!], at("10:00", "2027-02-01"));
    await crewPlan(g!, nextWeek, { date: "2027-02-13" });
    for (const p of [a!, c!, e!, g!]) await nudge(THU, p);
    expect(await types(a!)).toEqual([]);
    expect(await types(c!)).toEqual([]);
    expect(await types(e!)).toEqual(["thursday_plan"]);
    expect(await types(g!)).toEqual(["thursday_plan"]);
  });

  it("an organiser of two quiet Crews gets one nudge, about the most active; a muted Crew passes to the next", async () => {
    const amani = await person("Amani");
    const [b, c] = await Promise.all([person("Otieno"), person("Wanjiru")]);
    const older = await crew("Old crew", [amani, b], at("10:00", "2027-01-20"));
    const newer = await crew("New crew", [amani, c], at("10:00", "2027-02-02"));
    await owner()`insert into public.notification_prefs (user_id, type, muted_crews) values (${amani.id}, 'thursday_plan', ${[newer]}::uuid[])`;
    await nudge(THU, amani);
    const r = await rows(amani.id);
    expect(r.map((x) => x.payload.crewId)).toEqual([older]);
  });

  it("a Crew with no activity for weeks is left alone", async () => {
    const amani = await person("Amani");
    await crew("Dormant", [amani, await person("Otieno")], at("10:00", "2026-10-01"));
    await nudge(THU, amani);
    expect(await types(amani)).toEqual([]);
  });

  it("opted-out organisers get nothing: consent withdrawn, master switch off, Thursday ideas off, plan-updates-only consent", async () => {
    const withdrawn = await person("Amani", { notifications: false });
    const masterOff = await person("Otieno");
    const typeOff = await person("Wanjiru");
    const v1 = await person("Kevin", { notificationsWording: "C-NOT-1" });
    await owner()`insert into public.notification_prefs (user_id, type, push, whatsapp) values (${masterOff.id}, 'all', false, false), (${typeOff.id}, 'thursday_plan', false, false)`;
    for (const o of [withdrawn, masterOff, typeOff, v1]) {
      await crew("Crew", [o, await person("Grace")], at("10:00", "2027-02-01"));
      const r = await nudge(THU, o);
      expect(r.queued).toBe(0);
      expect(await rows(o.id)).toEqual([]); // not even a held-back row in Activity
    }
  });

  it("quiet hours: the person's own quiet hours over Thursday afternoon hold it until they end", async () => {
    const amani = await person("Amani");
    await crew("Friday crew", [amani, await person("Otieno")], at("10:00", "2027-02-01"));
    // Quiet 14:00 to 19:00 (minutes after midnight).
    await owner()`insert into public.notification_prefs (user_id, type, quiet_hours) values (${amani.id}, 'all', '[840,1140)'::int4range)`;
    await nudge(THU, amani);
    let now = THU;
    const push = new MockPush();
    const n = new Notifier({ db: service(), push, clock: () => now, config: cfg });
    await n.drain(100, { userId: amani.id });
    expect((await rows(amani.id))[0]).toMatchObject({ state: "queued", deliverAfter: at("19:00") });
    expect(push.sent).toHaveLength(0);
    now = at("19:00");
    await n.drain(100, { userId: amani.id });
    expect((await rows(amani.id))[0]).toMatchObject({ state: "sent", class: "alert" });
    expect(push.sent).toHaveLength(1);
  });
});

describe("saved-place alerts: a new event or offer at a saved place", () => {
  async function event(placeId: string, firstSeen: Date, startsAt: Date) {
    const [e] = await owner()<{ id: string }[]>`
      insert into public.events (place_id, title, category, starts_at, listing_status, label, status, city_id, confidence, time_zone, first_seen)
      values (${placeId}, 'Jazz night', 'events', ${startsAt}, 'live', 'verified', 'scheduled', ${await nairobi()}, 0.95, ${TZ}, ${firstSeen})
      returning id`;
    return e!.id;
  }
  async function offer(placeId: string, createdAt: Date, validTo: string | null = "2027-02-28", title = "Two for one") {
    const [d] = await owner()<{ id: string }[]>`
      insert into public.deals (place_id, title, terms, listing_status, valid_to, created_at)
      values (${placeId}, ${title}, 'Mon to Thu, 17:00 to 19:00', 'live', ${validTo}::date, ${createdAt}) returning id`;
    return d!.id;
  }
  const save = (p: Person, placeId: string) => owner()`insert into public.saves (user_id, place_id) values (${p.id}, ${placeId})`;
  const ALERTS = at("11:00");

  it("several new events and an offer at one place: one alert that day, the soonest event; a second run adds nothing", async () => {
    const amani = await person("Amani", { marketing: true });
    const venue = await place("Hornbill Taproom");
    await save(amani, venue);
    await event(venue, at("08:00"), at("21:00", "2027-02-09"));
    const soonest = await event(venue, at("09:00"), at("21:00", "2027-02-06"));
    await offer(venue, at("07:00"));
    expect((await saved(ALERTS, amani)).queued).toBe(1);
    // A new event later the same day: still capped.
    await event(venue, at("12:00"), at("21:00", "2027-02-07"));
    expect((await saved(at("13:00"), amani)).queued).toBe(0);
    expect((await saved(at("22:00"), amani)).queued).toBe(0);
    const r = await rows(amani.id);
    expect(r.map((x) => [x.type, x.payload.eventId, x.dedupeKey])).toEqual([["favourite_place_event", soonest, `saved_place:${venue}:2027-02-04`]]);
  });

  it("an event cancelled while its alert waits is not sent", async () => {
    const amani = await person("Amani");
    const venue = await place("Hornbill Taproom");
    await save(amani, venue);
    const eventId = await event(venue, at("08:00"), at("21:00", "2027-02-06"));
    expect((await saved(ALERTS, amani)).queued).toBe(1);
    await owner()`update public.events set status = 'cancelled' where id = ${eventId}`;
    const push = new MockPush();
    const n = new Notifier({ db: service(), push, whatsapp: null, clock: () => ALERTS, config: DEFAULT_CONFIG });
    await n.drain(100, { userId: amani.id });
    expect((await rows(amani.id))[0]).toMatchObject({ state: "suppressed", suppressionReason: "stale" });
    expect(push.sent).toEqual([]);
  });

  it("a visited, unsaved place with a new event: one alert with via visits, through the job; a single visit gives nothing", async () => {
    const often = await person("Amani");
    const once = await person("Otieno");
    await personalisation(often, true);
    await personalisation(once, true);
    const venue = await place("Hornbill Taproom");
    const visit = (p: Person, d: string) => owner()`insert into public.visits (user_id, place_id, visit_date, evidence) values (${p.id}, ${venue}, ${d}::date, 'self')`;
    await visit(often, "2027-01-10");
    await visit(often, "2027-01-20");
    await visit(once, "2027-01-20");
    await event(venue, at("08:00"), at("21:00", "2027-02-06"));
    const jobs = createNotifyJobs({ db: service(), notifier: { config: async () => cfg } as never, clock: () => ALERTS });
    await jobs["notify.alerts"]!(null);
    const r = await rows(often.id);
    expect(r.map((x) => [x.type, x.payload.via, x.dedupeKey])).toEqual([["favourite_place_event", "visits", `saved_place:${venue}:2027-02-04`]]);
    expect(await rows(once.id)).toEqual([]);
  });

  it("often visited needs a recorded yes: no answer (with or without a profile) gives nothing, a later no stops it, a save still alerts", async () => {
    const noAnswer = await person("Amani");
    const noProfile = await person("Otieno");
    const later = await person("Wanjiru");
    const saver = await person("Kevin");
    await owner()`insert into public.taste_profiles (user_id, category_weights, personalisation) values (${noAnswer.id}, '{}', true)`;
    await personalisation(later, true);
    await personalisation(later, false);
    const venue = await place("Hornbill Taproom");
    for (const p of [noAnswer, noProfile, later, saver]) {
      await owner()`insert into public.visits (user_id, place_id, visit_date, evidence) values (${p.id}, ${venue}, '2027-01-10'::date, 'self'), (${p.id}, ${venue}, '2027-01-20'::date, 'self')`;
    }
    await save(saver, venue);
    await event(venue, at("08:00"), at("21:00", "2027-02-06"));
    for (const p of [noAnswer, noProfile, later, saver]) await saved(ALERTS, p);
    expect(await rows(noAnswer.id)).toEqual([]);
    expect(await rows(noProfile.id)).toEqual([]);
    expect(await rows(later.id)).toEqual([]);
    expect((await rows(saver.id)).map((x) => x.payload.via)).toEqual(["saves"]);
  });

  it("the next day the place may alert again, with something not yet sent", async () => {
    const amani = await person("Amani");
    const venue = await place("Hornbill Taproom");
    await save(amani, venue);
    const first = await event(venue, at("08:00"), at("21:00", "2027-02-06"));
    await saved(ALERTS, amani);
    const second = await event(venue, at("08:00", "2027-02-05"), at("21:00", "2027-02-07"));
    expect((await saved(at("11:00", "2027-02-05"), amani)).queued).toBe(1);
    expect((await rows(amani.id)).map((x) => x.payload.eventId)).toEqual([first, second]);
  });

  it("two saved places are capped separately", async () => {
    const amani = await person("Amani");
    const [p1, p2] = [await place("Hornbill Taproom"), await place("Saffron Yard")];
    await save(amani, p1);
    await save(amani, p2);
    await event(p1, at("08:00"), at("21:00", "2027-02-06"));
    await event(p2, at("08:00"), at("21:00", "2027-02-06"));
    expect((await saved(ALERTS, amani)).queued).toBe(2);
    expect(new Set((await rows(amani.id)).map((x) => x.payload.placeId))).toEqual(new Set([p1, p2]));
  });

  it("a new offer: a deal alert, only with the marketing consent; an expired offer or an unsaved place gives nothing", async () => {
    const yes = await person("Amani", { marketing: true });
    const no = await person("Otieno");
    const venue = await place("Saffron Yard");
    const other = await place("Mercato Verde");
    await save(yes, venue);
    await save(no, venue);
    const d = await offer(venue, at("08:00"));
    await offer(venue, at("08:00"), "2027-02-01"); // already over
    await offer(other, at("08:00"));
    await saved(ALERTS, yes);
    await saved(ALERTS, no);
    expect((await rows(yes.id)).map((x) => [x.type, x.payload.dealId])).toEqual([["deal_alert", d]]);
    expect(await rows(no.id)).toEqual([]);
  });

  it("opted-out people get nothing: consent withdrawn, master switch off, place alerts off", async () => {
    const withdrawn = await person("Amani", { notifications: false });
    const masterOff = await person("Otieno");
    const typeOff = await person("Wanjiru");
    await owner()`insert into public.notification_prefs (user_id, type, push) values (${masterOff.id}, 'all', false), (${typeOff.id}, 'favourite_place_event', false)`;
    const venue = await place("Hornbill Taproom");
    await event(venue, at("08:00"), at("21:00", "2027-02-06"));
    for (const p of [withdrawn, masterOff, typeOff]) {
      await save(p, venue);
      expect((await saved(ALERTS, p)).queued).toBe(0);
      expect(await rows(p.id)).toEqual([]);
    }
  });

  it("an offer on alcohol, or any offer from a bar, is never sent", async () => {
    const amani = await person("Amani", { marketing: true });
    const grill = await place("Saffron Yard");
    const bar = await place("Hornbill Taproom", { category: "drinks" });
    await save(amani, grill);
    await save(amani, bar);
    await offer(bar, at("08:00"));
    await offer(grill, at("08:00"), "2027-02-28", "Happy hour cocktails");
    await saved(ALERTS, amani);
    expect(await rows(amani.id)).toEqual([]);
    const lunch = await offer(grill, at("08:30"), "2027-02-28", "Two pizzas for one");
    await saved(ALERTS, amani);
    expect((await rows(amani.id)).map((x) => x.payload.dealId)).toEqual([lunch]);
  });

  it("event alerts switched off means no offer alert either", async () => {
    const amani = await person("Amani", { marketing: true });
    await owner()`insert into public.notification_prefs (user_id, type, push) values (${amani.id}, 'favourite_place_event', false)`;
    const venue = await place("Saffron Yard");
    await save(amani, venue);
    await offer(venue, at("08:00"));
    expect((await saved(ALERTS, amani)).queued).toBe(0);
    expect(await rows(amani.id)).toEqual([]);
  });

  it("quiet hours: an alert made at 23:30 waits until 09:00", async () => {
    const amani = await person("Amani");
    const venue = await place("Hornbill Taproom");
    await save(amani, venue);
    await event(venue, at("23:00"), at("21:00", "2027-02-06"));
    let now = at("23:30");
    await saved(now, amani);
    const push = new MockPush();
    const n = new Notifier({ db: service(), push, clock: () => now, config: cfg });
    await n.drain(100, { userId: amani.id });
    expect((await rows(amani.id))[0]).toMatchObject({ state: "queued", deliverAfter: at("09:00", "2027-02-05") });
    expect(push.sent).toHaveLength(0);
    now = at("09:00", "2027-02-05");
    await n.drain(100, { userId: amani.id });
    expect((await rows(amani.id))[0]).toMatchObject({ state: "sent", class: "alert" });
  });
});
