/**
 * Every place outside Takes and chat where one person's name, words, photo or act could still reach somebody
 * across a block (pxblock step 2). Each is tried from both sides: the one who blocked, and the one who was.
 * Made-up people only.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { takesClient, type TakesClient } from "../../src/modules/takes/test/helpers";
import { handOverGoneOrganisers } from "../../src/modules/plans/organiser-gone";
import { ok, testCode } from "./bookings-self-helpers";
import { settleBlockAgain } from "../../src/modules/blocks/routes";
import { caller, expectApiError, seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";

let env: TestEnv;
let places: string[];
beforeAll(async () => {
  env = await testEnv({ parties: true });
  places = await seedPlaces(env, 3);
});
afterAll(async () => env.close());

type P = Awaited<ReturnType<typeof signIn>> & { api: TakesClient; name: string };
let n = 0;
async function named(first: string): Promise<P> {
  const p = await signIn(env);
  const name = `${first}${++n}`;
  await env.admin.sql`update public.users set first_name = ${name} where id = ${p.userId}`;
  return Object.assign(p, { name, api: takesClient(env, { token: p.token ?? null }) });
}
const block = (a: P, b: P) => a.api.call("blockUser", { params: { userId: b.userId } });
const sql = () => env.admin.sql;

/** A Plan by `owner` that `others` joined by its link, and said "in" to. */
async function planBy(owner: P, others: P[], status?: string, extra: Record<string, unknown> = {}) {
  const { plan } = await owner.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening(), ...extra } as never });
  for (const o of others) {
    await o.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    await o.client.call("setMyState", { params: { planId: plan.id }, body: { state: "in" } });
  }
  if (status) await sql()`update public.plans set status = ${status} where id = ${plan.id}`;
  return plan;
}
const inPlan = async (planId: string, p: P) => (await sql()`select 1 from public.plan_members where plan_id = ${planId} and user_id = ${p.userId}`).length === 1;
const notices = (p: P, type?: string) => sql()<{ type: string; payload: Record<string, unknown> }[]>`
  select type, payload from public.notifications where user_id = ${p.userId} and (${type ?? null}::text is null or type = ${type ?? null})`;
const everyNotice = async () => (await sql()<{ n: number }[]>`select count(*)::int as n from public.notifications`)[0]!.n;

/** Runs `fn` for both directions: a blocks b, and b blocks a. */
const bothWays = (title: string, fn: (block: (a: P, b: P) => Promise<unknown>) => Promise<void>) => {
  it(`${title} (the one who blocked)`, () => fn((a, b) => block(a, b)));
  it(`${title} (the one who was blocked)`, () => fn((a, b) => block(b, a)));
};

describe("what a block does to the plans, requests and crews of the two", () => {
  it.each(["locked", "booking", "booked"])("a %s plan the blocker runs: out, without a word, and no booking is changed", async (status) => {
    const [a, b, c] = [await named("Amina"), await named("Baraka"), await named("Chebet")];
    const plan = await planBy(a, [b, c], status);
    const [bk] = await sql()<{ id: string }[]>`
      insert into public.bookings (code, plan_id, place_id, attempt, route, state, confirmed_by, party_size, requested_slot)
      values (${testCode()}, ${plan.id}, ${places[0]!}, 1, 'whatsapp', 'confirmed', 'venue', 3, now() + interval '1 day') returning id`;
    const before = await everyNotice();
    const lines = (await sql()`select 1 from public.plan_messages where plan_id = ${plan.id}`).length;

    expect((await a.api.call("getBlockEffects", { params: { userId: b.userId } })).plans).toEqual([expect.objectContaining({ planId: plan.id, booked: true })]);
    await block(a, b);

    expect(await inPlan(plan.id, b)).toBe(false);
    expect(await inPlan(plan.id, c)).toBe(true);
    expect(await everyNotice()).toBe(before);
    expect((await sql()`select 1 from public.plan_messages where plan_id = ${plan.id}`).length).toBe(lines);
    expect(await sql()`select 1 from public.plan_removals where plan_id = ${plan.id}`).toHaveLength(0);
    expect(await sql()`select 1 from public.booking_events where booking_id = ${bk!.id}`).toHaveLength(0);
    const [after] = await sql()<{ state: string; partySize: number }[]>`select state, party_size from public.bookings where id = ${bk!.id}`;
    expect(after).toEqual({ state: "confirmed", partySize: 3 });
  });

  it("the sheet lists only the blocker's own live plans and crews, and says nothing about the other's", async () => {
    const [a, b, c] = [await named("Amina"), await named("Baraka"), await named("Chebet")];
    const open = await planBy(a, [b]);
    const over = await planBy(a, [b], "happened");
    const theirs = await planBy(b, [a]);
    const others = await planBy(c, [a, b]);
    const e = await a.api.call("getBlockEffects", { params: { userId: b.userId } });
    expect(e.plans.map((p) => [p.planId, p.booked])).toEqual([[open.id, false]]);
    expect(e.crews).toEqual([]);
    expect((await b.api.call("getBlockEffects", { params: { userId: a.userId } })).plans.map((p) => p.planId)).toEqual([theirs.id]);
    await block(a, b);
    expect(await inPlan(over.id, b)).toBe(true);
    expect(await inPlan(theirs.id, a)).toBe(true);
    expect(await inPlan(others.id, a) && (await inPlan(others.id, b))).toBe(true);
    expect((await a.api.call("getBlockEffects", { params: { userId: b.userId } })).plans).toEqual([]);
  });

  bothWays("a request to join that waits for an answer is gone, and cannot be answered or made again", async (doBlock) => {
    const [a, b] = [await named("Amina"), await named("Baraka")];
    const { plan } = await a.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
    await sql()`update public.plans set settings = settings || '{"approval_needed": true}'::jsonb where id = ${plan.id}`;
    await b.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    expect(await notices(a, "plan_join_request")).toHaveLength(1);
    await doBlock(a, b);
    expect(await inPlan(plan.id, b)).toBe(false);
    await expectApiError(a.client.call("approveMember", { params: { planId: plan.id, userId: b.userId } } as never), 404);
    await expectApiError(b.client.call("joinPlan", { body: { linkCode: plan.linkCode! } }), 404);
    // The notice about them was not sent yet, and is not sent now.
    expect(await sql()`select 1 from public.notifications where user_id = ${a.userId} and type = 'plan_join_request' and state = 'queued'`).toHaveLength(0);
  });

  it("blocking while the other is being let in leaves nobody behind", async () => {
    for (let i = 0; i < 5; i++) {
      const [a, b] = [await named("Amina"), await named("Baraka")];
      const { plan } = await a.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
      await Promise.allSettled([b.client.call("joinPlan", { body: { linkCode: plan.linkCode! } }), block(a, b)]);
      expect(await inPlan(plan.id, b)).toBe(false);
    }
  });

  it("a plan called off before the block comes back without the blocked person, who hears nothing", async () => {
    const [a, b, c] = [await named("Amina"), await named("Baraka"), await named("Chebet")];
    const plan = await planBy(a, [b, c]);
    await a.client.call("cancelPlan", { params: { planId: plan.id } });
    await block(a, b);
    await a.client.call("restorePlan", { params: { planId: plan.id } } as never);
    expect(await inPlan(plan.id, b)).toBe(false);
    expect(await notices(b, "plan_restored")).toHaveLength(0);
    expect(await notices(c, "plan_restored")).toHaveLength(1);
  });
});

