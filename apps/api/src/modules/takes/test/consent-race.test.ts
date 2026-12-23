/**
 * The location consent withdrawn at the same moment as a location check or a Take that leans on one,
 * many times, on a real PostgreSQL. All people and places are made up.
 */
import { randomInt } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { expectError, grantLocation, quick, takesEnv, type CallError, type Person, type TakesEnv } from "./helpers";

let env: TakesEnv;
beforeAll(async () => {
  env = await takesEnv();
});
afterAll(async () => env.close());

const SPOT = { lat: -1.25, lng: 36.8 };
const ALWAYS = Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [String(d), ["00:00-00:00"]]));
const PEOPLE = 6;
const ROUNDS = 12;

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** The withdrawal through the app's own route. */
async function withdraw(p: Person): Promise<void> {
  const res = await env.app.request("http://api.test/me/consents", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": p.ip, authorization: `Bearer ${p.token}` },
    body: JSON.stringify({ type: "location", granted: false, wordingVersion: "v1", surface: "test" }),
  });
  if (!res.ok) throw new Error(`withdrawal failed: ${res.status} ${await res.text()}`);
}

async function checksLeft(userId: string): Promise<number> {
  const [r] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.take_location_checks where user_id = ${userId}`;
  return r!.n;
}

async function provenTakes(userId: string): Promise<number> {
  const [r] = await env.admin.sql<{ n: number }[]>`
    select count(*)::int as n from public.takes where author_id = ${userId} and verification_evidence ? 'location_check'`;
  return r!.n;
}

/** Forgets this person's use of the hourly limits, so many rounds fit in one test. */
const freshLimits = (userId: string) => env.admin.sql`delete from public.rate_limits where bucket like ${"%" + userId + "%"}`;

describe("location consent and what is saved with it", () => {
  it("a withdrawal deletes the saved location checks", async () => {
    const me = await env.person();
    const place = await env.place({ ...SPOT, hours: ALWAYS });
    await grantLocation(env, me.userId);
    await me.api.call("createLocationCheck", { body: { placeId: place, location: SPOT, accuracyM: 5 } });
    expect(await checksLeft(me.userId)).toBe(1);
    await withdraw(me);
    expect(await checksLeft(me.userId)).toBe(0);
    await expectError(me.api.call("createLocationCheck", { body: { placeId: place, location: SPOT, accuracyM: 5 } }), 403, "consent_needed");
  });

  it("a location check: nothing is left when it and the withdrawal arrive together", async () => {
    const place = await env.place({ ...SPOT, hours: ALWAYS });
    let kept = 0;
    await Promise.all(
      Array.from({ length: PEOPLE }, async () => {
        const me = await env.person();
        for (let i = 0; i < ROUNDS; i++) {
          await freshLimits(me.userId);
          await grantLocation(env, me.userId);
          await Promise.all([
            me.api.call("createLocationCheck", { body: { placeId: place, location: SPOT, accuracyM: 5 } }).catch((e: CallError) => {
              if (e.code !== "consent_needed") throw e;
            }),
            pause(randomInt(0, 8)).then(() => withdraw(me)),
          ]);
          if ((await checksLeft(me.userId)) > 0) kept++;
        }
      }),
    );
    expect(kept).toBe(0);
  });

  it("a Take is never marked with a location check once the withdrawal is in", async () => {
    const places = await Promise.all(Array.from({ length: 4 }, () => env.place()));
    let late = 0;
    await Promise.all(
      Array.from({ length: PEOPLE * 3 }, async () => {
        const me = await env.person();
        for (const place of places) {
          await grantLocation(env, me.userId);
          await env.admin.sql`insert into public.take_location_checks (user_id, place_id, passed) values (${me.userId}, ${place}, true)`;
          let atWithdrawal = 0;
          await Promise.all([
            me.api.call("createTake", quick(place)),
            pause(randomInt(0, 25)).then(() => withdraw(me)).then(async () => {
              atWithdrawal = await provenTakes(me.userId);
            }),
          ]);
          if ((await provenTakes(me.userId)) > atWithdrawal) late++;
        }
      }),
    );
    expect(late).toBe(0);
  });
});
