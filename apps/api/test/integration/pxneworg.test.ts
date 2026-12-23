/**
 * pxneworg (DECISIONS #58): the organiser deletes their account. Asked for in the app and carried out by the
 * worker's own jobs, as in real life. The next organiser takes over at once and everyone is told, with no name
 * of the person who went. All people, places and numbers are made up.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { NEW_ORGANISER_LINE, ORGANISER_GONE_JOB } from "../../src/modules/plans/organiser-gone";
import { jobHandlers } from "../../src/worker/handlers";
import { Worker } from "../../src/worker/worker";
import { caller, type TestEnv } from "../helpers";
import { BAOBAB, KITO, person, places, planStatus, scenarioEnv, tableDay, told, type Who } from "../scenarios/driver";

let env: TestEnv;
beforeAll(async () => {
  env = await scenarioEnv();
});
afterAll(async () => env.close());

const sql = () => env.admin.sql;

/** Zawadi organises; the friends join by the link one after another, then a guest. */
async function table(friends = ["Brian", "Akinyi"]) {
  const ids = await places(env, [KITO, BAOBAB]);
  const org = await person(env, "Zawadi");
  const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", ...tableDay(), preset: "simple", options: ids } });
  const others: Who[] = [];
  for (const name of friends) {
    const m = await person(env, name);
    await m.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    others.push(m);
  }
  const link = { params: { linkCode: plan.linkCode! } };
  const j = await caller(env).client.call("joinGuestPlan", { ...link, body: { firstName: "Guest1" } });
  const guest = caller(env, { headers: { "x-guest-token": j.token } }).client;
  return { org, others, guest, planId: plan.id, link, options: ids };
}

const asks = async (p: Who) => expect((await p.raw("POST", "/me/account-deletion", { confirm: "DELETE", keepTakes: false })).status).toBe(202);
const keeps = async (p: Who) => expect((await p.raw("DELETE", "/me/account-deletion")).status).toBe(200);
const run = async (kind: string) => {
  const ran = await new Worker(env.deps, { [kind]: jobHandlers[kind]! }).tick();
  expect(ran.jobs.map((j) => j.kind)).toContain(kind);
};
const atOnce = () => run(ORGANISER_GONE_JOB);
async function nightly(...people: Who[]) {
  for (const p of people) await sql()`update public.users set deleted_at = now() - interval '1 minute' where id = ${p.userId}`;
  await sql()`update public.job_schedules set next_run_at = now() - interval '1 minute' where name = 'retention_sweep'`;
  await run("system.retention_sweep");
  for (const p of people) expect(await sql()`select 1 from public.users where id = ${p.userId}`).toHaveLength(0);
}
const runs = async (planId: string) => (await sql()<{ o: string | null }[]>`select organiser_id as o from public.plans where id = ${planId}`)[0]!.o;
const roles = async (planId: string) =>
  Object.fromEntries((await sql()<{ u: string; role: string }[]>`select user_id as u, role from public.plan_members where plan_id = ${planId}`).map((r) => [r.u, r.role]));
const chat = async (planId: string) =>
  (await sql()<{ body: string }[]>`select body from public.plan_messages where plan_id = ${planId} order by created_at`).map((m) => m.body);
/** Everything kept about the plan, as text. */
const kept = async (planId: string) => JSON.stringify(await sql()`
  select to_jsonb(p) as plan,
         (select jsonb_agg(to_jsonb(x)) from public.plan_members x where x.plan_id = p.id) as members,
         (select jsonb_agg(to_jsonb(x)) from public.plan_messages x where x.plan_id = p.id) as chat,
         (select jsonb_agg(to_jsonb(x)) from public.plan_changes x where x.plan_id = p.id) as changes,
         (select jsonb_agg(to_jsonb(x)) from public.plan_results x where x.plan_id = p.id) as results,
         (select jsonb_agg(to_jsonb(x)) from public.bookings x where x.plan_id = p.id) as bookings,
         (select jsonb_agg(to_jsonb(x)) from public.notifications x where x.payload ->> 'planId' = p.id::text) as notes
    from public.plans p where p.id = ${planId}`);