describe("a refusal never shows that there is a block", () => {
  bothWays("joining by code or link, and the link's page, say what they say to anybody", async (doBlock) => {
    const [org, p, c] = [await named("Amina"), await named("Baraka"), await named("Chebet")];
    const plan = await planBy(org, []);
    const over = await planBy(org, [], "expired");
    await doBlock(org, p);
    const said = async (x: Promise<unknown>) => { const e = await expectApiError(x, 404); return [e.code, e.message]; };
    const wrongCode = await said(p.client.call("joinPlan", { body: { keycode: "ZZZZZZ" } }));
    expect(await said(p.client.call("joinPlan", { body: { keycode: plan.keycode! } }))).toEqual(wrongCode);
    const ended = await said(p.client.call("planPreview", { params: { linkCode: over.linkCode! } }));
    expect(await said(p.client.call("planPreview", { params: { linkCode: plan.linkCode! } }))).toEqual(ended);
    expect(await said(p.client.call("joinPlan", { body: { linkCode: plan.linkCode! } }))).toEqual(ended);
    expect((await c.client.call("planPreview", { params: { linkCode: plan.linkCode! } })).joinable).toBe(true);
    // Called off: the page and joining still agree.
    await org.client.call("cancelPlan", { params: { planId: plan.id } });
    expect(await said(p.client.call("planPreview", { params: { linkCode: plan.linkCode! } }))).toEqual(ended);
    expect(await said(p.client.call("joinPlan", { body: { linkCode: plan.linkCode! } }))).toEqual(ended);
    await org.client.call("restorePlan", { params: { planId: plan.id } });
    expect((await caller(env).client.call("planPreview", { params: { linkCode: plan.linkCode! } })).joinable).toBe(true);
  });
});

it("a member who blocked the organiser, and stays, can still open the plan's link", async () => {
  const [org, m] = [await named("Amina"), await named("Baraka")];
  const plan = await planBy(org, [m]);
  await block(m, org);
  expect((await m.client.call("planPreview", { params: { linkCode: plan.linkCode! } })).memberCount).toBe(2);
});

