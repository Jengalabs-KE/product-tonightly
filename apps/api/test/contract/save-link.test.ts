// A place can be saved with the TikTok or Instagram link it came from. The API and the table agree on
// which links are kept. Needs the test database. Every name, place and link here is made up.

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { seedPlaces, signIn, testEnv, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => {
  await env.close();
});

const REFUSED = [
  "https://m.instagram.com/p/a/",
  "https://vm.instagram.com/p/a/",
  "https://vt.instagram.com/p/a/",
  "https://tiktok.com/a/../b",
  "https://tiktok.com/a%2Fb",
  "https://tiktok.com/a%5Cb",
  "https://tiktok.com/a%0Ab",
  "https://tiktok.com/a​b",
  "https://tiktok.com/a‮b",
  "https://tiktok.com/a%E2%80%8Bb",
  "https://tiktok.com/a%e2%80%aeb",
];

describe("save from a link", () => {
  it("keeps a good link without its query, and refuses look-alike hosts and odd paths", async () => {
    const me = await signIn(env);
    const [place] = (await seedPlaces(env, 1)) as [string];
    const saved = await me.client.call("createSave", { body: { placeId: place, sourceLink: "https://www.tiktok.com/@made_up/video/1?utm_source=x" } });
    expect(JSON.stringify(saved)).toContain("https://www.tiktok.com/@made_up/video/1");
    expect(JSON.stringify(saved)).not.toContain("utm_source");
    for (const sourceLink of REFUSED) {
      await expect(me.client.call("createSave", { body: { placeId: place, sourceLink } }), sourceLink).rejects.toThrow();
    }
    const [row] = await env.admin.sql<{ link: string }[]>`select source_link as link from public.saves where user_id = ${me.userId} and place_id = ${place}`;
    expect(row!.link).toBe("https://www.tiktok.com/@made_up/video/1");
  });
});
