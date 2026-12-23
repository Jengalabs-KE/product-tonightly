/**
 * WhatsApp updates turned on and off at the same moment, many times. The number is linked by a job,
 * later than the answer, and a job that failed once runs again after newer ones. So the job must
 * look at the person's latest answer itself. All people and numbers are made up.
 */
import { randomInt } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { api, signIn, waEnv, type WaEnv } from "./wa-helpers";

let e: WaEnv;
beforeAll(async () => {
  e = await waEnv();
});
afterAll(async () => e.close());

const ON = { planUpdates: true, marketing: true, noticeVersion: "app-wa-v1" };

/** The waiting "on" jobs run last, as they do when their first try failed. */
const onJobsLast = () => e.admin.sql`
  update public.jobs set priority = 9 where kind = 'whatsapp.command' and state = 'queued' and payload ->> 'name' = 'contact_on'`;

async function latest(userId: string, type: string): Promise<boolean> {
  const [r] = await e.admin.sql<{ granted: boolean }[]>`
    select granted from public.consents where user_id = ${userId} and type = ${type} order by at desc, created_at desc limit 1`;
  return r!.granted;
}

/** The switch in Settings, on web and phone. */
async function settings(m: Awaited<ReturnType<typeof signIn>>, type: string, granted: boolean): Promise<void> {
  expect((await api(m, "POST", "/me/consents", { type, granted, wordingVersion: "v1", surface: "test" })).status).toBe(201);
}

/** What the gateway holds for this account now. */
function held(userId: string): { linked: boolean; updates: boolean; marketing: boolean } {
  const { contacts, consent } = e.rt.gateway!.ctx;
  const who = contacts.resolve(userId);
  return { linked: !!who, updates: !!who && consent.has(who, "wa_plan_updates"), marketing: !!who && consent.has(who, "wa_marketing") };
}

describe("a withdrawal and the job that links the number", () => {
  it("an old \"on\" job that runs after the withdrawal links nothing", async () => {
    const m = await signIn(e);
    expect((await api(m, "PUT", "/me/whatsapp", ON)).status).toBe(200);
    expect((await api(m, "DELETE", "/me/whatsapp")).status).toBe(200);
    expect(await onJobsLast()).toHaveProperty("count", 1);
    await e.drain();
    expect(e.rt.gateway!.ctx.contacts.resolve(m.userId)).toBeUndefined();
    expect(await e.admin.sql`select 1 from public.whatsapp_contacts where user_id = ${m.userId}`).toHaveLength(0);
  });

  it("an old \"off\" job that runs after a new yes unlinks nobody, but news and offers stay off", async () => {
    const m = await signIn(e);
    await api(m, "PUT", "/me/whatsapp", ON);
    await e.drain();
    // Off (news and offers with it), then on again without news and offers. The "off" job comes last.
    await api(m, "DELETE", "/me/whatsapp");
    await settings(m, "whatsapp_reminders", true);
    await e.drain();
    expect(held(m.userId)).toEqual({ linked: true, updates: true, marketing: false });
  });

  it("both at the same moment: the number is linked only while the latest answer is yes", async () => {
    let kept = 0;
    let withdrawn = 0;
    for (let person = 0; person < 4; person++) {
      const m = await signIn(e);
      for (let round = 0; round < 10; round++) {
        await Promise.all([api(m, "PUT", "/me/whatsapp", ON), api(m, "DELETE", "/me/whatsapp")]);
        // Half the rounds in the order they came, half with the "on" job late.
        if (round % 2) await onJobsLast();
        await e.drain();
        if (await latest(m.userId, "whatsapp_reminders")) continue;
        withdrawn++;
        if (e.rt.gateway!.ctx.contacts.resolve(m.userId)) kept++;
      }
    }
    expect(withdrawn).toBeGreaterThan(0);
    expect(kept).toBe(0);
  });

  it("turned off in Settings: the number is unlinked and the gateway holds no yes", async () => {
    const m = await signIn(e);
    expect((await api(m, "PUT", "/me/whatsapp", ON)).status).toBe(200);
    await e.drain();
    expect(held(m.userId)).toEqual({ linked: true, updates: true, marketing: true });
    const hash = e.rt.gateway!.ctx.contacts.resolve(m.userId)!;
    await settings(m, "marketing", false);
    await e.drain();
    // News and offers alone: plan updates stay on.
    expect(held(m.userId)).toEqual({ linked: true, updates: true, marketing: false });
    await settings(m, "whatsapp_reminders", false);
    await e.drain();
    expect(held(m.userId).linked).toBe(false);
    expect(e.rt.gateway!.ctx.consent.has(hash, "wa_plan_updates")).toBe(false);
    expect(await e.admin.sql`select 1 from public.whatsapp_member_links where member_ref = ${m.userId}`).toHaveLength(0);
  });

  it("news and offers left out when updates are turned on again: the earlier yes is taken back", async () => {
    const m = await signIn(e);
    await api(m, "PUT", "/me/whatsapp", ON);
    await e.drain();
    await api(m, "PUT", "/me/whatsapp", { ...ON, marketing: false });
    await e.drain();
    expect(held(m.userId)).toEqual({ linked: true, updates: true, marketing: false });
  });

  it("the switch in Settings at the same moment as the job: nothing stays linked after a no", async () => {
    let kept = 0;
    let withdrawn = 0;
    for (let person = 0; person < 4; person++) {
      const m = await signIn(e);
      for (let round = 0; round < 15; round++) {
        const off = () => settings(m, "whatsapp_reminders", false);
        if (round % 3 === 0) {
          await Promise.all([api(m, "PUT", "/me/whatsapp", ON), off()]);
        } else {
          // The job is linking the number while the answer comes in.
          await api(m, "PUT", "/me/whatsapp", ON);
          await Promise.all([e.drain(), new Promise((r) => setTimeout(r, randomInt(0, 25))).then(off)]);
        }
        await e.drain();
        if (await latest(m.userId, "whatsapp_reminders")) continue;
        withdrawn++;
        const links = await e.admin.sql`select 1 from public.whatsapp_member_links where member_ref = ${m.userId}`;
        if (held(m.userId).linked || links.length) kept++;
      }
    }
    expect(withdrawn).toBeGreaterThan(30);
    expect(kept).toBe(0);
  });

  it("news and offers off at the same moment as the job: the gateway holds no marketing yes", async () => {
    let kept = 0;
    for (let person = 0; person < 3; person++) {
      const m = await signIn(e);
      for (let round = 0; round < 10; round++) {
        await api(m, "PUT", "/me/whatsapp", ON);
        await Promise.all([e.drain(), new Promise((r) => setTimeout(r, randomInt(0, 25))).then(() => settings(m, "marketing", false))]);
        await e.drain();
        const h = held(m.userId);
        expect(h.linked).toBe(true);
        if (h.marketing) kept++;
      }
    }
    expect(kept).toBe(0);
  });
});