describe("a block and something that did not see it", () => {
  const again = (a: P, b: P) => env.deps.db.service(null, (tx) => settleBlockAgain(tx, a.userId, b.userId));

  it("looks again twice after a block, on its own, and not once it is off", async () => {
    const [a, b] = [await named("Amina"), await named("Baraka")];
    await block(a, b);
    const jobs = await sql()<{ runAt: Date }[]>`select run_at from public.jobs where kind = 'blocks.settle' and payload ->> 'blockerId' = ${a.userId} order by run_at`;
    expect(jobs).toHaveLength(2);
    await sql()`insert into public.follows (follower_id, followed_id) values (${b.userId}, ${a.userId})`;
    await sql()`update public.jobs set run_at = now() - interval '1 second', priority = 0 where kind = 'blocks.settle' and payload ->> 'blockerId' = ${a.userId}`;
    await env.worker.tick();
    const follows = () => sql()`select 1 from public.follows where follower_id = ${b.userId} and followed_id = ${a.userId}`;
    expect(await follows()).toHaveLength(0);
    await a.api.call("unblockUser", { params: { userId: b.userId } });
    await sql()`insert into public.follows (follower_id, followed_id) values (${b.userId}, ${a.userId})`;
    expect(await again(a, b)).toEqual({ settled: false });
    expect(await follows()).toHaveLength(1);
  });

  it("a plan started, and a plan taken over, in the same second are put right", async () => {
    const [a, b, c] = [await named("Amina"), await named("Baraka"), await named("Chebet")];
    const theirs = await planBy(b, []);
    const mine = await planBy(c, [a, b]);
    await block(a, b);
    // As if each had committed a moment after the block looked.
    await sql()`insert into public.plan_members (plan_id, user_id, role, state) values (${theirs.id}, ${a.userId}, 'member', 'invited')`;
    await sql()`update public.plan_members set role = 'member' where plan_id = ${mine.id} and user_id = ${c.userId}`;
    await sql()`update public.plan_members set role = 'organiser' where plan_id = ${mine.id} and user_id = ${a.userId}`;
    await sql()`update public.plans set organiser_id = ${a.userId} where id = ${mine.id}`;
    await again(a, b);
    expect(await inPlan(theirs.id, a)).toBe(false);
    expect(await inPlan(mine.id, b)).toBe(false);
    expect(await inPlan(mine.id, a) && (await inPlan(mine.id, c))).toBe(true);
  });

  it("a crew taken over in the same second is put right", async () => {
    const [a, b, c] = [await named("Amina"), await named("Baraka"), await named("Chebet")];
    for (const p of [a, b]) await p.client.call("follow", { params: { userId: c.userId } });
    const { crew } = await c.client.call("createCrew", { body: { name: "Friday", memberIds: [a.userId, b.userId] } });
    await block(a, b);
    await sql()`update public.crew_members set role = 'member' where crew_id = ${crew.id} and user_id = ${c.userId}`;
    await sql()`update public.crew_members set role = 'owner' where crew_id = ${crew.id} and user_id = ${a.userId}`;
    await again(a, b);
    const left = await sql()<{ userId: string }[]>`select user_id from public.crew_members where crew_id = ${crew.id}`;
    expect(left.map((x) => x.userId).sort()).toEqual([a.userId, c.userId].sort());
  });

  it("an unblock waits for the second look, so nobody let back in is taken out", async () => {
    const [a, b] = [await named("Amina"), await named("Baraka")];
    await block(a, b);
    let off = false;
    let unblocking: Promise<unknown> | undefined;
    await env.deps.db.service(null, async (tx) => {
      await settleBlockAgain(tx, a.userId, b.userId);
      unblocking = a.api.call("unblockUser", { params: { userId: b.userId } }).then(() => (off = true));
      await new Promise((r) => setTimeout(r, 300));
      expect(off).toBe(false);
    });
    await unblocking;
    expect(off).toBe(true);
  });

  bothWays("an invitation nobody answered does not come back with a plan that was called off", async (doBlock) => {
    const [org, p] = [await named("Amina"), await named("Baraka")];
    const plan = await planBy(org, []);
    await sql()`insert into public.plan_members (plan_id, user_id, role, state) values (${plan.id}, ${p.userId}, 'member', 'invited')`;
    await org.client.call("cancelPlan", { params: { planId: plan.id } });
    await doBlock(org, p);
    await org.client.call("restorePlan", { params: { planId: plan.id } });
    expect(await inPlan(plan.id, p)).toBe(false);
    expect(await notices(p, "plan_restored")).toHaveLength(0);
  });
});

describe("a new organiser", () => {
  it("somebody who blocked a person who stays comes after the others", async () => {
    const [a, b, c, d] = [await named("Amina"), await named("Baraka"), await named("Chebet"), await named("Dedan")];
    const plan = await planBy(a, [b, c, d]);
    await block(b, c); // b joined first
    await a.client.call("removeMember", { params: { planId: plan.id, userId: a.userId } });
    const [p] = await sql()<{ organiserId: string }[]>`select organiser_id from public.plans where id = ${plan.id}`;
    expect(p!.organiserId).toBe(d.userId);
    expect(await inPlan(plan.id, b) && (await inPlan(plan.id, c))).toBe(true);
  });

  it.each(["leaves", "deletes their account"])("when only they are left to take over (the organiser %s), the person they blocked is taken out without a word", async (how) => {
    const [a, b, c] = [await named("Amina"), await named("Baraka"), await named("Chebet")];
    const plan = await planBy(a, [b, c]);
    await block(b, c);
    if (how === "leaves") await a.client.call("removeMember", { params: { planId: plan.id, userId: a.userId } });
    else {
      await sql()`update public.users set deleted_at = now() where id = ${a.userId}`;
      await handOverGoneOrganisers(env.deps);
    }
    const [p] = await sql()<{ organiserId: string }[]>`select organiser_id from public.plans where id = ${plan.id}`;
    expect(p!.organiserId).toBe(b.userId);
    expect(await inPlan(plan.id, c)).toBe(false);
    expect(await notices(c)).toHaveLength(0);
  });

  it("a crew: the next owner is somebody without a block in it, else the people they blocked leave", async () => {
    const [a, b, c, d] = [await named("Amina"), await named("Baraka"), await named("Chebet"), await named("Dedan")];
    for (const p of [b, c, d]) await p.client.call("follow", { params: { userId: a.userId } });
    const { crew } = await a.client.call("createCrew", { body: { name: "Friday", memberIds: [b.userId, c.userId, d.userId] } });
    const { crew: two } = await a.client.call("createCrew", { body: { name: "Sunday", memberIds: [b.userId, c.userId] } });
    const { crew: mine } = await b.client.call("createCrew", { body: { name: "Mine", memberIds: [] } });
    // Joined in this order.
    for (const [i, p] of [b, c, d].entries()) await sql()`update public.crew_members set joined_at = now() + make_interval(secs => ${i}) where user_id = ${p.userId}`;
    await block(b, c);
    expect((await b.api.call("getBlockEffects", { params: { userId: c.userId } })).crews).toEqual([]);
    for (const id of [crew.id, two.id]) await a.client.call("removeCrewMember", { params: { crewId: id, userId: a.userId } });
    const owner = async (id: string) => (await sql()<{ userId: string }[]>`select user_id from public.crew_members where crew_id = ${id} and role = 'owner'`)[0]!.userId;
    const has = async (id: string, p: P) => (await sql()`select 1 from public.crew_members where crew_id = ${id} and user_id = ${p.userId}`).length === 1;
    expect(await owner(crew.id)).toBe(d.userId);
    expect(await has(crew.id, c)).toBe(true);
    expect(await owner(two.id)).toBe(b.userId);
    expect(await has(two.id, c)).toBe(false);
    expect(await owner(mine.id)).toBe(b.userId);
  });
});

