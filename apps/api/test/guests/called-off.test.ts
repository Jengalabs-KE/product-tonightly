/**
 * A called-off plan says so to whoever opens its link or uses its code: a guest who joined, a visitor,
 * and a friend with an account. It says who called it off only where the link already named them.
 * Every name, phone number and place here is made up.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { caller, expectApiError, seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => { env = await testEnv(); });
afterAll(async () => env.close());

const sql = () => env.admin.sql;

const named = async (firstName: string) => {
  const u = await signIn(env);
  await sql()`update public.users set first_name = ${firstName} where id = ${u.userId}`;
  return u;
};

/** An open plan by "Kipenzi" with a friend on it and a guest who said in and voted. */
async function plan() {
  const org = await named("Kipenzi");
  const { plan: p } = await org.client.call("createPlan", {
    body: { occasion: "dinner", ...tomorrowEvening(), preset: "simple", mode: "open", options: await seedPlaces(env, 2) },
  });
  const friend = await named("Barasa");
  await friend.client.call("joinPlan", { body: { linkCode: p.linkCode! } });
  const link = { linkCode: p.linkCode! };
  const { token } = await caller(env).client.call("joinGuestPlan", { params: link, body: { firstName: "Zuri" } });
  const guest = caller(env, { headers: { "x-guest-token": token } }).client;
  const { pitches } = await org.client.call("listPitches", { params: { planId: p.id } });
  await guest.call("voteGuestPlan", { params: link, body: { pitchId: pitches[0]!.id, value: "in" } });
  const read = () => caller(env).client.call("getGuestPlan", { params: link });
  const callOff = () => org.client.call("cancelPlan", { params: { planId: p.id } });
  return { id: p.id, link, keycode: p.keycode!, org, friend, guest, pitchId: pitches[0]!.id, read, callOff };
}
type P = Awaited<ReturnType<typeof plan>>;
const settings = (p: P, s: Record<string, boolean>) => sql()`update public.plans set settings = settings || ${sql().json(s)}::jsonb where id = ${p.id}`;
const refusal = async (work: Promise<unknown>) => {
  const e = await work.then(() => null, (x: unknown) => x as { status: number; code: string; message: string });
  return e && { status: e.status, code: e.code, message: e.message };
};
const SAID = { status: 409, code: "plan_closed", message: "Kipenzi called this plan off." };

describe("the link of a called-off plan", () => {
  it("says who called it off to a visitor and a guest, with nothing the link did not show before", async () => {
    const p = await plan();
    const before = await p.read();
    await p.callOff();
    const after = await p.read();
    expect(after).toMatchObject({ status: "cancelled", organiser: "Kipenzi", names: null, you: null, plusGuests: 0 });
    // A called-off vote is an emptier card: apart from who called it off, nothing of the open plan's is on it.
    expect(after).toMatchObject({ options: [], winner: null, cutoff: null, inCount: 0 });
    expect(after.title).toBe(before.title);
    const own = await p.guest.call("getGuestPlan", { params: p.link });
    expect(own).toMatchObject({ status: "cancelled", organiser: "Kipenzi", names: null, you: { firstName: "Zuri" } });
    expect(JSON.stringify([after, own])).not.toContain("Barasa");
  });

  it("takes no change: 409 with the same words, not an expired link", async () => {
    const p = await plan();
    await p.callOff();
    // Each starts only when it is waited for: started together, an early refusal goes unhandled.
    for (const work of [
      () => caller(env).client.call("joinGuestPlan", { params: p.link, body: {} }),
      () => p.guest.call("answerGuestPlan", { params: p.link, body: { state: "out" } }),
      () => p.guest.call("voteGuestPlan", { params: p.link, body: { pitchId: p.pitchId, value: "pass" } }),
    ]) expect(await refusal(work())).toEqual(SAID);
  });

  it("votes the organiser hid stay hidden: no places or counts are on it", async () => {
    const p = await plan();
    await settings(p, { hide_votes: true });
    await p.callOff();
    const own = await p.guest.call("getGuestPlan", { params: p.link });
    expect(own.options).toEqual([]);
  });

  it("is still gone when switched off, and two days after the plan's end", async () => {
    const off = await plan();
    await off.callOff();
    await settings(off, { anyone_with_link: false });
    await expectApiError(off.read(), 404, "link_gone");
    const old = await plan();
    await old.callOff();
    const ended = (hours: number) => sql()`update public.plans set agreed_window = null, plan_date = (now() - interval '4 days')::date,
      proposed_window = tstzrange(now() - make_interval(hours => ${hours + 2}), now() - make_interval(hours => ${hours})) where id = ${old.id}`;
    await ended(47);
    expect((await old.read()).status).toBe("cancelled");
    await ended(49);
    await expectApiError(old.read(), 404, "link_gone");
    const late = await signIn(env);
    await expectApiError(late.client.call("joinPlan", { body: old.link }), 404, "not_found");
    await expectApiError(late.client.call("joinPlan", { body: { keycode: old.keycode } }), 404, "not_found");
  });

  it("names nobody once the organiser has left, not even the member the role passed to", async () => {
    const p = await plan();
    await p.callOff();
    await p.org.client.call("removeMember", { params: { planId: p.id, userId: p.org.userId } });
    expect((await p.read()).organiser).toBeNull();
    expect((await refusal(caller(env).client.call("joinGuestPlan", { params: p.link, body: {} })))!.message).toBe("This plan was called off.");
  });

  it("names nobody once the organiser has asked to delete their account", async () => {
    const p = await plan();
    await p.callOff();
    await sql()`update public.users set deleted_at = now() + interval '7 days' where id = ${p.org.userId}`;
    expect((await p.read()).organiser).toBeNull();
    expect((await refusal(caller(env).client.call("joinGuestPlan", { params: p.link, body: {} })))!.message).toBe("This plan was called off.");
    expect((await refusal((await signIn(env)).client.call("joinPlan", { body: p.link })))!.message).toBe("This plan was called off.");
  });

  it("works again when the plan is brought back", async () => {
    const p = await plan();
    await p.callOff();
    await p.org.client.call("restorePlan", { params: { planId: p.id } });
    expect(await p.read()).toMatchObject({ status: "voting", organiser: "Kipenzi" });
  });
});

