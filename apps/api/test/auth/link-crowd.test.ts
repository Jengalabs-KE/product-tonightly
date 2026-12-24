/**
 * A crowd behind one address opening plan links (lib/link-misses.ts): good calls at the same moment are
 * not refused because of each other, while wrong codes are still counted exactly.
 * Needs the database: `pnpm --filter @tonightly/api test:db`.
 */
import { randomInt } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hmac } from "../../src/lib/crypto";
import { notFound } from "../../src/lib/errors";
import { countingLinkMisses } from "../../src/lib/link-misses";
import { GUEST_LINK_MISSES, RateLimiter } from "../../src/lib/limits";
import { caller, seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv({ parties: true });
});
afterAll(async () => env.close());

const MAX = GUEST_LINK_MISSES.max;
/** Made-up visitor addresses, from the block kept for tests (198.18.0.0/15). */
const visitorIp = () => `198.${18 + randomInt(0, 2)}.${randomInt(0, 256)}.${randomInt(1, 255)}`;
const bogus = () => `zz${Math.random().toString(36).slice(2, 10).padEnd(8, "0")}`;
const bucketOf = (ip: string) => hmac(env.config.hashKey, `${GUEST_LINK_MISSES.name}:ip:${ip}`).slice(0, 40);

async function livePlan() {
  const a = await signIn(env);
  const { plan } = await a.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening(), preset: "simple" } });
  for (const placeId of await seedPlaces(env, 2)) await a.client.call("createPitch", { params: { planId: plan.id }, body: { placeId } });
  return { id: plan.id, code: plan.linkCode! };
}

/** Wrong codes counted against this address. */
async function counted(ip: string): Promise<number> {
  const [r] = await env.admin.sql<{ hits: number }[]>`select coalesce(sum(hits), 0)::int as hits from public.rate_limits where bucket = ${bucketOf(ip)}`;
  return r!.hits;
}

const open = async (ip: string, code: string) => (await caller(env, { ip }).raw("GET", `/guest/plans/${code}`)).status;
const together = (n: number, call: (i: number) => Promise<number>) => Promise.all(Array.from({ length: n }, (_, i) => call(i)));
const times = (statuses: number[], s: number) => statuses.filter((x) => x === s).length;

/** This address has sent `n` wrong codes. */
async function missed(ip: string, n: number): Promise<void> {
  for (let i = 0; i < n; i++) expect(await open(ip, bogus())).toBe(404);
}

describe("many good calls at the same moment from one address", () => {
  it("are all answered, more of them than there are tries, and use up nothing", async () => {
    const { code } = await livePlan();
    const ip = visitorIp();
    const statuses = await together(MAX * 2, () => open(ip, code));
    expect(times(statuses, 200)).toBe(MAX * 2);
    expect(await counted(ip)).toBe(0);
  });

  it("are all answered when the address has few tries left, and the ones left are still there after", async () => {
    const { code } = await livePlan();
    const ip = visitorIp();
    await missed(ip, MAX - 2);
    expect(times(await together(30, () => open(ip, code)), 200)).toBe(30);
    expect(await counted(ip)).toBe(MAX - 2);
    await missed(ip, 2);
    expect(await open(ip, code)).toBe(429);
  });

  it("do not let one more wrong code through when both come together", async () => {
    const { code } = await livePlan();
    const ip = visitorIp();
    await missed(ip, MAX - 5);
    const statuses = await together(80, (i) => open(ip, i % 2 ? code : bogus()));
    expect(times(statuses, 404)).toBe(5);
    expect(times(statuses.filter((_, i) => i % 2 === 0), 429)).toBe(35);
    expect(await counted(ip)).toBe(MAX);
    expect(await open(ip, code)).toBe(429);
  });

  it("wrong codes split over two API processes are still counted exactly", async () => {
    const ip = visitorIp();
    await missed(ip, MAX - 5);
    const limiters = [env.deps.limiter, new RateLimiter(env.deps.db, env.config.hashKey)];
    let looked = 0;
    const wrong = await together(40, (i) =>
      countingLinkMisses(limiters[i % 2]!, ip, async () => { looked++; throw notFound(); }).then(() => 200, (e: { status: number }) => e.status));
    expect(looked).toBe(5);
    expect(times(wrong, 404)).toBe(5);
    expect(await counted(ip)).toBe(MAX);
  });
});