describe("in a plan somebody else runs, neither reaches the other", () => {
  bothWays("a place put forward: the place stays, the note and the name do not", async (doBlock) => {
    const [a, b, c] = [await named("Amina"), await named("Baraka"), await named("Chebet")];
    const plan = await planBy(c, [a, b]);
    await sql()`update public.plans set settings = settings || '{"show_pitched_by": true, "anonymous_pitches": false}'::jsonb where id = ${plan.id}`;
    await b.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: places[0]!, note: "Test note from B", source: "search" } });
    const pitch = async (p: P) => (await p.client.call("listPitches", { params: { planId: plan.id } })).pitches[0]!;
    expect(await pitch(a)).toMatchObject({ note: "Test note from B", pitchedBy: b.userId });
    await doBlock(a, b);
    expect(await pitch(a)).toMatchObject({ placeId: places[0], note: null, pitchedBy: null });
    expect(await pitch(b)).toMatchObject({ note: "Test note from B", pitchedBy: b.userId });
    expect(await pitch(c)).toMatchObject({ note: "Test note from B", pitchedBy: b.userId });
  });

  bothWays("the plan view and its card do not name the other", async (doBlock) => {
    const [a, b] = [await named("Amina"), await named("Baraka")];
    // Only the side that is not the organiser stays in the plan, so b runs it.
    const plan = await planBy(b, [a]);
    const words = async () => JSON.stringify(await a.client.call("getPlan", { params: { planId: plan.id } }));
    expect(await words()).toContain(b.name);
    await doBlock(a, b);
    if (await inPlan(plan.id, a)) expect(await words()).not.toContain(b.name);
    else await expectApiError(a.client.call("getPlan", { params: { planId: plan.id } }), 404);
  });

  bothWays("the night: who is here and who is home safe", async (doBlock) => {
    const [a, b, c] = [await named("Amina"), await named("Baraka"), await named("Chebet")];
    const plan = await planBy(c, [a, b], "booked");
    const at = { params: { planId: plan.id } };
    await doBlock(a, b);
    for (const p of [a, b]) {
      await p.client.call("nightHere", at);
      await p.client.call("nightHomeSafe", at);
    }
    const night = async (p: P) => {
      const x = await p.client.call("getNight", at);
      return [x.here.map((m) => m.userId).sort(), x.homeSafe.map((m) => m.userId).sort()];
    };
    expect(await night(a)).toEqual([[a.userId], [a.userId]]);
    expect(await night(b)).toEqual([[b.userId], [b.userId]]);
    const both = [a.userId, b.userId].sort();
    expect(await night(c)).toEqual([both, both]);
    expect(await notices(a, "night_home_safe")).toHaveLength(0);
    expect(await notices(b, "night_home_safe")).toHaveLength(0);
    expect(await notices(c, "night_home_safe")).toHaveLength(2);
  });

  bothWays("the album: the other's photos and name", async (doBlock) => {
    const [a, b, c] = [await named("Amina"), await named("Baraka"), await named("Chebet")];
    const plan = await planBy(c, [a, b], "happened");
    for (const p of [a, b]) {
      await sql()`insert into public.plan_album_photos (plan_id, user_id, path, content_type, bytes, consent_at, ready_at)
                  values (${plan.id}, ${p.userId}, ${`${plan.id}/${p.userId}.jpg`}, 'image/jpeg', 10, now(), now())`;
    }
    const names = async (p: P) => (await p.client.call("getAlbum", { params: { planId: plan.id } })).photos.map((x) => x.addedBy.firstName).sort();
    expect(await names(a)).toEqual([a.name, b.name].sort());
    await doBlock(a, b);
    expect(await names(a)).toEqual([a.name]);
    expect(await names(b)).toEqual([b.name]);
    expect(await names(c)).toEqual([a.name, b.name].sort());
  });

  // One way round only: when the organiser blocks a member, the member is out of the plan.
  it("\"Nudge\" and \"Running late\" do not pass between the organiser and a member who blocked them", async () => {
    const [org, m, c] = [await named("Amina"), await named("Baraka"), await named("Chebet")];
    const plan = await planBy(org, [m, c]);
    await block(m, org);
    expect(await inPlan(plan.id, m)).toBe(true);
    await org.client.call("nudgeFriends", { params: { planId: plan.id } });
    expect(await notices(m, "plan_nudge")).toHaveLength(0);
    expect(await notices(c, "plan_nudge")).toHaveLength(1);
    await sql()`update public.plans set status = 'booked' where id = ${plan.id}`;
    await m.client.call("answerStillComing", { params: { planId: plan.id }, body: { answer: "late" } });
    expect(await notices(org, "plan_running_late")).toHaveLength(0);
    await c.client.call("answerStillComing", { params: { planId: plan.id }, body: { answer: "late" } });
    expect(await notices(org, "plan_running_late")).toHaveLength(1);
  });
});

