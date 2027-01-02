/**
 * The person's last word about a consent, on two devices at one moment: a yes says which answer it rests on
 * (`lastKnownAt`), and is refused when a no was saved since. On a real PostgreSQL. Everything here is made up.
 */
import { randomInt } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { expectApiError, signIn, testEnv, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

type Person = Awaited<ReturnType<typeof signIn>>;
type Type = "ai_assistant" | "location" | "marketing";

const answer = async (p: Person, granted: boolean, lastKnownAt?: string | null, type: Type = "ai_assistant") =>
  (await p.client.call("recordConsent", { body: { type, granted, wordingVersion: "c-ai-1", surface: "web.ask", ...(lastKnownAt === undefined ? {} : { lastKnownAt }) } })).consent;
const last = async (p: Person, type: Type = "ai_assistant") => (await p.client.call("listConsents")).consents.find((c) => c.type === type);
const rows = (p: Person) => env.admin.sql<{ granted: boolean }[]>`select granted from public.consents where user_id = ${p.userId} order by seq`;
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe("a yes that rests on an older answer than the no", () => {
  it("is refused with a code of its own and plain words, and nothing is saved; the person's next yes counts", async () => {
    const p = await signIn(env);
    const first = await answer(p, true);
    const no = await answer(p, false); // on the phone, which says nothing about what it knew
    const e = await expectApiError(answer(p, true, first.at), 409, "answered_since");
    expect(e.message).toBe("You said no to this in the meantime, so that no stands. To change it, answer again.");
    expect(await last(p)).toMatchObject({ granted: false, at: no.at });
    expect((await rows(p)).map((r) => r.granted)).toEqual([true, false]);
    expect((await answer(p, true, no.at)).granted).toBe(true);
    expect((await last(p))!.granted).toBe(true);
  });

  it("is refused too when the device knew of no answer at all", async () => {
    const p = await signIn(env);
    await answer(p, false);
    await expectApiError(answer(p, true, null), 409, "answered_since");
    expect((await last(p))!.granted).toBe(false);
  });

  it("is saved over another yes, and as the first answer", async () => {
    const p = await signIn(env);
    const first = await answer(p, true, null);
    await answer(p, true, first.at);
    expect((await answer(p, true, null)).granted).toBe(true);
    expect(await rows(p)).toHaveLength(3);
  });

  it("a clock that stepped back changes nothing: the no must be the very one the device knew", async () => {
    const p = await signIn(env);
    let known = "";
    await env.admin.sql.begin(async (tx) => {
      await tx`select now()`; // the time this transaction stamps on its row
      await pause(5);
      known = (await answer(p, true)).at;
      await tx`insert into public.consents (user_id, type, granted, wording_version, surface) values (${p.userId}, 'ai_assistant', false, 'c-ai-1', 'test')`;
    });
    const no = (await last(p))!;
    expect(no.granted).toBe(false);
    expect(Date.parse(no.at)).toBeLessThan(Date.parse(known)); // by the clock the no would be the older one
    await expectApiError(answer(p, true, known), 409, "answered_since");
    expect((await answer(p, true, no.at)).granted).toBe(true);
  });

  it("the same for the other consents; and one consent's no does not stand in the way of another", async () => {
    const p = await signIn(env);
    const no = await answer(p, false, undefined, "location");
    await expectApiError(answer(p, true, null, "location"), 409, "answered_since");
    expect((await answer(p, true, null)).granted).toBe(true);
    expect((await answer(p, true, no.at, "location")).granted).toBe(true);
    await answer(p, false, undefined, "marketing");
    await expectApiError(answer(p, true, null, "marketing"), 409, "answered_since");
  });
});

it("a no is never refused, whatever the device knew", async () => {
  const p = await signIn(env);
  for (const known of [undefined, null, "2020-01-01T00:00:00.000Z"]) {
    await answer(p, true);
    expect((await answer(p, false, known)).granted).toBe(false);
    expect((await answer(p, false, known)).granted).toBe(false);
  }
});

it("a client that says nothing about what it knew is served as before", async () => {
  const p = await signIn(env);
  for (const granted of [true, false, true, false, true]) await answer(p, granted);
  expect((await rows(p)).map((r) => r.granted)).toEqual([true, false, true, false, true]);
});

it("both sent at one moment, 80 times: whoever comes first, the no is what stands", async () => {
  let refused = 0;
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      const p = await signIn(env);
      for (let i = 0; i < 20; i++) {
        const known = (await last(p))?.at ?? null;
        // Tapped before the no, on another device; the person's last word is the no.
        const yes = pause(randomInt(0, 5)).then(() => answer(p, true, known)).then(() => undefined, (e: { code?: string }) => { if (e.code !== "answered_since") throw e; refused++; });
        await Promise.all([yes, pause(randomInt(0, 5)).then(() => answer(p, false))]);
        expect((await last(p))!.granted).toBe(false);
      }
    }),
  );
  expect(refused).toBeGreaterThan(0);
  expect(refused).toBeLessThan(80);
});