describe("a link that has ended, opened by a crowd on one network", () => {
  const endings = {
    "a plan that expired": `update public.plans set status = 'expired' where id = $1`,
    "a link that was switched off": `update public.plans set settings = settings || '{"anyone_with_link": false}'::jsonb where id = $1`,
  };
  for (const [what, end] of Object.entries(endings)) {
    it(`${what}: uses up no tries on any route, and answers the same as a wrong code`, async () => {
      const { id, code } = await livePlan();
      await env.admin.sql.unsafe(end, [id]);
      const ip = visitorIp();
      const statuses = await together(MAX + 20, () => open(ip, code));
      expect(times(statuses, 404)).toBe(MAX + 20);
      const c = caller(env, { ip });
      for (const path of ["/guest/plans/CODE", "/guest/plans/CODE/album", "/guest/plans/CODE/my-data", "/guest/plans/CODE/square-up", "/plans/link/CODE"]) {
        const ended = await c.raw("GET", path.replace("CODE", code));
        const before = await counted(ip);
        const wrong = await c.raw("GET", path.replace("CODE", bogus()));
        expect([path, ended.status, await ended.text()]).toEqual([path, wrong.status, await wrong.text()]);
        expect([path, await counted(ip)]).toEqual([path, before + 1]);
      }
      // Only the five wrong codes above are counted, and wrong codes still run out.
      expect(await counted(ip)).toBe(5);
      await missed(ip, MAX - 5);
      expect(await open(ip, bogus())).toBe(429);
      expect(await open(ip, code)).toBe(429);
    });
  }

  it("a plan that was called off: uses up no tries on any route", async () => {
    const { id, code } = await livePlan();
    await env.admin.sql`update public.plans set status = 'cancelled' where id = ${id}`;
    const ip = visitorIp();
    const statuses = await together(MAX + 20, () => open(ip, code));
    expect(times(statuses, 429)).toBe(0);
    const c = caller(env, { ip });
    for (const path of ["/guest/plans/CODE", "/guest/plans/CODE/album", "/guest/plans/CODE/my-data", "/guest/plans/CODE/square-up", "/plans/link/CODE"]) {
      const ended = await c.raw("GET", path.replace("CODE", code));
      expect([path, ended.status === 429]).toEqual([path, false]);
      const before = await counted(ip);
      expect((await c.raw("GET", path.replace("CODE", bogus()))).status).toBe(404);
      expect([path, await counted(ip)]).toEqual([path, before + 1]);
    }
    // Only the five wrong codes above are counted, and wrong codes still run out.
    expect(await counted(ip)).toBe(5);
    await missed(ip, MAX - 5);
    expect(await open(ip, bogus())).toBe(429);
    expect(await open(ip, code)).toBe(429);
  });

  it("a party that was called off, or whose link is off: the same", async () => {
    const host = await signIn(env);
    const d = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10);
    const party = async () => (await host.client.call("createParty", {
      body: {
        title: "Test party", type: "birthday", planDate: d, window: { start: `${d}T17:00:00.000Z`, end: `${d}T22:00:00.000Z` },
        address: "Test Garden House, Made-up Avenue", cover: "balloons", plusOnesAllowed: 1, maxGuests: 20, questions: [], adultsOnly: false, approvalNeeded: false,
      },
    })).host!.linkCode;
    const [off, shut] = [await party(), await party()];
    await env.admin.sql`update public.plans set status = 'cancelled' where link_code = ${off}`;
    await env.admin.sql`update public.plans set settings = settings || '{"anyone_with_link": false}'::jsonb where link_code = ${shut}`;
    const ip = visitorIp();
    const c = caller(env, { ip });
    const wrong = await c.raw("GET", `/parties/link/${bogus()}`);
    const answer = [wrong.status, await wrong.text()];
    for (const code of [off, shut, off, shut]) {
      const r = await c.raw("GET", `/parties/link/${code}`);
      expect([r.status, await r.text()]).toEqual(answer);
    }
    expect(await counted(ip)).toBe(1);
  });
});

describe("waiting for a call that holds the last try", () => {
  /** A call whose link is looked up only when we say so. */
  function slow(limiter: RateLimiter, ip: string) {
    let finish!: (right: boolean) => void;
    let started!: () => void;
    const running = new Promise<void>((r) => { started = r; });
    const right = new Promise<boolean>((r) => { finish = r; });
    const answer = countingLinkMisses(limiter, ip, async () => {
      started();
      if (!(await right)) throw notFound();
      return "slow";
    }).catch((e: { status: number }) => e.status);
    return { running, finish, answer };
  }
  const quick = (limiter: RateLimiter, ip: string, seen: string[] = []) =>
    countingLinkMisses(limiter, ip, async () => { seen.push("looked"); return "quick"; }).catch((e: { status: number }) => e.status);
  const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

  it("the next calls are answered once it turns out right", async () => {
    const ip = visitorIp();
    await missed(ip, MAX - 1);
    const first = slow(env.deps.limiter, ip);
    await first.running;
    const next = [quick(env.deps.limiter, ip), quick(env.deps.limiter, ip), quick(env.deps.limiter, ip)];
    await pause(100);
    first.finish(true);
    expect(await first.answer).toBe("slow");
    expect(await Promise.all(next)).toEqual(["quick", "quick", "quick"]);
    expect(await counted(ip)).toBe(MAX - 1);
  });

  it("the next calls are refused, with no code looked up, once it turns out wrong", async () => {
    const ip = visitorIp();
    await missed(ip, MAX - 1);
    const first = slow(env.deps.limiter, ip);
    await first.running;
    const seen: string[] = [];
    const next = [quick(env.deps.limiter, ip, seen), quick(env.deps.limiter, ip, seen)];
    await pause(100);
    first.finish(false);
    expect(await first.answer).toBe(404);
    expect(await Promise.all(next)).toEqual([429, 429]);
    expect(seen).toEqual([]);
    expect(await counted(ip)).toBe(MAX);
  });

  it("nobody waits longer than the limiter allows", async () => {
    const ip = visitorIp();
    await missed(ip, MAX - 1);
    const limiter = new RateLimiter(env.deps.db, env.config.hashKey, 200);
    const first = slow(limiter, ip);
    await first.running;
    expect(await Promise.all([quick(limiter, ip), quick(limiter, ip)])).toEqual([429, 429]);
    first.finish(true);
    expect(await first.answer).toBe("slow");
    // The ones that gave up left nothing behind.
    expect(await quick(limiter, ip)).toBe("quick");
    expect(await counted(ip)).toBe(MAX - 1);
  });

  it("an address with no tries left is refused at once", async () => {
    const ip = visitorIp();
    await missed(ip, MAX);
    const limiter = new RateLimiter(env.deps.db, env.config.hashKey, 60_000);
    expect(await Promise.all(Array.from({ length: 50 }, () => quick(limiter, ip)))).toEqual(Array(50).fill(429));
  });
});