/** The organiser runs the plan, and a member of it blocked them (the member stays). */
describe("a plan whose organiser a member blocked: neither is named to the other", () => {
  it("\"Most people\": the line", async () => {
    const [org, m, c] = [await named("Amina"), await named("Baraka"), await named("Chebet")];
    const plan = await planBy(org, []);
    await org.client.call("updatePlan", { params: { planId: plan.id }, body: { seatLimit: 1 } });
    for (const p of [m, c]) {
      await p.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
      await p.client.call("setMyState", { params: { planId: plan.id }, body: { state: "in" } });
    }
    const line = async () => (await org.client.call("getPlan", { params: { planId: plan.id } })).plan.seats!.line!.map((l) => l.firstName);
    expect(await line()).toEqual([m.name, c.name]);
    await block(m, org);
    expect(await line()).toEqual([null, c.name]);
  });

  it("\"I decide\": who answered", async () => {
    const [org, m, c] = [await named("Amina"), await named("Baraka"), await named("Chebet")];
    const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Nairobi" }).format(new Date(Date.now() + 3 * 86_400_000));
    const { plan } = await org.client.call("createIDecide", { body: { placeId: places[0]!, when: { day, time: "19:00" }, showName: true } });
    for (const p of [m, c]) await p.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    const people = async () => (await org.client.call("getPlan", { params: { planId: plan.id } })).plan.loop!.iDecide!.people!.map((p) => p.name);
    expect(await people()).toEqual(expect.arrayContaining([m.name, c.name]));
    await block(m, org);
    expect(await people()).toEqual(expect.arrayContaining(["Someone", c.name]));
    expect(await people()).not.toContain(m.name);
  });

  it("\"Ask for another place\": the ask is there, without the name, and no notice goes either way", async () => {
    const [org, m, c] = [await named("Amina"), await named("Baraka"), await named("Chebet")];
    const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening(), preset: "simple", options: places } });
    for (const p of [m, c]) await p.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    const { pitches } = await org.client.call("listPitches", { params: { planId: plan.id } });
    const vote = (p: P, i: number) => p.client.call("castVote", { params: { planId: plan.id, pitchId: pitches[i]!.id }, body: { value: "in" } });
    await vote(org, 0);
    await vote(m, 1);
    await vote(c, 0);
    await org.client.call("lockPlan", { params: { planId: plan.id } });
    await block(m, org);
    await m.client.call("createRepickAsk", { params: { planId: plan.id }, body: { reason: "too_far" } });
    const raw = JSON.stringify(await org.client.call("listRepickAsks", { params: { planId: plan.id } }));
    expect(raw).toContain("too_far");
    expect(raw).not.toContain(m.name);
    expect(await notices(org, "plan_repick_ask")).toHaveLength(0);
  });

  it("the booking's \"Confirmed by …\"", async () => {
    const [org, m, c] = [await named("Amina"), await named("Baraka"), await named("Chebet")];
    const plan = await planBy(org, [m, c], "locked");
    await ok(org, "POST", `/plans/${plan.id}/bookings/self`, { route: "call", saidYes: true, placeId: places[0], slot: tomorrowEvening().proposedWindow.start, partySize: 3 }, 201);
    const label = async (p: P) => (await ok(p, "GET", `/plans/${plan.id}/bookings`)).booking.label;
    expect(await label(m)).toBe(`Confirmed by ${org.name}`);
    await block(m, org);
    expect(await label(m)).toBe("Confirmed by the organiser");
    expect(await label(c)).toBe(`Confirmed by ${org.name}`);
  });

  it("the bill: somebody who left the plan is not named to a person across a block", async () => {
    const [org, m, c] = [await named("Amina"), await named("Baraka"), await named("Chebet")];
    const plan = await planBy(org, [m, c], "happened");
    await org.client.call("createSquareUp", { params: { planId: plan.id }, body: {
      split: { mode: "even", members: [org.userId, m.userId, c.userId], totalCents: 300_000 }, payToNumber: "+254700000002", shareNumber: true, venueName: "Made-up Grill" } });
    await sql()`delete from public.plan_members where plan_id = ${plan.id} and user_id = ${c.userId}`;
    const read = async (p: P) => (await p.client.call("getSquareUp", { params: { planId: plan.id } })).squareUp!.lines.map((l) => l.name);
    expect(await read(m)).toContain(c.name);
    await block(c, m);
    expect(await read(m)).not.toContain(c.name);
    expect(await read(org)).toContain(c.name);
  });
});

describe("paying back", () => {
  bothWays("no request or reminder crosses; the part is still on the bill", async (doBlock) => {
    const [org, payer, m, c] = [await named("Amina"), await named("Baraka"), await named("Chebet"), await named("Dedan")];
    const plan = await planBy(org, [payer, m, c], "happened");
    await doBlock(payer, m);
    await payer.client.call("createSquareUp", { params: { planId: plan.id }, body: {
      split: { mode: "even", members: [payer.userId, m.userId, c.userId], totalCents: 300_000 }, payToNumber: "+254700000002", shareNumber: true, venueName: "Made-up Grill" } });
    for (const p of [m, c]) await payer.client.call("squareUpShare", { params: { planId: plan.id, userId: p.userId }, body: { action: "remind" } });
    expect(await notices(m)).toHaveLength(0);
    expect((await notices(c)).map((x) => x.type).filter((t) => t.startsWith("squareup")).sort()).toEqual(["squareup_reminder", "squareup_request"]);
    expect((await m.client.call("getSquareUp", { params: { planId: plan.id } })).squareUp!.lines.map((l) => l.userId)).toContain(m.userId);
  });

  it("before a block, says that the person paid a bill that is still open", async () => {
    const [org, payer] = [await named("Amina"), await named("Baraka")];
    const plan = await planBy(org, [payer], "booked");
    await payer.client.call("createSquareUp", { params: { planId: plan.id }, body: {
      split: { mode: "even", members: [payer.userId, org.userId], totalCents: 200_000 }, payToNumber: "+254700000002", shareNumber: true, venueName: "Made-up Grill" } });
    expect((await org.api.call("getBlockEffects", { params: { userId: payer.userId } })).plans).toMatchObject([{ planId: plan.id, bill: true }]);
  });
});