describe("a friend with an account", () => {
  it("not on the plan: the link and the code both say who called it off, and add nobody", async () => {
    const p = await plan();
    await p.callOff();
    const f = await signIn(env);
    expect(await refusal(f.client.call("joinPlan", { body: p.link }))).toEqual(SAID);
    expect(await refusal(f.client.call("joinPlan", { body: { keycode: p.keycode } }))).toEqual(SAID);
    expect(await sql()`select 1 from public.plan_members where plan_id = ${p.id} and user_id = ${f.userId}`).toHaveLength(0);
  });

  it("on the plan: the link and the code open it, and it says it is off", async () => {
    const p = await plan();
    await p.callOff();
    for (const body of [p.link, { keycode: p.keycode }])
      expect(await p.friend.client.call("joinPlan", { body })).toMatchObject({ planId: p.id, joinApproved: true });
    expect((await p.friend.client.call("getPlan", { params: { planId: p.id } })).plan.status).toBe("cancelled");
  });

  it("still waiting to be let in: told it is off, not that they are waiting; they can still withdraw", async () => {
    const p = await plan();
    await settings(p, { approval_needed: true });
    const f = await signIn(env);
    expect(await f.client.call("joinPlan", { body: p.link })).toMatchObject({ joinApproved: false });
    await p.callOff();
    expect(await refusal(f.client.call("joinPlan", { body: p.link }))).toEqual(SAID);
    expect(await refusal(f.client.call("joinPlan", { body: { keycode: p.keycode } }))).toEqual(SAID);
    expect(await f.client.call("joinPlan", { body: { ...p.link, answer: "out" } })).toMatchObject({ notOnPlan: "request_withdrawn" });
  });

  it("an \"I decide\" plan whose time has passed is told it was called off, not that it is over", async () => {
    const p = await plan();
    await sql()`update public.plans set settings = settings || ${sql().json({ i_decide: { show_name: true, suggestions: [] } })}::jsonb where id = ${p.id}`;
    await p.callOff();
    await sql()`update public.plans set agreed_window = null, plan_date = (now() - interval '1 day')::date,
      proposed_window = tstzrange(now() - interval '3 hours', now() - interval '1 hour') where id = ${p.id}`;
    expect(await refusal((await signIn(env)).client.call("joinPlan", { body: p.link }))).toEqual(SAID);
  });

  it("removed, blocked, or the link switched off: told what they were told before, not who", async () => {
    const p = await plan();
    await p.org.client.call("removeMember", { params: { planId: p.id, userId: p.friend.userId } });
    const blocked = await signIn(env);
    await sql()`insert into public.blocks (blocker_id, blocked_id) values (${p.org.userId}, ${blocked.userId})`;
    await p.callOff();
    await expectApiError(p.friend.client.call("joinPlan", { body: p.link }), 403, "forbidden");
    await expectApiError(blocked.client.call("joinPlan", { body: p.link }), 404, "not_found");
    await settings(p, { anyone_with_link: false });
    await expectApiError((await signIn(env)).client.call("joinPlan", { body: p.link }), 403, "forbidden");
  });

  it("a code an open plan also has opens the open plan", async () => {
    const off = await plan();
    await off.callOff();
    const open = await plan();
    await sql()`update public.plans set keycode = null where id = ${off.id}`;
    await sql()`update public.plans set keycode = ${open.keycode}, created_at = now() + interval '1 minute' where id = ${off.id}`;
    const f = await signIn(env);
    expect((await f.client.call("joinPlan", { body: { keycode: open.keycode } })).planId).toBe(open.id);
  });
});
