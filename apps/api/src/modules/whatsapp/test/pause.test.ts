/** pwfix-pause: the WhatsApp worker reads the console's switch before each message. Made-up numbers only. */
import { afterAll, beforeAll, expect, it } from "vitest";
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

it.each([["all", null], ["agent", "plan_manager"]] as const)("%s %s paused: Tilly starts no plan in a chat and says it is off; lifted, it does", async (scope, target) => {
  const who = waNumber();
  await pause(e, scope, target);
  await e.say(who, "start planning dinner Friday at 8", { name: "Amani Demo" });
  expect(e.lastTo(who)?.text).toContain("Tilly is off for now");
  await lift(e);
  await e.say(who, "start planning dinner Friday at 8", { name: "Amani Demo" });
  expect(e.lastTo(who)?.text).not.toContain("off for now");
});