describe("parties", () => {
  const party = async (host: P) => {
    const d = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10);
    const start = `${d}T17:00:00.000Z`;
    return host.client.call("createParty", { body: {
      title: "Test party", type: "birthday", planDate: d, window: { start, end: new Date(Date.parse(start) + 5 * 3600_000).toISOString() },
      plusOnesAllowed: 0, questions: [], adultsOnly: false, approvalNeeded: false,
    } as never });
  };
  const going = (p: P, planId: string, linkCode: string) =>
    p.client.call("rsvpParty", { params: { planId }, body: { linkCode, answer: "going", answers: {}, plusOnes: 0 } as never });

  bothWays("a co-host's update, and a guest's answer, do not cross", async (doBlock) => {
    const [host, co, g, other] = [await named("Host"), await named("Cohost"), await named("Guest"), await named("Other")];
    const made = await party(host);
    const planId = made.party.planId;
    await sql()`insert into public.plan_members (plan_id, user_id, role, state) values (${planId}, ${co.userId}, 'cohost', 'in')`;
    await doBlock(co, g);
    for (const p of [g, other]) await going(p, planId, made.host!.linkCode);
    expect((await notices(co, "party_rsvp")).map((x) => x.payload.userId)).toEqual([other.userId]);
    expect((await notices(host, "party_rsvp")).map((x) => x.payload.userId).sort()).toEqual([g.userId, other.userId].sort());
    await co.client.call("postPartyMessage", { params: { planId }, body: { body: "Test update from the co-host" } });
    await host.client.call("postPartyMessage", { params: { planId }, body: { body: "Test update from the host" } });
    const read = async (p: P) => (await p.client.call("listPartyMessages", { params: { planId } })).messages.map((m) => m.body).sort();
    expect(await read(g)).toEqual(["Test update from the host"]);
    expect(await read(other)).toEqual(["Test update from the co-host", "Test update from the host"]);
    expect(await notices(g, "party_message")).toHaveLength(1);
    expect(await notices(other, "party_message")).toHaveLength(2);
    const list = async (p: P) => (await p.client.call("listPartyGuests", { params: { planId } })).guests.map((x) => x.userId).sort();
    expect(await list(co)).toEqual([other.userId]);
    expect(await list(host)).toEqual([g.userId, other.userId].sort());
  });

  it("a co-host of the blocker's party does not stay on", async () => {
    const [host, co] = [await named("Host"), await named("Cohost")];
    const { party: p } = await party(host);
    await sql()`insert into public.plan_members (plan_id, user_id, role, state) values (${p.planId}, ${co.userId}, 'cohost', 'in')`;
    await block(host, co);
    expect(await inPlan(p.planId, co)).toBe(false);
    expect(await inPlan(p.planId, host)).toBe(true);
  });

  bothWays("the answer to a party goes with the block, and an unblock does not bring it back", async (doBlock) => {
    const [host, g] = [await named("Host"), await named("Guest")];
    const made = await party(host);
    await going(g, made.party.planId, made.host!.linkCode);
    const before = await everyNotice();
    await doBlock(host, g);
    await host.api.call("unblockUser", { params: { userId: g.userId } });
    await g.api.call("unblockUser", { params: { userId: host.userId } });
    expect(await sql()`select 1 from public.party_rsvps where plan_id = ${made.party.planId}`).toHaveLength(0);
    expect(await everyNotice()).toBe(before);
  });
});

/** Two or three places at one price, so a vote can tie on everything. */
async function loopPlanBy(owner: P, others: P[], extra: Record<string, unknown> = {}, count = 2) {
  const options = await seedPlaces(env, count, { priceMinor: 150000 });
  const plan = await planBy(owner, others, undefined, { preset: "simple", mode: "open", options, ...extra });
  const { pitches } = await owner.client.call("listPitches", { params: { planId: plan.id } });
  const ids = options.map((o) => pitches.find((x) => x.placeId === o)!.id);
  return { planId: plan.id, ids };
}
const coOrganiser = (planId: string, p: P) => sql()`update public.plans set co_organiser_id = ${p.userId} where id = ${planId}`;
const vote = (p: P, planId: string, pitchId: string) => p.client.call("castVote", { params: { planId, pitchId }, body: { value: "in" } });
const pick = (p: P, planId: string, pitchId: string) => p.client.call("updatePlan", { params: { planId }, body: { lock: { pitchId, how: "pick" } } });

/** The decision line in the three places a person reads it. */
async function lines(p: P, planId: string) {
  const at = { params: { planId } };
  const { result } = await p.client.call("getResult", at);
  const chat = (await p.client.call("listMessages", { ...at, query: {} } as never)).messages.filter((m) => m.kind === "locked").map((m) => m.body);
  return { plan: (await p.client.call("getPlan", at)).plan.loop!.result!.reason, chat: chat[0], page: result.why!.line, summary: result.summary, reasons: result.reasons };
}
const same = (line: string) => ({ plan: line, chat: line, page: line, summary: line, reasons: [line] });
const quiet = (line: string, name: string) => line.replace(name, "The organiser");

