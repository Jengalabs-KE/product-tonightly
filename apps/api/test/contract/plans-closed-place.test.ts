/**
 * A place that is closed at the plan's time, and a vote plan that was called off: what the organiser,
 * the members and the guests are told. Needs the test database. Every name and place here is made up.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { OPEN_LATE, caller, expectApiError, seedPlaces, signIn, testEnv, type TestEnv } from "../helpers";
import { instantOf } from "../../src/modules/plans/i-decide";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

const every = (range: string) => Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [String(d), [range]]));
const MORNINGS = every("07:00-11:00");
const TILL_NINE = every("10:00-21:00");
const day = (n: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Nairobi" }).format(new Date(Date.now() + n * 86_400_000));
const at = (time: string) => instantOf({ day: day(3), time }, "Africa/Nairobi").toISOString();
/** 19:00 to 22:00 in Nairobi, three days ahead. */
const EVENING = { start: at("19:00"), end: at("22:00") };

const setHours = (id: string, hours: object | null) => env.admin.sql`update public.places set hours = ${hours === null ? null : env.admin.sql.json(hours as never)} where id = ${id}`;

/** A vote plan with one place for each set of hours, named "Place 1", "Place 2" and so on. */
async function plan(hours: object[], over: object = {}) {
  const org = await signIn(env);
  const ids = await seedPlaces(env, hours.length + 1);
  for (const [i, id] of ids.entries()) {
    await env.admin.sql`update public.places set name = ${`Place ${i + 1}`} where id = ${id}`;
    if (hours[i]) await setHours(id, hours[i]!);
  }
  const { plan: p } = await org.client.call("createPlan", {
    body: { occasion: "dinner", planDate: day(3), proposedWindow: EVENING, preset: "simple", options: ids.slice(0, hours.length), ...over },
  });
  const params = { planId: p.id };
  const link = { linkCode: p.linkCode! };
  const joined = await caller(env).client.call("joinGuestPlan", { params: link, body: { firstName: "Baraka" } });
  const guest = caller(env, { headers: { "x-guest-token": joined.token } });
  const pitches = (await org.client.call("listPitches", { params })).pitches;
  const locks = async () => {
    await org.client.call("lockPlan", { params });
    return (await org.client.call("getPlan", { params })).plan.status;
  };
  return { org, ids, params, link, guest, locks, pitch: (i: number) => pitches.find((x) => x.placeId === ids[i])!.id };
}
const refused = async (work: Promise<unknown>): Promise<string> => (await expectApiError(work, 409, "conflict")).message;

