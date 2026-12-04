import { afterAll, describe, expect, it } from "vitest";
import { MockPush } from "../../src/channels/mock";
import { DEFAULT_CONFIG } from "../../src/config";
import { produceReminders, type ProducerEnv } from "../../src/producers";
import { Notifier } from "../../src/service";
import { zoned } from "../../src/time";
import { closeAll, person, plan, rows, service, type Person } from "./world";

/**
 * K20 on the real tables (not run, needs the database: `pnpm --filter @tonightly/notify test:db`).
 * The same cases as `test/plan-checkin.test.ts`, which runs without one.
 */

const TZ = "Africa/Nairobi";
const at = (hhmm: string, date = "2027-02-06") => zoned(date, hhmm, TZ); // Saturday 6 Feb 2027
const cfg = DEFAULT_CONFIG;

afterAll(closeAll);

const reminders = (now: Date, onlyUserId?: string) =>
  service().service(null, (tx) => produceReminders(tx, { cfg, now, onlyUserId } satisfies ProducerEnv));
const checkins = async (p: Person) => (await rows(p.id)).filter((r) => r.type === "plan_checkin");

describe("K20: 'We're here' at the table time (not run, needs the database)", () => {
  it("each person who is in gets one at the table time, once; out, maybe and not-yet-let-in get none", async () => {
    const amani = await person("Amani");
    const otieno = await person("Otieno");
    const wanjiru = await person("Wanjiru");
    const kevin = await person("Kevin");
    const grace = await person("Grace");
    const p = await plan(amani, {
      start: at("20:00"),
      status: "booked",
      members: [{ person: otieno }, { person: wanjiru, state: "maybe" }, { person: kevin, state: "out" }, { person: grace, approved: false }],
    });
    await reminders(at("19:59")); // nothing yet
    expect(await checkins(otieno)).toHaveLength(0);
    await reminders(at("20:00"));
    await reminders(at("20:05"));
    await reminders(at("20:10"));
    for (const who of [amani, otieno]) {
      const got = await checkins(who);
      expect(got).toHaveLength(1);
      expect(got[0]!.dedupeKey).toBe(`plan_checkin:${p.id}:${at("20:00").toISOString()}`);
    }
    for (const who of [wanjiru, kevin, grace]) expect(await checkins(who)).toHaveLength(0);
  });

  it("is sent as a push outside the per-plan cap, with its own words", async () => {
    const amani = await person("Amani");
    const otieno = await person("Otieno");
    const p = await plan(amani, { start: at("20:00"), status: "booked", members: [{ person: otieno }], placeName: "Hornbill Taproom" });
    await reminders(at("20:01"), otieno.id);
    const n = new Notifier({ db: service(), push: new MockPush(), clock: () => at("20:02"), config: cfg });
    await n.drain(100, { userId: otieno.id });
    expect((await checkins(otieno))[0]).toMatchObject({
      state: "sent",
      content: { title: "Made it?", body: 'Tap "We\'re here" when you arrive at Hornbill Taproom.', url: `tonightly://plan/${p.id}/here` },
    });
  });
});
