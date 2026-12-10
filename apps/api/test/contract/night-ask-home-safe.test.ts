/**
 * "Home safe?" to the crew (T42): a member who is in asks once the decided Plan has started. One
 * notification to each other member still in who hasn't said they're home; never the asker, never
 * someone who left. One ask per Plan per HOME_SAFE_ASK_EVERY_MIN minutes, kept by the server, also for
 * two taps at once. Words and times only. Made-up people only, on the test database (server gate).
 */
import { HOME_SAFE_ASK_EVERY_MIN } from "@tonightly/contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { expectApiError, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";

let env: TestEnv;
type Signed = Awaited<ReturnType<typeof signIn>>;

beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

async function named(first: string): Promise<Signed> {
  const p = await signIn(env);
  await env.admin.sql`update public.users set first_name = ${first} where id = ${p.userId}`;
  return p;
}

/** A booked Plan by `owner` that `others` joined by its link, and (unless `started: false`) under way now. */
async function nightPlan(owner: Signed, others: Signed[], o: { started?: boolean; status?: string } = {}): Promise<string> {
  const { plan } = await owner.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
  for (const x of others) await x.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
  await env.admin.sql`update public.plans set status = ${o.status ?? "booked"} where id = ${plan.id}`;
  if (o.started !== false) {
    await env.admin.sql`update public.plans set agreed_window = tstzrange(now() - interval '2 hours', now() + interval '1 hour'),
                                               proposed_window = tstzrange(now() - interval '2 hours', now() + interval '1 hour')
                         where id = ${plan.id}`;
  }
  return plan.id;
}

const asks = (planId: string) => env.admin.sql<{ userId: string; payload: Record<string, unknown> }[]>`
  select user_id, payload from public.notifications where type = 'night_home_safe_ask' and payload->>'planId' = ${planId} order by user_id`;
const ago = (planId: string, min: number) =>
  env.admin.sql`update public.plan_night_asks set asked_at = now() - make_interval(mins => ${min}) where plan_id = ${planId}`;