describe("the line that says how a plan was decided", () => {
  // The person who picks is the co-organiser of a plan somebody else runs, so both stay.
  for (const when of ["before", "after"] as const) {
    bothWays(`picked ${when} the block: the other reads "The organiser", everybody else the name`, async (doBlock) => {
      const [org, co, m, c] = [await named("Amina"), await named("Baraka"), await named("Chebet"), await named("Dedan")];
      const { planId, ids } = await loopPlanBy(org, [co, m, c]);
      await coOrganiser(planId, co);
      if (when === "after") await doBlock(co, m);
      await vote(c, planId, ids[0]!);
      await pick(co, planId, ids[1]!);
      const line = (await lines(org, planId)).page;
      expect(line).toMatch(new RegExp(`^${co.name} picked this\\. The vote had .+ ahead, 1 to 0\\.$`));
      if (when === "before") {
        expect(await lines(m, planId)).toEqual(same(line));
        await doBlock(co, m);
      }
      expect(await lines(m, planId)).toEqual(same(quiet(line, co.name)));
      for (const p of [org, co, c]) expect(await lines(p, planId)).toEqual(same(line));
    });
  }

  bothWays("confirmed with no votes, and a tie that one person settled", async (doBlock) => {
    const [org, co, m] = [await named("Amina"), await named("Baraka"), await named("Chebet")];
    const lockBy = (planId: string) => co.client.call("lockPlan", { params: { planId } });
    const none = await loopPlanBy(org, [co, m]);
    const tie = await loopPlanBy(org, [co, m]);
    for (const x of [none, tie]) await coOrganiser(x.planId, co);
    await vote(org, tie.planId, tie.ids[0]!);
    await vote(co, tie.planId, tie.ids[1]!);
    for (const x of [none, tie]) await lockBy(x.planId);
    await doBlock(co, m);
    const [a, b] = [(await lines(org, none.planId)).page, (await lines(org, tie.planId)).page];
    expect(a).toMatch(new RegExp(` ${co.name} confirmed it\\.$`));
    expect(b).toMatch(new RegExp(` ${co.name} locked it on .+\\.$`));
    expect(await lines(m, none.planId)).toEqual(same(quiet(a, co.name)));
    expect(await lines(m, tie.planId)).toEqual(same(quiet(b, co.name)));
    expect(await lines(co, tie.planId)).toEqual(same(b));
  });

  it("the organiser is named by a tie and by the coin: not to a member who blocked them", async () => {
    const [org, m, c] = [await named("Amina"), await named("Baraka"), await named("Chebet")];
    const tie = await loopPlanBy(org, [m, c], { mode: "simple" });
    await vote(c, tie.planId, tie.ids[0]!);
    await vote(org, tie.planId, tie.ids[1]!);
    await org.client.call("lockPlan", { params: { planId: tie.planId } });
    const coin = await loopPlanBy(org, [m, c]);
    for (const id of coin.ids) await vote(c, coin.planId, id);
    await sql()`update public.plans set deadline = now() - interval '20 minutes', settings = settings || '{"custom_deadline": true}'::jsonb where id = ${coin.planId}`;
    await sql()`update public.job_timers set due_at = now() - interval '1 minute' where target_id = ${coin.planId} and fired_at is null`;
    // The timer's job goes first: the tick takes 50, and other files' jobs may be waiting.
    await env.worker.sweepTimers();
    await sql()`update public.jobs set priority = 0 where state = 'queued' and payload ->> 'planId' = ${coin.planId}`;
    await env.worker.tick();
    await block(m, org);
    const [a, b] = [(await lines(c, tie.planId)).page, (await lines(c, coin.planId)).page];
    expect(a).toContain(`${org.name}'s pick, `);
    expect(b).toContain(`no pick from ${org.name}, so`);
    expect(await lines(m, tie.planId)).toEqual(same(quiet(a, org.name)));
    expect(await lines(m, coin.planId)).toEqual(same(b.replace(org.name, "the organiser")));
  });

  it("while the plan is open, the plan view does not name the organiser either", async () => {
    const [org, m, c] = [await named("Amina"), await named("Baraka"), await named("Chebet")];
    const { planId, ids } = await loopPlanBy(org, [m, c], { mode: "simple" });
    for (const [i, p] of [org, m, c].entries()) if (i < 2) await vote(p, planId, ids[i]!);
    await sql()`update public.plan_members set state = 'out' where plan_id = ${planId} and user_id = ${c.userId}`;
    const reason = async (p: P) => (await p.client.call("getPlan", { params: { planId } })).plan.loop!.result!.reason;
    const line = (await reason(org))!;
    expect(line).toContain(`${org.name}'s pick, `);
    await block(m, org);
    expect(await reason(m)).toBe(quiet(line, org.name));
    expect(await reason(c)).toBe(line);
  });

  it("the name they had at the time is taken out too, after they changed it", async () => {
    const [org, co, m] = [await named("Amina"), await named("Baraka"), await named("Chebet")];
    const { planId, ids } = await loopPlanBy(org, [co, m]);
    await coOrganiser(planId, co);
    await pick(co, planId, ids[0]!);
    await sql()`update public.users set first_name = 'Renamed' where id = ${co.userId}`;
    await block(co, m);
    expect(await lines(m, planId)).toEqual(same("The organiser picked this."));
    expect(await lines(org, planId)).toEqual(same(`${co.name} picked this.`));
  });
});

describe("the number on a bill", () => {
  for (const when of ["before", "after"] as const) {
    bothWays(`a bill made ${when} the block: no number for the other, wherever the bill is given out`, async (doBlock) => {
      const [org, payer, m, c] = [await named("Amina"), await named("Baraka"), await named("Chebet"), await named("Dedan")];
      const plan = await planBy(org, [payer, m, c], "happened");
      const number = "+254700000002";
      const at = { params: { planId: plan.id } };
      if (when === "after") await doBlock(payer, m);
      const made = await payer.client.call("createSquareUp", { ...at, body: {
        split: { mode: "even", members: [payer.userId, m.userId, c.userId], totalCents: 300_000 }, payToNumber: number, shareNumber: true, venueName: "Made-up Grill" } });
      expect(made.squareUp!.payTo).toEqual({ kind: "mpesa", number });
      const read = async (p: P) => (await p.client.call("getSquareUp", at)).squareUp!;
      if (when === "before") {
        expect((await read(m)).payTo).toEqual({ kind: "mpesa", number });
        await doBlock(payer, m);
      }
      const theirs = await read(m);
      expect(theirs).toEqual({ ...(await read(c)), payTo: null }); // nothing else differs, so nothing says why
      expect(theirs.status).toBe("open");
      // They still owe, and can still say they paid: that answer has no number in it either.
      const said = await m.client.call("squareUpShare", { params: { planId: plan.id, userId: m.userId }, body: { action: "paid_cash" } });
      expect(said.squareUp!.payTo).toBeNull();
      expect(said.squareUp!.lines.find((l) => l.userId === m.userId)!.state).toBe("marked_paid");
      expect(JSON.stringify([theirs, said])).not.toContain(number);
      for (const p of [org, payer, c]) expect((await read(p)).payTo).toEqual({ kind: "mpesa", number });
    });
  }
});

