/**
 * Testers' data stays apart from demo data (pt3): the lasting tester and demo marks, the "(demo)" label
 * on every demo person's name, and the demo reset (apps/api/scripts/demo-reset.mjs), which must leave
 * every row of a tester exactly as it was. Made-up people and places only.
 */
import { readFile } from "node:fs/promises";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTesterCode } from "../src/modules/auth/testers";
import { jobHandlers as jobs } from "../src/worker/handlers";
import { caller, expectApiError, fakeIp, fakePhone, seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "./helpers";

type Sql = (text: string) => Promise<string>;
interface Row { stage: string; planId?: string; linkCode?: string; reused?: boolean; skipped?: string }
interface PlansModule {
  DEMO_PEOPLE: { phone: string; firstName: string }[];
  httpApi(base: string, f: typeof fetch, headers?: Record<string, string>): unknown;
  makeDemoPlans(a: { api: unknown; sql: Sql; db: string }): Promise<Row[]>;
}
interface ResetModule {
  parseArgs(argv: string[]): { db: string; apply: boolean; container: string };
  demoReset(a: { sql: Sql; db: string; apply?: boolean }): Promise<{ what: string; name: string; outcome: string }[]>;
}
const DB = "tonightly_pt3_test";
let plansScript: PlansModule;
let resetScript: ResetModule;
let open: TestEnv; // the open test sign-in, which the demo plans script needs
let env: TestEnv; // tester codes on, as during the test

beforeAll(async () => {
  plansScript = (await import(new URL("../scripts/demo-plans.mjs", import.meta.url).href)) as PlansModule;
  resetScript = (await import(new URL("../scripts/demo-reset.mjs", import.meta.url).href)) as ResetModule;
  open = await testEnv({ env: "staging", stagingSeedSignIn: true });
  env = await testEnv({ env: "staging", testerCodes: true });
  await seedPlaces(open, 3);
});
afterAll(async () => {
  await reset(true);
  await open.close();
  await env.close();
});
beforeEach(() => env.admin.sql`delete from public.rate_limits`.then(() => undefined));

/** Runs the statements on one connection and prints the first value, as `psql -tA` would. */
const sql: Sql = async (text) => {
  const c = await env.admin.sql.reserve();
  try {
    const got = (await c.unsafe(text)) as unknown as unknown[];
    const sets = (Array.isArray(got[0]) ? got : [got]) as Record<string, unknown>[][];
    const v = sets.flatMap((s) => [...s]).map((r) => Object.values(r)[0])[0];
    return v === undefined || v === null ? "" : typeof v === "string" ? v : JSON.stringify(v);
  } catch (e) {
    await c.unsafe("rollback");
    throw e;
  } finally {
    c.release();
  }
};
const reset = (apply: boolean) => resetScript.demoReset({ sql, db: DB, apply });
const makePlans = () =>
  plansScript.makeDemoPlans({
    api: plansScript.httpApi("http://api.test", ((u: string, i?: RequestInit) => open.app.request(u, i)) as typeof fetch, { "x-forwarded-for": fakeIp() }),
    sql,
    db: DB,
  });
const demoIds = async () => (await env.admin.sql<{ userId: string }[]>`select user_id from public.account_marks where mark = 'demo'`).map((r) => r.userId);

async function tester(firstName: string) {
  const phone = fakePhone();
  const { code } = await createTesterCode(env.deps, { label: "Group T, 1", phone, endsOn: new Date(Date.now() + 20 * 86_400_000).toISOString().slice(0, 10), actor: null });
  const c = caller(env);
  const s = await c.client.call("otpVerify", { body: { phone, code } });
  c.token = s.accessToken;
  await c.client.call("updateMe", { body: { firstName } });
  return Object.assign(c, { userId: s.user.id, phone });
}

/** Every row, in every table, that holds the tester's ID anywhere, and every row on the given plans. Not the reset's own check. */
async function rowsOf(userId: string, planIds: string[]): Promise<Record<string, string[]>> {
  const tables = await env.admin.sql<{ t: string }[]>`
    select c.oid::regclass::text as t from pg_class c where c.relkind in ('r', 'p') and not c.relispartition
       and c.relnamespace::regnamespace::text in ('public', 'auth', 'pseudo') order by 1`;
  const out: Record<string, string[]> = {};
  for (const { t } of tables) {
    const rows = await env.admin.sql.unsafe<{ x: string }[]>(
      `select x::text as x from ${t} x where ${[userId, ...planIds].map((id) => `x::text like '%${id}%'`).join(" or ")} order by 1`);
    if (rows.length) out[t] = rows.map((r) => r.x);
  }
  return out;
}

describe("the marks", () => {
  it("signing in with an invite code marks a tester, and the mark outlives the code", async () => {
    const t = await tester("Tamu");
    const mark = () => env.admin.sql<{ mark: string }[]>`select mark from public.account_marks where user_id = ${t.userId}`;
    expect(await mark()).toEqual([{ mark: "tester" }]);
    await env.admin.sql`update public.tester_codes set cancelled_at = now() - interval '31 days' where user_id = ${t.userId}`;
    await jobs["system.auth_cleanup"]!(env.deps, {} as never);
    expect(await env.admin.sql`select 1 from public.tester_codes where user_id = ${t.userId}`).toHaveLength(0);
    expect(await mark()).toEqual([{ mark: "tester" }]);
  });

  it("a tester can't be marked demo, and a mark never changes", async () => {
    const t = await tester("Tamu");
    await expect(env.admin.sql`update public.account_marks set mark = 'demo' where user_id = ${t.userId}`).rejects.toThrow(/never changes/);
    await expect(env.admin.sql`insert into public.account_marks (user_id, mark) values (${t.userId}, 'demo')`).rejects.toThrow(/tester/);
  });

  it("a demo person can't get an invite code, or use one made earlier", async () => {
    const phone = fakePhone();
    const endsOn = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
    const { code } = await createTesterCode(env.deps, { label: "Group T, 2", phone, endsOn, actor: null });
    const sms = await testEnv();
    const d = await signIn(sms, { phone });
    await sms.close();
    await env.admin.sql`insert into public.account_marks (user_id, mark) values (${d.userId}, 'demo')`;
    await expectApiError(caller(env).client.call("otpVerify", { body: { phone, code } }), 400, "code_wrong");
    await env.admin.sql`delete from public.tester_codes where label = 'Group T, 2'`;
    await expect(createTesterCode(env.deps, { label: "Group T, 3", phone, endsOn, actor: null })).rejects.toThrow(/demo person/);
  });

  it("the label stays on a demo person's name, and comes off anyone else's", async () => {
    const t = await tester("Tamu (demo)");
    expect((await t.client.call("getMe")).firstName).toBe("Tamu");
    await makePlans();
    const [id] = await demoIds();
    await env.admin.sql`update public.users set first_name = 'Realname' where id = ${id!}`;
    const seen = await t.client.call("getUser", { params: { userId: id! } }).catch(() => null);
    const [row] = await env.admin.sql<{ firstName: string }[]>`select first_name from public.public_profiles where id = ${id!}`;
    expect(row!.firstName).toBe("Realname (demo)");
    if (seen) expect(JSON.stringify(seen)).toContain("Realname (demo)");
    await env.admin.sql`update public.users set first_name = null where id = ${id!}`;
    expect((await env.admin.sql<{ firstName: string }[]>`select first_name from public.users where id = ${id!}`)[0]!.firstName).toBe("(demo)");
  });
});

describe("the database step", () => {
  it("can run again: it stops at nothing, and no mark, name or trigger changes", async () => {
    const step = await readFile(new URL("../../../supabase/migrations/20261224070000_pt3_01_account_marks.sql", import.meta.url), "utf8");
    const t = await tester("Tamu");
    await makePlans();
    const state = async () => ({
      marks: await env.admin.sql`select m.*, u.first_name from public.account_marks m join public.users u on u.id = m.user_id order by m.user_id`,
      triggers: await env.admin.sql`select tgrelid::regclass::text as on_table, tgname, tgenabled, pg_get_triggerdef(oid) as def from pg_trigger
        where tgname in ('account_marks_guard', 'users_demo_label', 'account_marks_label') order by tgname`,
      rights: await env.admin.sql`select relacl::text as acl, relrowsecurity from pg_class where oid = 'public.account_marks'::regclass`,
    });
    const before = await state();
    expect(before.triggers).toHaveLength(3);
    expect(before.marks.length).toBeGreaterThan(3);
    // One transaction, as infra/staging/deploy.sh runs a step.
    for (let run = 2; run <= 3; run++) await sql(`begin;\n${step}\ncommit;`);
    expect(await state()).toEqual(before);
    await env.admin.sql`select private.delete_account(${t.userId}, false)`;
  });
});

describe("the demo reset", () => {
  it("refuses other databases, and a transaction that others could blur", async () => {
    expect(() => resetScript.parseArgs(["--db", "postgres"])).toThrow(/--db/);
    expect(() => resetScript.parseArgs([])).toThrow(/--db/);
    expect(resetScript.parseArgs(["--db", "tonightly_staging"])).toMatchObject({ apply: false });
    await expect(sql("select * from private.demo_reset()")).rejects.toThrow(/repeatable read/);
  });

  it("removes every demo plan and person when nobody else is involved; a dry run removes nothing", async () => {
    await makePlans();
    const count = async () => (await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.plans where title like 'Demo: %'`)[0]!.n;
    const before = await count();
    expect(before).toBeGreaterThan(6);
    const dry = await reset(false);
    expect(dry.every((r) => r.outcome === "removed"), JSON.stringify(dry)).toBe(true);
    expect(await count()).toBe(before);
    const done = await reset(true);
    expect(done.every((r) => r.outcome === "removed"), JSON.stringify(done)).toBe(true);
    expect(await count()).toBe(0);
    expect(await demoIds()).toEqual([]);
  });

  it("leaves every row of a tester unchanged, and keeps what they are tied to", async () => {
    const made = await makePlans();
    const t = await tester("Tamu");
    const [place] = await seedPlaces(env, 1);
    const { plan: own } = await t.client.call("createPlan", { body: { title: "Demo: voting", occasion: "dinner", ...tomorrowEvening(), mode: "simple", options: await seedPlaces(env, 3) } });
    await env.admin.sql`insert into public.takes (place_id, author_id, overall, body) values (${place!}, ${t.userId}, 4, 'Good soup.')`;
    // In a demo plan by its link, with a vote; and a demo person in the tester's own plan.
    const voting = made.find((r) => r.stage === "voting")!;
    await t.client.call("joinPlan", { body: { linkCode: voting.linkCode! } });
    const { pitches } = await t.client.call("listPitches", { params: { planId: voting.planId! } });
    await t.client.call("castVote", { params: { planId: voting.planId!, pitchId: pitches[0]!.id }, body: { value: "in", via: "list" } });
    const demo = await demoIds();
    await env.admin.sql`insert into public.plan_members (plan_id, user_id, state) values (${own.id}, ${demo[2]!}, 'in')`;

    const before = await rowsOf(t.userId, [own.id, voting.planId!]);
    for (const table of ["users", "plans", "plan_members", "votes", "takes", "account_marks", "api_sessions"]) expect(before[table], table).toBeTruthy();
    const result = await reset(true);
    expect(await rowsOf(t.userId, [own.id, voting.planId!])).toEqual(before);

    const kept = result.filter((r) => r.outcome !== "removed");
    expect(kept.filter((r) => r.what === "plan").map((r) => r.name)).toEqual(["Demo: voting"]);
    expect(kept.every((r) => /someone else's rows are tied to it/.test(r.outcome)), JSON.stringify(kept)).toBe(true);
    expect(result.filter((r) => r.what === "plan" && r.outcome === "removed").length).toBeGreaterThan(5);

    // The demo plans script leaves the tester's plan alone too: it makes a fresh one and shows that.
    await env.admin.sql`delete from public.rate_limits`;
    const again = await makePlans();
    const fresh = again.find((r) => r.stage === "voting")!;
    expect(fresh.reused).toBe(false);
    expect(fresh.planId).not.toBe(voting.planId);
    expect(await rowsOf(t.userId, [own.id])).toMatchObject({ votes: before.votes, takes: before.takes });

    // Everything the tester sees of a demo person carries the label.
    const { plan } = await t.client.call("getPlan", { params: { planId: voting.planId! } });
    for (const m of plan.members.filter((x) => x.userId !== t.userId)) expect(m.firstName).toMatch(/ \(demo\)$/);
    await env.admin.sql`select private.delete_account(${t.userId}, false)`;
  });

  it("keeps a demo plan that a guest with no account has joined, with every row of theirs", async () => {
    await reset(true); // no plan left over from the tests above
    const made = await makePlans();
    const voting = made.find((r) => r.stage === "voting")!;
    const locked = made.find((r) => r.stage === "locked")!;
    const guest = caller(env);
    const { token } = await guest.client.call("joinGuestPlan", {
      params: { linkCode: voting.linkCode! }, body: { firstName: "Tamu", limits: { allergies: ["peanuts"], consent: true } } });
    // One the organiser has not let in, with no answer yet, counts too.
    await guest.client.call("joinGuestPlan", { params: { linkCode: locked.linkCode! }, body: { firstName: "Zawadi" } });
    await env.admin.sql`update public.plan_guests set state = 'invited', join_approved = false where plan_id = ${locked.planId!}`;
    expect(token).toBeTruthy();
    const plans = [voting.planId!, locked.planId!];
    const before = await rowsOf(plans[0]!, plans);
    for (const table of ["plans", "plan_members", "plan_guests", "plan_guest_limits"]) expect(before[table], table).toBeTruthy();

    // The demo plans script leaves both plans alone and makes fresh ones.
    await env.admin.sql`delete from public.rate_limits`;
    const again = await makePlans();
    for (const old of [voting, locked]) {
      const fresh = again.find((r) => r.stage === old.stage)!;
      expect(fresh.reused, old.stage).toBe(false);
      expect(fresh.planId).not.toBe(old.planId);
    }
    expect(again.find((r) => r.stage === "gathering")!.reused).toBe(true);

    const result = await reset(true);
    expect(await rowsOf(plans[0]!, plans)).toEqual(before);
    const kept = result.filter((r) => r.outcome !== "removed");
    expect(kept.filter((r) => r.what === "plan").map((r) => r.name).sort()).toEqual(["Demo: locked", "Demo: voting"]);
    // The people in it stay too, so the plan keeps its organiser.
    expect(kept.filter((r) => r.what === "person")).toHaveLength(3);
    expect(kept.every((r) => /someone else's rows are tied to it/.test(r.outcome)), JSON.stringify(kept)).toBe(true);
    // The fresh ones and the other stages went.
    expect(result.filter((r) => r.what === "plan" && r.outcome === "removed").length).toBeGreaterThan(5);
    // Once the guests are gone, nothing holds the plans back.
    await env.admin.sql`delete from public.plan_guests where plan_id = any (${plans})`;
    await reset(true);
    expect(await env.admin.sql`select 1 from public.plans where id = any (${plans})`).toHaveLength(0);
  });

  it("the demo plans script stops before anything if a demo number is a tester's", async () => {
    await reset(true);
    await env.admin.sql`delete from public.account_marks where mark = 'demo'`;
    const phone = plansScript.DEMO_PEOPLE[0]!.phone;
    const [had] = await env.admin.sql<{ id: string | null }[]>`select private.user_by_phone(${phone}) as id`;
    if (had!.id) await env.admin.sql`select private.delete_account(${had!.id}, false)`;
    const { code } = await createTesterCode(env.deps, { label: "Group T, 4", phone, endsOn: new Date(Date.now() + 86_400_000).toISOString().slice(0, 10), actor: null });
    const s = await caller(env).client.call("otpVerify", { body: { phone, code } });
    const before = await rowsOf(s.user.id, []);
    await expect(makePlans()).rejects.toThrow(/belongs to a tester.*Nothing was changed/);
    expect(await rowsOf(s.user.id, [])).toEqual(before);
    await env.admin.sql`select private.delete_account(${s.user.id}, false)`;
  });

  it("local seeds refuse a database that holds a tester", async () => {
    const t = await tester("Tamu");
    await expect(sql("select private.refuse_if_testers()")).rejects.toThrow(/REFUSED: this database holds testers/);
    await env.admin.sql`select private.delete_account(${t.userId}, false)`;
  });
});
