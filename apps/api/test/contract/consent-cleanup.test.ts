/**
 * The one-time clean-up of what older withdrawals left behind: it lists first, deletes only when told
 * to, and touches nobody whose latest answer is a yes, or who never answered. All made up.
 */
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { consentCleanup } from "../../src/modules/consents/cleanup";
import { nairobi, seedPlaces, signIn, TEST_DB_URL, testEnv, type TestEnv } from "../helpers";
import { WA_TEST_KEYS } from "../wa-keys";

let env: TestEnv;
let place: string;
beforeAll(async () => {
  env = await testEnv();
  [place] = (await seedPlaces(env, 1)) as [string];
});
afterAll(async () => env.close());

type Person = Awaited<ReturnType<typeof signIn>>;
const TYPES = ["personalisation", "notifications", "whatsapp_reminders", "marketing", "microphone", "location", "sensitive_profile", "contacts"] as const;

/** An answer as it was stored before the fixes: the row, and nothing cleared. */
async function answered(p: Person, granted: boolean) {
  for (const t of TYPES)
    await env.admin.sql`insert into public.consents (user_id, type, granted, wording_version, surface) values (${p.userId}, ${t}, ${granted}, 'v1', 'test')`;
}

/** Everything the consents let us keep, written straight to the database. */
async function keep(p: Person) {
  const { sql } = env.admin;
  const u = p.userId;
  const hash = `ph_${u.replaceAll("-", "")}`;
  const { plan } = await p.client.call("createPlan", {
    body: { occasion: "lunch", planDate: "2099-01-01", proposedWindow: { start: "2099-01-01T09:00:00Z", end: "2099-01-01T11:00:00Z" } },
  });
  await sql`insert into public.taste_profiles (user_id, category_weights) values (${u}, '{"food": 1}')`;
  await sql`insert into ranking.taste_neighbours (user_id, place_id, sim) values (${u}, ${place}, 0.5)`;
  await sql`insert into public.devices (user_id, push_token, platform) values (${u}, ${`ExponentPushToken[${u}]`}, 'ios')`;
  await sql`insert into public.whatsapp_member_links (member_ref, phone_hash) values (${u}, ${hash})`;
  await sql`insert into public.whatsapp_consent_log (id, phone_hash, kind, granted, source, notice_version, at)
            values (gen_random_uuid(), ${hash}, 'wa_marketing', true, 'app_settings', 'v1', now())`;
  await sql`insert into public.ask_voice_uploads (path, user_id) values (${`${u}/${randomUUID()}.m4a`}, ${u})`;
  await sql`insert into public.take_drafts (author_id, draft_text, audio_path) values (${u}, 'draft', ${`${u}/note.m4a`})`;
  await sql`insert into public.plan_private_needs (plan_id, user_id, start_point, diet, not_tonight)
            values (${plan.id}, ${u}, extensions.st_setsrid(extensions.st_makepoint(36.8, -1.27), 4326)::extensions.geography, '{vegan}', '{sushi}')`;
  await sql`insert into public.take_location_checks (user_id, place_id, passed) values (${u}, ${place}, true)`;
  await sql`insert into public.user_sensitive (user_id, diet) values (${u}, '{vegan}')`;
}

async function kept(p: Person): Promise<Record<string, number>> {
  const u = p.userId;
  const [r] = await env.admin.sql<Record<string, number>[]>`select
    (select count(*)::int from public.taste_profiles where user_id = ${u}) as profile,
    (select count(*)::int from ranking.taste_neighbours where user_id = ${u}) as list,
    (select count(*)::int from public.devices where user_id = ${u}) as push,
    (select count(*)::int from public.ask_voice_uploads where user_id = ${u}) as voice,
    (select count(*)::int from public.take_drafts where author_id = ${u} and audio_path is not null) as recording,
    (select count(*)::int from public.plan_private_needs where user_id = ${u} and start_point is not null) as start,
    (select count(*)::int from public.take_location_checks where user_id = ${u}) as checks,
    (select count(*)::int from public.user_sensitive where user_id = ${u}) as food,
    (select count(*)::int from public.plan_private_needs where user_id = ${u} and cardinality(diet) > 0) as plan_food`;
  return { ...r! };
}
const jobs = async (p: Person) =>
  (await env.admin.sql<{ name: string }[]>`select payload ->> 'name' as name from public.jobs where kind = 'whatsapp.command' and payload ->> 'userId' = ${p.userId} order by 1`).map((r) => r.name);