describe("the lock says why no place can win, and what to do", () => {
  it("every place closed: names each one, and never says everyone passed or \"Just pick\"", async () => {
    const s = await plan([MORNINGS, TILL_NINE]);
    await s.guest.client.call("voteGuestPlan", { params: s.link, body: { pitchId: s.pitch(0), value: "in" } });
    const said = await refused(s.org.client.call("lockPlan", { params: s.params }));
    // Places offered together come in either order.
    expect(said).toMatch(/^No place can win yet\. /);
    expect(said).toContain(" Place 1: closed at the plan's time.");
    expect(said).toContain(" Place 2: closed for part of the time.");
    expect(said).toMatch(/ Add a place that is open then with "Pitch a spot", or agree another time\.$/);
    expect(said).not.toMatch(/just pick|everyone passed/i);
  });

  it("both ways out work: a place that is open, or another time", async () => {
    const add = await plan([MORNINGS]);
    await refused(add.org.client.call("lockPlan", { params: add.params }));
    await add.org.client.call("createPitch", { params: add.params, body: { placeId: add.ids[1]!, source: "search" } });
    expect(await add.locks()).toBe("locked");

    const move = await plan([MORNINGS]);
    const early = { start: at("08:00"), end: at("10:00") };
    await move.org.client.call("putAvailability", { params: move.params, body: { answer: "other_time", ranges: [early] } });
    const { options } = await move.org.client.call("listAvailability", { params: move.params });
    await move.org.client.call("confirmWindow", { params: move.params, body: options[0]!.range });
    expect(await move.locks()).toBe("locked");
  });

  it("a full list says to take a pitch back first; an agreed time is not offered again", async () => {
    const s = await plan([MORNINGS, MORNINGS, MORNINGS]);
    await s.org.client.call("confirmWindow", { params: s.params, body: EVENING });
    const said = await refused(s.org.client.call("lockPlan", { params: s.params }));
    expect(said).toMatch(/ Place [123], Place [123] and Place [123]: closed at the plan's time\./);
    expect(said).toContain("The list is full: take your pitch back, then add a place that is open then");
    expect(said).not.toContain("another time");
    await s.org.client.call("withdrawPitch", { params: { ...s.params, pitchId: s.pitch(0) } });
    await s.org.client.call("createPitch", { params: s.params, body: { placeId: s.ids[3]!, source: "search" } });
    expect(await s.locks()).toBe("locked");
  });

  it("a full list that nobody can take a place off says to start a new plan", async () => {
    const s = await plan([MORNINGS, MORNINGS, MORNINGS]);
    await env.admin.sql`update public.pitches set pitched_by = null, by_tilly = true where plan_id = ${s.params.planId}`;
    const said = await refused(s.org.client.call("lockPlan", { params: s.params }));
    expect(said).toMatch(/ The list is full: start a new plan, or agree another time\.$/);
    expect(said).not.toContain("pitch back");
  });

  it("with votes hidden, the co-organiser is not told how a place did", async () => {
    const s = await plan([OPEN_LATE, MORNINGS], { mode: "open" });
    const co = await signIn(env);
    await co.client.call("joinPlan", { body: s.link });
    await env.admin.sql`update public.plans set co_organiser_id = ${co.userId},
                          settings = settings || '{"hide_votes": true}'::jsonb where id = ${s.params.planId}`;
    await s.org.client.call("castVote", { params: { ...s.params, pitchId: s.pitch(0) }, body: { value: "pass" } });
    const theirs = await refused(co.client.call("lockPlan", { params: s.params }));
    expect(theirs).toContain("Place 1: can't win yet.");
    expect(theirs).not.toContain("Passes");
    expect(await refused(s.org.client.call("lockPlan", { params: s.params }))).toContain("Place 1: got Passes and nobody in.");
  });

  it("a \"just say you're in\" plan on a closed place says it is closed", async () => {
    const a = await signIn(env);
    const [placeId] = await seedPlaces(env, 1);
    await setHours(placeId!, MORNINGS);
    const said = await refused(a.client.call("createPlan", {
      body: { occasion: "dinner", planDate: day(3), proposedWindow: EVENING, preset: "simple", shape: "rsvp", options: [placeId!] },
    }));
    expect(said).toBe("That place is closed at the plan's time, so it can't be picked.");
  });

  it("everyone passed on an open place: says that, and not that it is closed", async () => {
    const s = await plan([OPEN_LATE, MORNINGS], { mode: "open" });
    await s.org.client.call("castVote", { params: { ...s.params, pitchId: s.pitch(0) }, body: { value: "pass" } });
    const said = await refused(s.org.client.call("lockPlan", { params: s.params }));
    expect(said).toContain("Place 1: got Passes and nobody in.");
    expect(said).toContain("Place 2: closed at the plan's time.");
  });

  it("a person's need is never named", async () => {
    const s = await plan([OPEN_LATE]);
    await env.admin.sql`update public.places set age_limit = 18 where id = ${s.ids[0]!}`;
    await env.admin.sql`update public.users set said_under_18 = true where id = ${s.org.userId}`;
    const said = await refused(s.org.client.call("lockPlan", { params: s.params }));
    expect(said).toBe("No place can win yet. Place 1: doesn't fit everyone's needs. Add another place with \"Pitch a spot\".");
  });

  it("picking a closed place says it is closed", async () => {
    const s = await plan([MORNINGS]);
    expect(await refused(s.org.client.call("updatePlan", { params: s.params, body: { lock: { pitchId: s.pitch(0), how: "pick" } } })))
      .toBe("That place is closed at the plan's time, so it can't be picked.");
  });

  it("a place that is closed and too small says both, when locked, picked and started as a one-place plan", async () => {
    const s = await plan([MORNINGS]);
    await env.admin.sql`update public.places set group_capacity = 1 where id = ${s.ids[0]!}`;
    expect(await refused(s.org.client.call("lockPlan", { params: s.params })))
      .toContain(" Place 1: closed at the plan's time and can't take a group of 2.");
    const both = "That place is closed at the plan's time and can't take a group of 2, so it can't be picked.";
    expect(await refused(s.org.client.call("updatePlan", { params: s.params, body: { lock: { pitchId: s.pitch(0), how: "pick" } } }))).toBe(both);
    expect(await refused(s.org.client.call("createPlan", {
      body: { occasion: "dinner", planDate: day(3), proposedWindow: EVENING, preset: "simple", shape: "rsvp", headCount: 2, options: [s.ids[0]!] },
    }))).toBe(both);
  });
});

describe("guests are told that a place is closed", () => {
  it("first on the place's own line, for part or all of the time, and nothing when open or not known", async () => {
    const s = await plan([MORNINGS, TILL_NINE, OPEN_LATE]);
    const metas = async () => (await s.guest.client.call("getGuestPlan", { params: s.link })).options.sort((x, y) => x.name.localeCompare(y.name)).map((o) => o.meta ?? "");
    const [all, part, open] = await metas();
    expect(all).toMatch(/^Closed at the plan's time/);
    expect(part).toMatch(/^Closed for part of the time/);
    expect(open).not.toMatch(/closed/i);
    await setHours(s.ids[0]!, null);
    expect((await metas())[0]).not.toMatch(/closed/i);
  });
});

describe("\"I decide\" on a place that is closed", () => {
  const ask = async (hours: object | null) => {
    const a = await signIn(env);
    const [placeId] = await seedPlaces(env, 1);
    await setHours(placeId!, hours);
    const { plan: p } = await a.client.call("createIDecide", { body: { placeId: placeId!, when: { day: day(3), time: "19:00" }, showName: true } });
    const params = { planId: p.id };
    return {
      a, placeId: placeId!, params, rev: p.version,
      host: async () => (await a.client.call("getPlan", { params })).plan.loop!.iDecide!,
      link: async () => (await caller(env).client.call("getGuestPlan", { params: { linkCode: p.linkCode! } })).iDecide!,
    };
  };

  it("tells the organiser and the link, before and after \"It's on\", which stays theirs to say", async () => {
    const s = await ask(MORNINGS);
    expect((await s.host()).closed).toBe("all");
    expect((await s.link()).closed).toBe("all");
    const on = (await s.a.client.call("confirmIDecide", { params: s.params, body: { rev: s.rev } })).plan;
    expect(on.loop!.iDecide).toMatchObject({ phase: "on", closed: "all" });
    // A time when it is open takes the warning away.
    await s.a.client.call("changeIDecideTime", { params: s.params, body: { rev: on.version, when: { day: day(3), time: "07:30" } } });
    expect(await s.host()).not.toHaveProperty("closed");
    await s.a.client.call("cancelPlan", { params: s.params });
  });

  it("part of the time, a place marked closed, and nothing when it is open or its hours are not known", async () => {
    expect((await (await ask(TILL_NINE)).host()).closed).toBe("part");
    expect(await (await ask(OPEN_LATE)).host()).not.toHaveProperty("closed");
    const s = await ask(null);
    expect(await s.host()).not.toHaveProperty("closed");
    await env.admin.sql`update public.places set status = 'closed_temporarily' where id = ${s.placeId}`;
    expect((await s.host()).closed).toBe("all");
  });
});

describe("a place that closes after the decision (walk 4, M5)", () => {
  it.each(["closed_temporarily", "closed_permanently"])("%s: the plan's own list says so", async (status) => {
    const s = await plan([OPEN_LATE]);
    expect(await s.locks()).toBe("locked");
    const target = async () => (await s.org.client.call("listPitches", { params: s.params })).pitches.find((p) => p.id === s.pitch(0))!.target;
    expect((await target())?.placeStatus).toBe("open");
    await env.admin.sql`update public.places set status = ${status} where id = ${s.ids[0]!}`;
    expect((await target())?.placeStatus).toBe(status);
  });

  it.each(["closed_temporarily", "closed_permanently"])("%s: the guest's card says so, to a guest and to the link alone", async (status) => {
    const s = await plan([OPEN_LATE]);
    expect(await s.locks()).toBe("locked");
    expect((await s.guest.client.call("getGuestPlan", { params: s.link })).winner?.placeStatus).toBe("open");
    await env.admin.sql`update public.places set status = ${status} where id = ${s.ids[0]!}`;
    expect((await s.guest.client.call("getGuestPlan", { params: s.link })).winner?.placeStatus).toBe(status);
    expect((await caller(env).client.call("getGuestPlan", { params: s.link })).winner?.placeStatus).toBe(status);
  });
});

describe("a vote plan that was called off", () => {
  it("says so to a guest and to the link alone, with no places, counts or names; bringing it back opens it again", async () => {
    const s = await plan([OPEN_LATE]);
    await s.org.client.call("cancelPlan", { params: s.params });
    const bare = { status: "cancelled", options: [], winner: null, names: null, organiser: null, inCount: 0, area: null };
    expect(await s.guest.client.call("getGuestPlan", { params: s.link })).toMatchObject({ ...bare, you: { firstName: "Baraka" } });
    expect(await caller(env).client.call("getGuestPlan", { params: s.link })).toMatchObject({ ...bare, you: null });
    // Every change says the same words.
    const late = await signIn(env);
    for (const work of [
      () => s.guest.client.call("voteGuestPlan", { params: s.link, body: { pitchId: s.pitch(0), value: "in" } }),
      () => s.guest.client.call("answerGuestPlan", { params: s.link, body: { state: "out" } }),
      () => caller(env).client.call("joinGuestPlan", { params: s.link, body: {} }),
      () => late.client.call("joinPlan", { body: s.link }),
    ]) expect((await expectApiError(work(), 409, "plan_closed")).message).toBe("This plan was called off.");
    expect((await expectApiError(caller(env).client.call("planPreview", { params: s.link }), 404, "not_found")).message).toBe("This plan was called off.");
    await s.org.client.call("restorePlan", { params: s.params });
    expect((await s.guest.client.call("getGuestPlan", { params: s.link })).options).toHaveLength(1);
  });

  it("a link that is off stays gone, and the page ends two days after the plan would have", async () => {
    const off = await plan([OPEN_LATE]);
    await off.org.client.call("updatePlan", { params: off.params, body: { settings: { anyoneWithLink: false } } });
    await off.org.client.call("cancelPlan", { params: off.params });
    await expectApiError(off.guest.client.call("getGuestPlan", { params: off.link }), 404, "link_gone");
    await expectApiError(caller(env).client.call("planPreview", { params: off.link }), 404, "not_found");

    const s = await plan([OPEN_LATE]);
    await s.org.client.call("cancelPlan", { params: s.params });
    const ended = (hours: number) => env.admin.sql`update public.plans set agreed_window = null,
      proposed_window = tstzrange(now() - make_interval(hours => ${hours + 3}), now() - make_interval(hours => ${hours}), '[)') where id = ${s.params.planId}`;
    await ended(46);
    expect((await s.guest.client.call("getGuestPlan", { params: s.link })).status).toBe("cancelled");
    await ended(49);
    await expectApiError(s.guest.client.call("getGuestPlan", { params: s.link }), 404, "link_gone");
  });
});