async function booking(planId: string, by: string, state: string, agent: boolean) {
  const [place] = await places(env, [agent ? { name: "Kito Grill (demo)" } : KITO]);
  if (agent) await sql()`insert into public.demo_venues (place_id, script, added_by) values (${place!}, 'confirms', 'script')`;
  const [b] = await sql()<{ id: string }[]>`
    insert into public.bookings (plan_id, place_id, requested_by, demo, attempt, route, state, requested_slot, party_size, table_name, code, confirmed_by, agent_memory)
    values (${planId}, ${place!}, ${by}, ${agent}, 1, 'whatsapp', ${state}, now() + interval '26 hours', 4, 'Zawadi',
            ${`TNL-${randomUUID().replace(/-/g, "").slice(0, 6).toUpperCase()}`}, ${state === "confirmed" ? "venue" : null},
            ${agent ? sql().json({ organiserId: by, state, details: { tableName: "Zawadi", notes: null } }) : null})
    returning id`;
  return b!.id;
}

describe("the organiser deletes their account", () => {
  it("the member who joined first takes over at once; members and the guest are told; no name or ID of the old one is left", async () => {
    const t = await table();
    const [brian, akinyi] = t.others as [Who, Who];
    expect((await t.guest.call("getGuestPlan", t.link)).organiser).toBe("Zawadi");

    await asks(t.org);
    // Before the job has run, a friend's or guest's screen has no name for them.
    expect((await t.guest.call("getGuestPlan", t.link)).organiser).toBeNull();
    await atOnce();

    expect(await runs(t.planId)).toBe(brian.userId);
    expect(await roles(t.planId)).toEqual({ [brian.userId]: "organiser", [akinyi.userId]: "member", [t.org.userId]: "member" });
    expect(await told(env, t.planId, "plan_new_organiser")).toEqual([brian.userId, akinyi.userId].sort());
    expect((await chat(t.planId)).filter((b) => b === NEW_ORGANISER_LINE)).toHaveLength(1);

    const seen = (await akinyi.client.call("getPlan", { params: { planId: t.planId } })).plan;
    expect(seen.members.find((m) => m.role === "organiser")).toMatchObject({ userId: brian.userId, firstName: "Brian" });
    expect((await brian.client.call("getPlan", { params: { planId: t.planId } })).plan.myRole).toBe("organiser");

    const card = await t.guest.call("getGuestPlan", t.link);
    expect(card).toMatchObject({ organiser: "Brian", newOrganiser: true });
    expect(JSON.stringify(card)).not.toContain("Zawadi");
    // Someone who opens the link now never knew the old one.
    const j = await caller(env).client.call("joinGuestPlan", { ...t.link, body: { firstName: "Guest2" } });
    expect((await caller(env, { headers: { "x-guest-token": j.token } }).client.call("getGuestPlan", t.link)).newOrganiser).toBeUndefined();

    await nightly(t.org);
    expect(await runs(t.planId)).toBe(brian.userId);
    expect(await told(env, t.planId, "plan_new_organiser")).toHaveLength(2); // told once
    const left = await kept(t.planId);
    expect(left).not.toContain("Zawadi");
    expect(left).not.toContain(t.org.userId);
  });

  it("the co-organiser comes first", async () => {
    const t = await table();
    await sql()`update public.plans set co_organiser_id = ${t.others[1]!.userId} where id = ${t.planId}`;
    await asks(t.org);
    await atOnce();
    expect(await runs(t.planId)).toBe(t.others[1]!.userId);
  });

  it("they change their mind: they keep their account and stay in the plan; the new organiser keeps it", async () => {
    const t = await table();
    await asks(t.org);
    await atOnce();
    await keeps(t.org);
    await nightly();
    expect(await runs(t.planId)).toBe(t.others[0]!.userId);
    expect((await roles(t.planId))[t.org.userId]).toBe("member");
  });

  it("they change their mind before the job runs: nothing changes", async () => {
    const t = await table();
    await asks(t.org);
    await keeps(t.org);
    await atOnce();
    expect(await runs(t.planId)).toBe(t.org.userId);
    expect(await told(env, t.planId, "plan_new_organiser")).toEqual([]);
  });

  it("nobody else may run it: it waits while they can come back, then is called off and the member hears", async () => {
    const t = await table(["Brian"]);
    const brian = t.others[0]!;
    await sql()`insert into public.blocks (blocker_id, blocked_id) values (${t.org.userId}, ${brian.userId})`;
    await asks(t.org);
    await atOnce();
    expect(await runs(t.planId)).toBe(t.org.userId);
    expect(await planStatus(env, t.planId)).not.toBe("cancelled");
    await nightly(t.org);
    expect(await planStatus(env, t.planId)).toBe("cancelled");
    expect(await told(env, t.planId, "plan_cancelled")).toEqual([brian.userId]);
  });

  it("two organisers in a row ask on one day: the third person runs it, and nobody who is going does", async () => {
    const t = await table();
    await asks(t.org);
    await asks(t.others[0]!);
    await atOnce();
    expect(await runs(t.planId)).toBe(t.others[1]!.userId);
    await nightly(t.org, t.others[0]!);
    expect(await runs(t.planId)).toBe(t.others[1]!.userId);
  });

  it("a plan whose organiser's account went without this gets one at the next nightly job", async () => {
    const t = await table();
    await sql()`select private.delete_account(${t.org.userId})`;
    expect(await runs(t.planId)).toBeNull();
    await nightly();
    expect(await runs(t.planId)).toBe(t.others[0]!.userId);
    expect((await t.guest.call("getGuestPlan", t.link)).organiser).toBe("Brian");
  });

  it("the table stays: an unsent booking is under the new name, a standing one is flagged, and the old name is nowhere", async () => {
    const t = await table();
    const brian = t.others[0]!;
    const own = await booking(t.planId, t.org.userId, "confirmed", false);
    const agent = await booking(t.planId, t.org.userId, "draft", true);
    const told1 = await booking(t.planId, t.org.userId, "confirmed", false);
    await asks(t.org);
    await atOnce();
    // The new organiser told this venue that the name has changed.
    await sql()`update public.booking_handoffs set name_change_due = false where booking_id = ${told1}`;
    await nightly(t.org);
    const rows = await sql()<{ id: string; tableName: string | null; memory: { details: { tableName: string } } | null }[]>`
      select id, table_name, agent_memory as memory from public.bookings where plan_id = ${t.planId}`;
    expect(rows.find((r) => r.id === agent)).toMatchObject({ tableName: "Brian", memory: { details: { tableName: "Brian" } } });
    expect(rows.find((r) => r.id === own)!.tableName).toBeNull();
    expect(rows.find((r) => r.id === told1)).toMatchObject({ tableName: "Brian", memory: null });
    // Whoever gets the message about the bookings does not get a second one.
    const both = [...(await told(env, t.planId, "plan_booking_handoff")), ...(await told(env, t.planId, "plan_new_organiser"))];
    expect(both.filter((u) => u === brian.userId)).toHaveLength(1);
    expect(await kept(t.planId)).not.toContain("Zawadi");
  });

  it("Plansy's own lines and what friends were sent lose the name; what a friend typed stays", async () => {
    const t = await table();
    const brian = t.others[0]!;
    await sql()`insert into public.plan_messages (plan_id, author_kind, kind, body) values (${t.planId}, 'system', 'locked', 'Zawadi picked Kito Grill.')`;
    await sql()`insert into public.plan_messages (plan_id, author_id, body) values (${t.planId}, ${brian.userId}, 'Zawadi picked well')`;
    await sql()`insert into public.notifications (user_id, type, payload, content)
      values (${brian.userId}, 'plan_invite', ${sql().json({ planId: t.planId })}, ${sql().json({ title: "Dinner", body: "Zawadi started a plan for dinner." })})`;
    await asks(t.org);
    await atOnce();
    await nightly(t.org);
    const lines = await chat(t.planId);
    expect(lines).toContain("A former member picked Kito Grill.");
    expect(lines).toContain("Zawadi picked well");
    const [n] = await sql()<{ body: string }[]>`select content ->> 'body' as body from public.notifications
      where user_id = ${brian.userId} and type = 'plan_invite' and payload ->> 'planId' = ${t.planId} and content is not null`;
    expect(n!.body).toBe("A friend started a plan for dinner.");
  });

  it("an I decide plan: the new organiser never agreed to their name on the link, so it is not shown", async () => {
    const t = await table();
    await sql()`update public.plans set settings = settings || '{"i_decide": {"show_name": true, "suggestions": []}}' where id = ${t.planId}`;
    await asks(t.org);
    await atOnce();
    const [p] = await sql()<{ shown: string }[]>`select settings #>> '{i_decide,show_name}' as shown from public.plans where id = ${t.planId}`;
    expect(p!.shown).toBe("false");
  });

  it("a plan that has happened is left alone", async () => {
    const t = await table();
    await sql()`update public.plans set status = 'happened' where id = ${t.planId}`;
    await asks(t.org);
    await atOnce();
    expect(await runs(t.planId)).toBe(t.org.userId);
    expect(await told(env, t.planId, "plan_new_organiser")).toEqual([]);
  });
});
