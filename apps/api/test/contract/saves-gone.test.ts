// A saved place or event that is hidden or removed leaves the saved list. The saved row is kept,
// so a hidden one comes back when it is listed again. Needs the test database. Every name and place here is made up.

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { seedEvent, seedPlaces, signIn, testEnv, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => {
  await env.close();
});

describe("the saved list leaves out what is no longer listed", () => {
  for (const gone of ["hidden", "removed"] as const) {
    it(`gives back nothing of a ${gone} place or event, and keeps the save`, async () => {
      const me = await signIn(env);
      const [kept, taken, venue] = (await seedPlaces(env, 3)) as [string, string, string];
      const event = await seedEvent(env, venue);
      for (const body of [{ placeId: kept }, { placeId: taken, folder: "Weekend" }, { eventId: event }]) {
        await me.client.call("createSave", { body });
      }
      const listed = async () => (await me.client.call("listSaves")).saves;
      expect(await listed()).toHaveLength(3);

      await env.admin.sql`update public.places set listing_status = ${gone} where id = ${taken}`;
      await env.admin.sql`update public.events set listing_status = ${gone} where id = ${event}`;
      const after = await listed();
      expect(after.map((s) => s.placeId)).toEqual([kept]);
      expect(JSON.stringify(after)).not.toContain(taken);
      expect(JSON.stringify(after)).not.toContain(event);
      expect(JSON.stringify(after)).not.toContain("Weekend");
      const [row] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.saves where user_id = ${me.userId}`;
      expect(row!.n).toBe(3);

      // A removed listing stays removed (the database refuses a plain relist), so only hidden returns.
      if (gone === "removed") return;
      await env.admin.sql`update public.places set listing_status = 'live' where id = ${taken}`;
      await env.admin.sql`update public.events set listing_status = 'live' where id = ${event}`;
      expect(await listed()).toHaveLength(3);
    });
  }
});