bothWays("a member's own Crew link opens the Crew, whoever in it they share a block with", async (doBlock) => {
  const [owner, a, b, out] = [await named("Amina"), await named("Baraka"), await named("Chebet"), await named("Dedan")];
  for (const p of [a, b]) await p.client.call("follow", { params: { userId: owner.userId } });
  const { crew } = await owner.client.call("createCrew", { body: { name: "Friday", memberIds: [a.userId, b.userId] } });
  const { link } = await owner.client.call("makeCrewLink", { params: { crewId: crew.id } });
  const open = (p: P) => p.client.call("joinCrewByLink", { body: { linkCode: link!.code } });
  await doBlock(a, b);
  for (const p of [a, b, owner]) expect(await open(p)).toEqual({ crewId: crew.id, alreadyMember: true });
  // Also a member who blocked the owner: they stay in it.
  await block(a, owner);
  expect(await open(a)).toEqual({ crewId: crew.id, alreadyMember: true });
  // Somebody who is not in it is still kept out by a block.
  await doBlock(a, out);
  await expectApiError(open(out), 404);
});

/** The one who runs or helps run the plan is the co-organiser, so a block either way leaves both in it. */
describe("notices about one person's act, to a co-organiser or an organiser", () => {
  it("an option turned down: not to an organiser the person blocked", async () => {
    const [org, m, c] = [await named("Amina"), await named("Baraka"), await named("Chebet")];
    const { planId, ids } = await loopPlanBy(org, [m, c], { mode: "simple" }, 3);
    await block(m, org);
    const turnDown = (p: P, i: number) => p.client.call("rejectOption", { params: { planId, pitchId: ids[i]! } });
    await turnDown(m, 0);
    expect(await notices(org, "plan_option_turned_down")).toHaveLength(0);
    await turnDown(c, 1);
    expect(await notices(org, "plan_option_turned_down")).toHaveLength(1);
  });

  it("an option turned down: not to an organiser who shares a block made by them", async () => {
    // The organiser's own block takes the person out, so this is one the plan was handed over with.
    const [org, m] = [await named("Amina"), await named("Baraka")];
    const { planId, ids } = await loopPlanBy(org, [m], { mode: "simple" }, 3);
    await sql()`insert into public.blocks (blocker_id, blocked_id) values (${org.userId}, ${m.userId})`;
    await m.client.call("rejectOption", { params: { planId, pitchId: ids[0]! } });
    expect(await notices(org, "plan_option_turned_down")).toHaveLength(0);
  });

  bothWays("somebody can't make it: the offer to change the booking goes to the others only", async (doBlock) => {
    const [org, co, m, c] = [await named("Amina"), await named("Baraka"), await named("Chebet"), await named("Dedan")];
    const { planId, ids } = await loopPlanBy(org, [co, m, c]);
    await coOrganiser(planId, co);
    await pick(org, planId, ids[0]!);
    await sql()`insert into public.bookings (code, plan_id, place_id, attempt, route, state, confirmed_by, party_size, requested_slot)
                values (${testCode()}, ${planId}, ${places[0]!}, 1, 'whatsapp', 'confirmed', 'venue', 4, now() + interval '1 day')`;
    await sql()`update public.plans set status = 'booked' where id = ${planId}`;
    await doBlock(co, m);
    const no = (p: P) => p.client.call("setMyState", { params: { planId }, body: { state: "out" } });
    await no(m);
    expect([(await notices(org, "plan_resize_offer")).length, (await notices(co, "plan_resize_offer")).length]).toEqual([1, 0]);
    await no(c);
    expect([(await notices(org, "plan_resize_offer")).length, (await notices(co, "plan_resize_offer")).length]).toEqual([2, 1]);
  });

  for (const how of ["kept", "swapped"] as const) {
    bothWays(`"Ask for another place", ${how}: the answer does not cross, and the ask is closed`, async (doBlock) => {
      const [org, co, m, c] = [await named("Amina"), await named("Baraka"), await named("Chebet"), await named("Dedan")];
      const { planId, ids } = await loopPlanBy(org, [co, m, c]);
      await coOrganiser(planId, co);
      for (const p of [m, c]) await vote(p, planId, ids[1]!); // their pick didn't win, so they may ask
      await pick(org, planId, ids[0]!);
      const asks = [];
      for (const p of [m, c]) asks.push((await p.client.call("createRepickAsk", { params: { planId }, body: { reason: "too_far" } })).ask);
      await doBlock(co, m);
      if (how === "kept") await co.client.call("keepRepickAsk", { params: { planId, askId: asks[0]!.id } });
      else await co.client.call("updatePlan", { params: { planId }, body: { repick: { pitchId: ids[1]! } } });
      expect((await notices(m, "plan_repick_answer")).length).toBe(0);
      expect((await notices(c, "plan_repick_answer")).map((x) => x.payload.answer)).toEqual([how]);
      expect((await m.client.call("listRepickAsks", { params: { planId } })).asks.map((x) => x.status)).toEqual([how]);
    });
  }
});

bothWays("asked to leave a first plan: its organiser is not named to a person across a block", async (doBlock) => {
  const [org, maker, a, c] = [await named("Amina"), await named("Baraka"), await named("Chebet"), await named("Dedan")];
  const first = await planBy(org, [maker, a, c]);
  const { plan: second } = await maker.client.call("forkPlan", { params: { planId: first.id } });
  const asked = async (p: P) => (await p.client.call("joinPlan", { body: { linkCode: second.linkCode! } })).leaveFirstQuestion!;
  expect((await asked(a)).firstOrganiserFirstName).toBe(org.name);
  // The organiser's own block would take them out of the first plan; the row alone leaves them in it.
  await doBlock(org, a);
  if (!(await inPlan(first.id, a))) await sql()`insert into public.plan_members (plan_id, user_id, role, state) values (${first.id}, ${a.userId}, 'member', 'in')`;
  expect(await asked(a)).toMatchObject({ firstPlanId: first.id, firstOrganiserFirstName: null });
  expect((await asked(c)).firstOrganiserFirstName).toBe(org.name);
});
