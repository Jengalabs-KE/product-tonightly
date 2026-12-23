/**
 * The latest answer is the one the database took last, not the one with the latest time on it: a
 * clock can step back, and a transaction is stamped with its start. And the warehouse follows it.
 * Everything here is made up: invented people and fake phones.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { signIn, testEnv, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

type Person = Awaited<ReturnType<typeof signIn>>;
type Type = "location" | "personalisation" | "notifications" | "marketing" | "whatsapp_reminders" | "sensitive_profile";

const answer = (p: Person, type: Type, granted: boolean) =>
  p.client.call("recordConsent", { body: { type, granted, wordingVersion: "v1", surface: "test" } });

/** First `granted: !last` through the app, then `last`, stored after it but with an earlier time on it. */
async function lastWithOlderTime(p: Person, type: Type, last: boolean): Promise<void> {
  await env.admin.sql.begin(async (tx) => {
    await tx`select now()`; // the time this transaction stamps on its rows
    await answer(p, type, !last);
    await tx`insert into public.consents (user_id, type, granted, wording_version, surface) values (${p.userId}, ${type}, ${last}, 'v1', 'test')`;
  });
  const rows = await env.admin.sql<{ granted: boolean }[]>`
    select granted from public.consents where user_id = ${p.userId} and type = ${type} order by at desc, created_at desc limit 1`;
  expect(rows[0]!.granted).toBe(!last); // by the clock, the older answer would win
}

describe("the latest answer goes by its order in the database", () => {
  it("in the app's own list", async () => {
    for (const last of [true, false]) {
      const p = await signIn(env);
      await lastWithOlderTime(p, "location", last);
      const { consents } = await p.client.call("listConsents");
      expect(consents.filter((c) => c.type === "location").map((c) => c.granted)).toEqual([last]);
    }
  });

  it("for a save that needs it", async () => {
    const p = await signIn(env);
    await lastWithOlderTime(p, "sensitive_profile", false);
    await expect(p.client.call("putMySensitive", { body: { diet: ["vegan"] } })).rejects.toMatchObject({ code: "consent_needed" });
  });

  it("for personal picks, in the database's own rule", async () => {
    for (const last of [true, false]) {
      const p = await signIn(env);
      await lastWithOlderTime(p, "personalisation", last);
      expect((await env.admin.sql<{ on: boolean }[]>`select private.personalisation_on(${p.userId}) as on`)[0]!.on).toBe(last);
    }
  });

  it("in every query that picks the latest answer", () => {
    const root = resolve(import.meta.dirname, "../../../..");
    const files = ["apps/api/src", "services/notify/src"].flatMap((d) =>
      readdirSync(join(root, d), { recursive: true, encoding: "utf8" }).filter((f) => /\.ts$/.test(f) && !/(^|\/)test\//.test(f)).map((f) => join(d, f)));
    let found = 0;
    const byClock: string[] = [];
    for (const f of files) {
      const text = readFileSync(join(root, f), "utf8");
      for (const m of text.matchAll(/from public\.consents\b[^`]*?order by ([^`)]*?)(?:limit|`)/g)) {
        found++;
        if (/\bat desc\b/.test(m[1]!) || !/\bseq desc\b/.test(m[1]!)) byClock.push(f);
      }
    }
    expect(found).toBeGreaterThanOrEqual(11);
    expect(byClock).toEqual([]);
  });
});

describe("the warehouse's people table", () => {
  async function exported(p: Person) {
    await env.admin.sql`select wh_export.ensure_pseudonyms()`;
    const [r] = await env.admin.sql<{ personalisationOn: boolean; consentLocation: boolean | null; consentNotifications: boolean | null; consentMarketing: boolean | null; consentWhatsappReminders: boolean | null }[]>`
      select u.personalisation_on, u.consent_location, u.consent_notifications, u.consent_marketing, u.consent_whatsapp_reminders
        from wh_export.users u join pseudo.pseudonym_keys k on k.pseudo_id = u.user_pid where k.user_id = ${p.userId}`;
    return { ...r! };
  }

  it("personal picks: on only after a yes; off with no answer and after a no", async () => {
    const p = await signIn(env);
    expect((await exported(p)).personalisationOn).toBe(false);
    await answer(p, "personalisation", true);
    expect((await exported(p)).personalisationOn).toBe(true); // also before a taste is saved
    await p.client.call("putMyTaste", { body: { tiles: ["rooftops"] } });
    expect((await exported(p)).personalisationOn).toBe(true);
    await answer(p, "personalisation", false);
    expect((await exported(p)).personalisationOn).toBe(false);
  });

  it("nobody whose last answer is a no is \"on\", whatever the clock said", async () => {
    const p = await signIn(env);
    for (const t of ["location", "notifications", "marketing", "whatsapp_reminders", "personalisation"] as const) await lastWithOlderTime(p, t, false);
    expect(await exported(p)).toEqual({
      personalisationOn: false, consentLocation: false, consentNotifications: false, consentMarketing: false, consentWhatsappReminders: false,
    });
  });

  it("people exported before this rule are sent again, so an old \"on\" does not stay", async () => {
    const p = await signIn(env);
    await env.admin.sql`select wh_export.ensure_pseudonyms()`;
    // An account nobody has touched for years.
    await env.admin.sql`delete from public.user_profiles where user_id = ${p.userId}`;
    await env.admin.sql.begin(async (tx) => {
      await tx`alter table public.users disable trigger user`;
      await tx`update public.users set updated_at = '2020-01-01' where id = ${p.userId}`;
      await tx`alter table public.users enable trigger user`;
    });
    const [r] = await env.admin.sql<{ own: Date; changedAt: Date }[]>`
      select x.updated_at as own, u._changed_at as changed_at from public.users x join pseudo.pseudonym_keys k on k.user_id = x.id
        join wh_export.users u on u.user_pid = k.pseudo_id where x.id = ${p.userId}`;
    expect(r!.own.getFullYear()).toBe(2020);
    expect(r!.changedAt.getFullYear()).toBeGreaterThanOrEqual(2026);
  });
});
