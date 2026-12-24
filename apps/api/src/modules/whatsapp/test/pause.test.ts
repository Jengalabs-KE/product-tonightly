/** pwfix-pause: the WhatsApp worker reads the console's switch before each message. Made-up numbers only. */
import { afterAll, beforeAll, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { lift, pause } from "../../../../test/pause";
import { waEnv, waNumber, type WaEnv } from "./wa-helpers";

let e: WaEnv;
beforeAll(async () => {
  e = await waEnv();
});
afterAll(async () => {
  await lift(e);
  await e.close();
});

it.each([["all", null], ["agent", "plan_manager"], ["city", "nairobi"]] as const)("%s %s paused: Tilly starts no plan in a chat and says it is off; lifted, it does", async (scope, target) => {
  const who = waNumber();
  await pause(e, scope, target);
  await e.say(who, "start planning dinner Friday at 8", { name: "Amani Demo" });
  expect(e.lastTo(who)?.text).toContain("Tilly is off for now");
  await lift(e);
  await e.say(who, "start planning dinner Friday at 8", { name: "Amani Demo" });
  expect(e.lastTo(who)?.text).not.toContain("off for now");
});

it("while booking is paused, taking a venue's other time sends nothing", async () => {
  await pause(e, "agent", "booking");
  const bookingId = randomUUID();
  await e.admin.sql`insert into public.jobs (kind, payload, priority, max_attempts)
    values ('whatsapp.command', ${e.admin.sql.json({ name: "counter_decision", bookingId, userId: randomUUID(), answer: "accept", offered: new Date().toISOString() })}, 4, 6)`;
  await e.drain();
  const [j] = await e.admin.sql<{ result: unknown }[]>`select result from public.jobs where payload ->> 'bookingId' = ${bookingId}`;
  expect(j!.result).toMatchObject({ refused: "paused" });
  await lift(e);
});
