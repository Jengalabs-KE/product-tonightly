/**
 * WhatsApp updates turned on and off at the same moment, many times. The number is linked by a job,
 * later than the answer, and a job that failed once runs again after newer ones. So the job must
 * look at the person's latest answer itself. All people and numbers are made up.
 */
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
});