const ALL = { profile: 1, list: 1, push: 1, voice: 1, recording: 1, start: 1, checks: 1, food: 1, planFood: 1 };
const NONE = { profile: 0, list: 0, push: 0, voice: 0, recording: 0, start: 0, checks: 0, food: 0, planFood: 0 };

describe("the clean-up of older withdrawals", () => {
  it("lists counts first and changes nothing; with the switch it deletes for a latest no only", async () => {
    await nairobi(env);
    const [saidNo, backOn, never] = [await signIn(env), await signIn(env), await signIn(env)];
    // The no comes first and what is kept after it, as nothing cleared it then.
    await answered(saidNo, true);
    await answered(saidNo, false);
    await answered(backOn, false);
    await answered(backOn, true);
    for (const p of [saidNo, backOn, never]) await keep(p);

    const list = await consentCleanup(env.deps.db, { delete: false });
    expect(list.done).toBeNull();
    const count = (r: typeof list, what: string) => r.lines.find((l) => l.what === what)!.people;
    for (const l of list.lines) if (l.type !== "contacts") expect(l.people, l.what).toBeGreaterThanOrEqual(1);
    for (const p of [saidNo, backOn, never]) expect(await kept(p)).toEqual(ALL);
    expect(await jobs(saidNo)).toEqual([]);

    const r = await consentCleanup(env.deps.db, { delete: true });
    expect(r.done).toMatchObject({ failed: 0 });
    expect(await kept(saidNo)).toEqual(NONE);
    expect(await jobs(saidNo)).toEqual(["contact_off", "marketing_off"]);
    for (const p of [backOn, never]) {
      expect(await kept(p)).toEqual(ALL);
      expect(await jobs(p)).toEqual([]);
    }
    // The other limits in a Plan and the draft's words stay; the files are queued for deletion.
    expect(await env.admin.sql`select 1 from public.plan_private_needs where user_id = ${saidNo.userId} and not_tonight = '{sushi}'`).toHaveLength(1);
    expect(await env.admin.sql`select 1 from public.take_drafts where author_id = ${saidNo.userId} and draft_text = 'draft'`).toHaveLength(1);
    expect((await env.admin.sql`select 1 from public.storage_deletions where path like ${`${saidNo.userId}/%`}`).length).toBeGreaterThanOrEqual(2);

    const after = await consentCleanup(env.deps.db, { delete: false });
    for (const what of ["taste profiles", "places in taste lists", "push tokens", "waiting voice notes", "start points in Plans"]) expect(count(after, what), what).toBe(0);
  });

  it("finds a WhatsApp number with no link, by the gateway's latest answer", async () => {
    const { sql } = env.admin;
    const NUMBERS = "WhatsApp numbers still on";
    const NEWS = "WhatsApp news and offers still on";
    const report = async () => {
      const r = await consentCleanup(env.deps.db, { delete: false });
      return [NUMBERS, NEWS].map((what) => r.lines.find((l) => l.what === what)!.rows);
    };
    /** Wrote to us on WhatsApp: a contact of this account, no link, and what the gateway holds for it. */
    const contact = async (p: Person, answers: [kind: string, granted: boolean][]) => {
      const hash = `ph_${p.userId.replaceAll("-", "")}`;
      await sql`insert into public.whatsapp_contacts (phone_hash, user_id) values (${hash}, ${p.userId})`;
      for (const [kind, granted] of answers)
        await sql`insert into public.whatsapp_consent_log (id, phone_hash, kind, granted, source, notice_version, at)
                  values (gen_random_uuid(), ${hash}, ${kind}, ${granted}, 'whatsapp_reply', 'v1', now())`;
    };
    const [on, off, backOn, never] = [await signIn(env), await signIn(env), await signIn(env), await signIn(env)];
    const [n0, m0] = (await report()) as [number, number];
    for (const p of [on, off]) await answered(p, false);
    await answered(backOn, false);
    await answered(backOn, true);
    await contact(on, [["wa_plan_updates", false], ["wa_plan_updates", true], ["wa_marketing", true]]);
    await contact(off, [["wa_plan_updates", true], ["wa_plan_updates", false], ["wa_marketing", true], ["wa_marketing", false]]);
    for (const p of [backOn, never]) await contact(p, [["wa_plan_updates", true], ["wa_marketing", true]]);
    expect(await report()).toEqual([n0 + 1, m0 + 1]);
    // A link to the same number is not counted twice.
    await sql`insert into public.whatsapp_member_links (member_ref, phone_hash) values (${on.userId}, ${`ph_${on.userId.replaceAll("-", "")}`})`;
    expect(await report()).toEqual([n0 + 1, m0 + 1]);

    await consentCleanup(env.deps.db, { delete: true });
    expect(await jobs(on)).toEqual(["contact_off", "marketing_off"]);
    for (const p of [off, backOn, never]) expect(await jobs(p)).toEqual([]);
  });

  it("counts and reaches people who came in only by a 1:1 plan on WhatsApp, by their account's own number", async () => {
    const { sql } = env.admin;
    const hashPhone = (phone: string) => `ph_${phone.replace(/\D/g, "").padStart(32, "0")}`;
    const [on, off, backOn, never] = [await signIn(env), await signIn(env), await signIn(env), await signIn(env)];
    const people = async (withNumbers: boolean) => {
      const r = await consentCleanup(env.deps.db, { delete: false, ...(withNumbers ? { hashPhone } : {}) });
      expect(r.ownNumbers).toBe(withNumbers);
      return ["WhatsApp numbers still on", "WhatsApp news and offers still on"].map((what) => r.lines.find((l) => l.what === what)!.rows);
    };
    const [n0, m0] = (await people(true)) as [number, number];
    for (const p of [on, off, backOn]) await answered(p, false);
    await answered(backOn, true);
    for (const [p, last] of [[on, true], [off, false], [backOn, true], [never, true]] as const) {
      const [u] = await sql<{ phone: string }[]>`select private.wa_user_phone(${p.userId}) as phone`;
      const hash = hashPhone(u!.phone);
      // What a 1:1 plan leaves: a contact with no account, and the yes from the chat.
      await sql`insert into public.whatsapp_contacts (phone_hash) values (${hash})`;
      for (const granted of [true, last])
        await sql`insert into public.whatsapp_consent_log (id, phone_hash, kind, granted, source, notice_version, at)
                  values (gen_random_uuid(), ${hash}, 'wa_plan_updates', ${granted}, 'whatsapp_reply', 'c-wac-v1', now())`;
    }
    expect(await people(true)).toEqual([n0 + 1, m0]);
    expect(await people(false)).toEqual([n0, m0]);
    await consentCleanup(env.deps.db, { delete: true, hashPhone });
    expect(await jobs(on)).toEqual(["contact_off"]);
    for (const p of [off, backOn, never]) expect(await jobs(p)).toEqual([]);
    expect(await sql`select 1 from public.whatsapp_contacts where phone_hash like 'ph_00000%'`).toHaveLength(4);
  });

  it("counts them too when their account is to be deleted", async () => {
    const { sql } = env.admin;
    const hashPhone = (phone: string) => `ph_${phone.replace(/\D/g, "").padStart(32, "1")}`;
    const p = await signIn(env);
    const count = async () => (await consentCleanup(env.deps.db, { delete: false, hashPhone })).lines.find((l) => l.what === "WhatsApp numbers still on")!.rows;
    const before = await count();
    const hash = hashPhone(p.phone!);
    await sql`insert into public.whatsapp_consent_log (id, phone_hash, kind, granted, source, notice_version, at)
              values (gen_random_uuid(), ${hash}, 'wa_plan_updates', true, 'whatsapp_reply', 'c-wac-v1', now())`;
    await sql`insert into public.consents (user_id, type, granted, wording_version, surface) values (${p.userId}, 'whatsapp_reminders', false, 'v1', 'test')`;
    await sql`update public.users set deleted_at = now() + interval '7 days' where id = ${p.userId}`;
    expect(await count()).toBe(before + 1);
  });

  it("clears a taste list whose profile is already gone", async () => {
    const p = await signIn(env);
    await answered(p, false);
    await env.admin.sql`insert into ranking.taste_neighbours (user_id, place_id, sim) values (${p.userId}, ${place}, 0.5)`;
    await consentCleanup(env.deps.db, { delete: true });
    expect((await kept(p)).list).toBe(0);
  });

  it("a yes given between the count and the deletion keeps what is kept", async () => {
    const p = await signIn(env);
    await answered(p, false);
    await env.admin.sql`insert into public.devices (user_id, push_token, platform) values (${p.userId}, ${`ExponentPushToken[${p.userId}]`}, 'ios')`;
    let done: Promise<Awaited<ReturnType<typeof consentCleanup>>>;
    await env.admin.sql.begin(async (tx) => {
      await tx`select pg_advisory_xact_lock(hashtext(${`notifications:${p.userId}`}))`;
      done = consentCleanup(env.deps.db, { delete: true });
      await new Promise((r) => setTimeout(r, 500)); // it has counted, and waits for this person
      await tx`insert into public.consents (user_id, type, granted, wording_version, surface) values (${p.userId}, 'notifications', true, 'v1', 'test')`;
    });
    expect((await done!).done!.newerYes).toBe(1);
    expect((await kept(p)).push).toBe(1);
  });

  it("the command: counts only, by default; refuses an option it does not know; no one is named", async () => {
    const p = await signIn(env);
    await answered(p, false);
    await env.admin.sql`insert into public.devices (user_id, push_token, platform) values (${p.userId}, ${`ExponentPushToken[${p.userId}]`}, 'ios')`;
    const root = resolve(import.meta.dirname, "../..");
    const { WA_PHONE_HASH_PEPPER: _none, ...clean } = process.env;
    void _none;
    const runWith = (more: Record<string, string>, ...args: string[]) =>
      spawnSync(process.execPath, ["--import", "tsx", "src/consent-cleanup.ts", ...args], {
        cwd: root, encoding: "utf8", env: { ...clean, TONIGHTLY_ENV: "test", DATABASE_URL: TEST_DB_URL, ...more },
      });
    const run = (...args: string[]) => runWith({}, ...args);
    const list = run();
    expect(list.stderr).toBe("");
    expect(list.stdout).toMatch(/push tokens +people +1 +rows +1/);
    expect(list.stdout).toContain("Nothing was changed");
    // Without the gateway's key it says who it could not count; with it, it counts them.
    expect(list.stdout).toContain("Not counted: people who came in only by a 1:1 plan");
    const all = runWith({ WA_PHONE_HASH_PEPPER: WA_TEST_KEYS.WA_PHONE_HASH_PEPPER });
    expect(all.stderr).toBe("");
    expect(all.stdout).not.toContain("Not counted");
    expect(all.stdout).not.toContain(WA_TEST_KEYS.WA_PHONE_HASH_PEPPER);
    expect((await kept(p)).push).toBe(1);
    expect(run("--remove").status).toBe(1);
    expect((await kept(p)).push).toBe(1);
    const del = run("--delete");
    expect(del.status).toBe(0);
    expect(del.stdout + list.stdout).not.toContain(p.userId);
    expect((await kept(p)).push).toBe(0);
  });

  it("no deploy, timer or worker runs it", async () => {
    const r = spawnSync("grep", ["-rlE", "consent-cleanup|consentCleanup", "infra", "apps/api/src", "apps/api/package.json", "package.json", ".github"], {
      cwd: resolve(import.meta.dirname, "../../../.."), encoding: "utf8",
    });
    expect(r.stdout.trim().split("\n").sort()).toEqual(["apps/api/src/consent-cleanup.ts", "apps/api/src/modules/consents/cleanup.ts"]);
  });
});