describe("Home safe? asks the crew", () => {
  it("notifies only members still in who haven't said they're home: never the asker, someone who left, or a maybe", async () => {
    const amina = await named("Amina");
    const baraka = await named("Baraka");
    const chebet = await named("Chebet");
    const dedan = await named("Dedan");
    const esther = await named("Esther");
    const planId = await nightPlan(amina, [baraka, chebet, dedan, esther]);
    await dedan.client.call("setMyState", { params: { planId }, body: { state: "out" } }); // left
    await esther.client.call("setMyState", { params: { planId }, body: { state: "maybe" } });
    await chebet.client.call("nightHomeSafe", { params: { planId } }); // already home

    const r = await amina.client.call("nightAskHomeSafe", { params: { planId } });
    expect(r.outcome).toBe("sent");
    expect(r.asked).toBe(1);
    const got = await asks(planId);
    expect(got.map((n) => n.userId)).toEqual([baraka.userId]);
    expect(got[0]!.payload).toEqual({ planId, askerId: amina.userId, firstName: "Amina" });
    expect(r.night.ask?.lastAt).toBeTruthy();
    expect(Date.parse(r.night.ask!.nextAt) - Date.parse(r.night.ask!.lastAt)).toBe(HOME_SAFE_ASK_EVERY_MIN * 60_000);
    // Everyone in the Plan sees the ask on the night view.
    expect((await baraka.client.call("getNight", { params: { planId } })).ask?.lastAt).toBe(r.night.ask!.lastAt);
    // It is "to me" only for the person it went to: not the asker, not someone it skipped.
    expect((await baraka.client.call("getNight", { params: { planId } })).ask?.toMe).toBe(true);
    expect(r.night.ask?.toMe).toBe(false);
    expect((await esther.client.call("getNight", { params: { planId } })).ask?.toMe).toBe(false);
  });

  it("a guest who is in is not counted and gets nothing; with only guests left, nobody is asked", async () => {
    const amina = await named("Amina");
    const baraka = await named("Baraka");
    const guest = await named("Gita");
    const planId = await nightPlan(amina, [baraka, guest]);
    const alone = await nightPlan(amina, [guest]);
    await env.admin.sql`update public.users set kind = 'guest' where id = ${guest.userId}`;
    const r = await amina.client.call("nightAskHomeSafe", { params: { planId } });
    expect(r).toMatchObject({ outcome: "sent", asked: 1 });
    expect((await asks(planId)).map((n) => n.userId)).toEqual([baraka.userId]);
    expect(await amina.client.call("nightAskHomeSafe", { params: { planId: alone } })).toMatchObject({ outcome: "nobody_to_ask", asked: 0 });
    expect(await asks(alone)).toEqual([]);
  });

  it("a web guest who is in cannot send the ask", async () => {
    const amina = await named("Amina");
    const gita = await signIn(env, { guest: "Gita" });
    const planId = await nightPlan(amina, [gita]);
    const [m] = await env.admin.sql<{ state: string }[]>`select state from public.plan_members where plan_id = ${planId} and user_id = ${gita.userId}`;
    expect(m?.state).toBe("in");
    await expectApiError(gita.client.call("nightAskHomeSafe", { params: { planId } }), 403);
    expect(await asks(planId)).toEqual([]);
    const rows = await env.admin.sql`select 1 from public.plan_night_asks where plan_id = ${planId}`;
    expect(rows).toHaveLength(0);
  });

  it("never reaches someone removed from the Plan, who can no longer ask or look either", async () => {
    const amina = await named("Amina");
    const baraka = await named("Baraka");
    const chebet = await named("Chebet");
    const planId = await nightPlan(amina, [baraka, chebet]);
    await amina.client.call("removeMember", { params: { planId, userId: chebet.userId } });
    await expectApiError(chebet.client.call("nightAskHomeSafe", { params: { planId } }), 404);
    await expectApiError(chebet.client.call("getNight", { params: { planId } }), 404);
    expect(await amina.client.call("nightAskHomeSafe", { params: { planId } })).toMatchObject({ outcome: "sent", asked: 1 });
    expect((await asks(planId)).map((n) => n.userId)).toEqual([baraka.userId]);
  });

  it("a block either way: neither the ask nor 'I'm home safe' reaches the other person", async () => {
    const amina = await named("Amina");
    const baraka = await named("Baraka");
    const chebet = await named("Chebet");
    const dedan = await named("Dedan");
    const planId = await nightPlan(amina, [baraka, chebet, dedan]);
    await env.admin.sql`insert into public.blocks (blocker_id, blocked_id) values (${amina.userId}, ${chebet.userId}), (${dedan.userId}, ${amina.userId})`;
    const r = await amina.client.call("nightAskHomeSafe", { params: { planId } });
    expect(r).toMatchObject({ outcome: "sent", asked: 1 });
    expect((await asks(planId)).map((n) => n.userId)).toEqual([baraka.userId]);
    for (const blocked of [chebet, dedan]) {
      expect((await blocked.client.call("getNight", { params: { planId } })).ask ?? null).toBeNull();
    }
    // The limit is the Plan's: someone who cannot see the ask still cannot send another inside it.
    expect(await chebet.client.call("nightAskHomeSafe", { params: { planId } })).toMatchObject({ outcome: "too_soon", asked: 0 });
    await amina.client.call("nightHomeSafe", { params: { planId } });
    const told = await env.admin.sql<{ userId: string }[]>`
      select user_id from public.notifications where type = 'night_home_safe' and payload->>'planId' = ${planId}`;
    expect(told.map((n) => n.userId)).toEqual([baraka.userId]);
  });

  it("a second ask inside the limit, by anyone in the Plan, sends nothing and says so", async () => {
    const amina = await named("Amina");
    const baraka = await named("Baraka");
    const chebet = await named("Chebet");
    const planId = await nightPlan(amina, [baraka, chebet]);
    expect((await amina.client.call("nightAskHomeSafe", { params: { planId } })).outcome).toBe("sent");
    const again = await amina.client.call("nightAskHomeSafe", { params: { planId } });
    const other = await baraka.client.call("nightAskHomeSafe", { params: { planId } });
    expect(again).toMatchObject({ outcome: "too_soon", asked: 0 });
    expect(other).toMatchObject({ outcome: "too_soon", asked: 0 });
    expect(other.night.ask?.nextAt).toBe(again.night.ask?.nextAt);
    expect(await asks(planId)).toHaveLength(2); // Baraka and Chebet, once each
  });

  it("two asks at the same moment send one set of notifications", async () => {
    const amina = await named("Amina");
    const baraka = await named("Baraka");
    const chebet = await named("Chebet");
    const planId = await nightPlan(amina, [baraka, chebet]);
    const all = await Promise.all([
      amina.client.call("nightAskHomeSafe", { params: { planId } }),
      amina.client.call("nightAskHomeSafe", { params: { planId } }),
      baraka.client.call("nightAskHomeSafe", { params: { planId } }),
    ]);
    expect(all.filter((r) => r.outcome === "sent")).toHaveLength(1);
    expect(all.filter((r) => r.outcome === "too_soon")).toHaveLength(2);
    const sender = all.find((r) => r.outcome === "sent")!;
    expect(await asks(planId)).toHaveLength(sender.asked);
  });

  it("once the limit has passed, the crew can be asked again, and only those still not home", async () => {
    const amina = await named("Amina");
    const baraka = await named("Baraka");
    const chebet = await named("Chebet");
    const planId = await nightPlan(amina, [baraka, chebet]);
    await amina.client.call("nightAskHomeSafe", { params: { planId } });
    await baraka.client.call("nightHomeSafe", { params: { planId } });
    await ago(planId, HOME_SAFE_ASK_EVERY_MIN - 1);
    expect((await amina.client.call("nightAskHomeSafe", { params: { planId } })).outcome).toBe("too_soon");
    await ago(planId, HOME_SAFE_ASK_EVERY_MIN + 1);
    const r = await amina.client.call("nightAskHomeSafe", { params: { planId } });
    expect(r).toMatchObject({ outcome: "sent", asked: 1 });
    expect((await asks(planId)).filter((n) => n.userId === chebet.userId)).toHaveLength(2);
    expect((await asks(planId)).filter((n) => n.userId === baraka.userId)).toHaveLength(1);
  });

  it("when everyone else is home it sends nothing, says so, and does not use up the limit", async () => {
    const amina = await named("Amina");
    const baraka = await named("Baraka");
    const planId = await nightPlan(amina, [baraka]);
    await baraka.client.call("nightHomeSafe", { params: { planId } });
    const r = await amina.client.call("nightAskHomeSafe", { params: { planId } });
    expect(r).toMatchObject({ outcome: "nobody_to_ask", asked: 0 });
    expect(r.night.ask ?? null).toBeNull();
    expect(await asks(planId)).toHaveLength(0);
  });

  it("refuses a non-member, an undecided or called-off plan, one not yet started, and someone not in", async () => {
    const amina = await named("Amina");
    const baraka = await named("Baraka");
    const stranger = await named("Stranger");

    const notStarted = await nightPlan(amina, [baraka], { started: false });
    await expectApiError(amina.client.call("nightAskHomeSafe", { params: { planId: notStarted } }), 409);

    const undecided = await nightPlan(amina, [baraka], { status: "voting" });
    await expectApiError(amina.client.call("nightAskHomeSafe", { params: { planId: undecided } }), 409);

    const calledOff = await nightPlan(amina, [baraka], { status: "cancelled" });
    await expectApiError(amina.client.call("nightAskHomeSafe", { params: { planId: calledOff } }), 409);

    const on = await nightPlan(amina, [baraka]);
    await expectApiError(stranger.client.call("nightAskHomeSafe", { params: { planId: on } }), 404);
    await baraka.client.call("setMyState", { params: { planId: on }, body: { state: "maybe" } });
    await expectApiError(baraka.client.call("nightAskHomeSafe", { params: { planId: on } }), 409);

    for (const id of [notStarted, undecided, calledOff, on]) expect(await asks(id)).toHaveLength(0);
    const rows = await env.admin.sql<{ n: number }[]>`
      select count(*)::int as n from public.plan_night_asks where plan_id = any(${[notStarted, undecided, calledOff, on]}::uuid[])`;
    expect(rows[0]!.n).toBe(0);
  });

  it("stores no place: the ask row is the Plan, who asked and when, and the payload is words only", async () => {
    const cols = await env.admin.sql<{ columnName: string }[]>`
      select column_name from information_schema.columns where table_schema = 'public' and table_name = 'plan_night_asks' order by column_name`;
    expect(cols.map((c) => c.columnName)).toEqual(["asked_at", "asked_by", "plan_id"]);
    const amina = await named("Amina");
    const baraka = await named("Baraka");
    const planId = await nightPlan(amina, [baraka]);
    await amina.client.call("nightAskHomeSafe", { params: { planId } });
    for (const n of await asks(planId)) expect(Object.keys(n.payload).sort()).toEqual(["askerId", "firstName", "planId"]);
  });

  it("leaves 'I'm home safe' as it was: one line and one notice per person, and an ask adds no chat line", async () => {
    const amina = await named("Amina");
    const baraka = await named("Baraka");
    const planId = await nightPlan(amina, [baraka]);
    await amina.client.call("nightAskHomeSafe", { params: { planId } });
    const lines = await env.admin.sql`select 1 from public.plan_messages where plan_id = ${planId} and kind = 'home_safe'`;
    expect(lines).toHaveLength(0);
    await baraka.client.call("nightHomeSafe", { params: { planId } });
    const after = await env.admin.sql`select 1 from public.plan_messages where plan_id = ${planId} and kind = 'home_safe'`;
    expect(after).toHaveLength(1);
  });
});
