import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiCallError } from "@tonightly/contracts";
import { memoryKv } from "@/src/shell/kv.web";
import { HOME_SAFE_REFUSED_TEXT, homeSafeRefusal, outcomeOfError, refusalOf, refusedText, retryHomeSafe, startHomeSafeRetries, stopHomeSafeRetries, tellCrew, tellCrewOutcome } from "../data/homeSafeTell";
import { loadHomeSafe, nightKeys, saveHomeSafe } from "../data/store";

const A = "aaaaaaaa-0000-4000-8000-000000000001";
const PLAN = "bbbbbbbb-0000-4000-8000-000000000001";
const waiting = { on: true, at: 1, homeAt: Date.now(), snoozedAt: null, told: false };

/** An api whose route answers with `fail` (or succeeds), counting every call. */
function api(fail: () => unknown) {
  const calls = { n: 0 };
  const client = {
    call: async () => {
      calls.n++;
      const e = fail();
      if (e) throw e;
      return {};
    },
  } as never;
  return { client, calls };
}
const status = (code: number) => new ApiCallError(code, code === 409 ? "conflict" : code === 403 ? "forbidden" : "not_found", "refused");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

afterEach(() => stopHomeSafeRetries());

describe("I'm home safe: the route's own refusals", () => {
  it("409 says the plan isn't on right now, and is not retried", async () => {
    const kv = memoryKv();
    await saveHomeSafe(kv, A, PLAN, waiting);
    const { client, calls } = api(() => status(409));
    expect(await tellCrewOutcome(client, kv, A, PLAN)).toBe("not-on");
    expect(refusedText("not-on")).toBe("This plan isn't on right now.");
    expect(homeSafeRefusal(A, PLAN)).toBe("not-on");
    // The one-minute retries and a new account check leave it alone.
    expect(await retryHomeSafe(client, kv, A)).toBe(true);
    expect(await retryHomeSafe(client, kv, A)).toBe(true);
    expect(calls.n).toBe(1);
    expect((await loadHomeSafe(kv, A, PLAN)).told).toBe(false); // the crew was not told, so never shown as told
  });

  it.each([403, 404])("%i says the person is no longer on the plan, and is not retried", async (code) => {
    const kv = memoryKv();
    await saveHomeSafe(kv, A, PLAN, waiting);
    const { client, calls } = api(() => status(code));
    expect(await tellCrewOutcome(client, kv, A, PLAN)).toBe("left");
    expect(refusedText("left")).toBe("You're no longer on this plan.");
    expect(homeSafeRefusal(A, PLAN)).toBe("left");
    expect(await retryHomeSafe(client, kv, A)).toBe(true);
    expect(calls.n).toBe(1);
    expect((await loadHomeSafe(kv, A, PLAN)).told).toBe(false);
  });

  it("the timer never starts for a refused plan, so no minute-by-minute retry follows", async () => {
    const kv = memoryKv();
    await saveHomeSafe(kv, A, PLAN, waiting);
    const { client, calls } = api(() => status(409));
    startHomeSafeRetries(client, kv, A, () => true, 5);
    await sleep(60); // many 5 ms ticks would have passed
    expect(calls.n).toBe(1);
    expect(homeSafeRefusal(A, PLAN)).toBe("not-on");
  });

  it("the 409 words never say 'called off': the plan may have been opened again or have expired", () => {
    // The route answers 409 for any plan that isn't decided, and the status does not say which.
    const text = refusedText(outcomeOfError(status(409)))!;
    expect(text.toLowerCase()).not.toContain("called off");
    expect(text.toLowerCase()).not.toContain("cancel");
    expect(text).toBe(HOME_SAFE_REFUSED_TEXT["not-on"]);
    expect(refusalOf("not-on")).toBe("not-on");
    expect(refusalOf("left")).toBe("left");
    expect(refusalOf("waiting")).toBeNull();
    expect(refusalOf("told")).toBeNull();
  });

  it("asking again after a refusal is one route call, and a second refusal starts no retry", async () => {
    const kv = memoryKv();
    await saveHomeSafe(kv, A, PLAN, waiting);
    const { client, calls } = api(() => status(409));
    expect(await tellCrewOutcome(client, kv, A, PLAN)).toBe("not-on");
    expect(await tellCrewOutcome(client, kv, A, PLAN)).toBe("not-on"); // the "Check again" tap
    expect(calls.n).toBe(2);
    expect(await retryHomeSafe(client, kv, A)).toBe(true); // background retries still leave it alone
    expect(calls.n).toBe(2);
    expect(homeSafeRefusal(A, PLAN)).toBe("not-on");
  });

  it("asking again with no connection forgets the refusal, so the plan waits for a connection and retries", async () => {
    const kv = memoryKv();
    await saveHomeSafe(kv, A, PLAN, waiting);
    await kv.set(nightKeys.index(A), JSON.stringify([PLAN]));
    let answer: "refuse" | "offline" | "ok" = "refuse";
    const { client, calls } = api(() => (answer === "refuse" ? status(409) : answer === "offline" ? new ApiCallError(0, "network", "offline") : null));
    expect(await tellCrewOutcome(client, kv, A, PLAN)).toBe("not-on");
    answer = "offline";
    expect(await tellCrewOutcome(client, kv, A, PLAN)).toBe("waiting");
    expect(homeSafeRefusal(A, PLAN)).toBeNull();
    expect(await retryHomeSafe(client, kv, A)).toBe(false); // it is waiting again, so it is retried
    expect(calls.n).toBe(3);
    answer = "ok";
    expect(await retryHomeSafe(client, kv, A)).toBe(true);
    expect((await loadHomeSafe(kv, A, PLAN)).told).toBe(true);
  });

  it("a tap on the button asks again (the person may have rejoined) and clears the refusal when it works", async () => {
    const kv = memoryKv();
    await saveHomeSafe(kv, A, PLAN, waiting);
    let refuse = true;
    const { client, calls } = api(() => (refuse ? status(403) : null));
    expect(await tellCrewOutcome(client, kv, A, PLAN)).toBe("left");
    refuse = false;
    expect(await tellCrew(client, kv, A, PLAN)).toBe(true);
    expect(calls.n).toBe(2);
    expect(homeSafeRefusal(A, PLAN)).toBeNull();
    expect((await loadHomeSafe(kv, A, PLAN)).told).toBe(true);
  });

  it("tellCrew stays a yes/no: false for a refusal", async () => {
    const kv = memoryKv();
    await saveHomeSafe(kv, A, PLAN, waiting);
    expect(await tellCrew(api(() => status(409)).client, kv, A, PLAN)).toBe(false);
  });

  it("the two refusals have their own words, different from each other and from 'couldn't reach'", () => {
    expect(HOME_SAFE_REFUSED_TEXT["not-on"]).not.toBe(HOME_SAFE_REFUSED_TEXT.left);
    expect(refusedText("waiting")).toBeNull();
    expect(refusedText("told")).toBeNull();
    for (const t of Object.values(HOME_SAFE_REFUSED_TEXT)) expect(t.toLowerCase()).not.toContain("reach");
  });
});

describe("I'm home safe: no connection still retries", () => {
  it("a network error is 'waiting' and is tried again", async () => {
    const kv = memoryKv();
    await saveHomeSafe(kv, A, PLAN, waiting);
    let online = false;
    const { client, calls } = api(() => (online ? null : new ApiCallError(0, "network", "network error")));
    expect(await tellCrewOutcome(client, kv, A, PLAN)).toBe("waiting");
    expect(homeSafeRefusal(A, PLAN)).toBeNull();
    expect(await retryHomeSafe(client, kv, A)).toBe(false);
    expect(calls.n).toBe(2);
    online = true;
    expect(await retryHomeSafe(client, kv, A)).toBe(true);
    expect((await loadHomeSafe(kv, A, PLAN)).told).toBe(true);
  });

  it("the timer keeps trying on a network error until it gets through", async () => {
    const kv = memoryKv();
    await saveHomeSafe(kv, A, PLAN, waiting);
    let online = false;
    const { client, calls } = api(() => (online ? null : new ApiCallError(0, "network", "offline")));
    startHomeSafeRetries(client, kv, A, () => true, 5);
    await sleep(40);
    expect(calls.n).toBeGreaterThan(2);
    online = true;
    const end = Date.now() + 1000;
    while (!(await loadHomeSafe(kv, A, PLAN)).told && Date.now() < end) await sleep(5);
    expect((await loadHomeSafe(kv, A, PLAN)).told).toBe(true);
  });

  it("server trouble, a busy server and a plain Error are not refusals: they retry", () => {
    expect(outcomeOfError(new ApiCallError(500, "internal", "x"))).toBe("waiting");
    expect(outcomeOfError(new ApiCallError(429, "rate_limited", "x"))).toBe("waiting");
    expect(outcomeOfError(new ApiCallError(401, "unauthorised", "x"))).toBe("waiting");
    expect(outcomeOfError(new Error("offline"))).toBe("waiting");
    expect(outcomeOfError(undefined)).toBe("waiting");
    expect(outcomeOfError(null)).toBe("waiting");
  });

  it("one refused plan does not stop another plan from retrying", async () => {
    const kv = memoryKv();
    const PLAN2 = "bbbbbbbb-0000-4000-8000-000000000002";
    await saveHomeSafe(kv, A, PLAN, waiting);
    await saveHomeSafe(kv, A, PLAN2, waiting);
    await kv.set(nightKeys.index(A), JSON.stringify([PLAN, PLAN2]));
    const client = { call: async (_n: string, o: { params: { planId: string } }) => { throw o.params.planId === PLAN ? status(409) : new ApiCallError(0, "network", "offline"); } } as never;
    // PLAN is refused, PLAN2 can't be reached, so something is still waiting.
    expect(await retryHomeSafe(client, kv, A)).toBe(false);
    expect(homeSafeRefusal(A, PLAN)).toBe("not-on");
    expect(homeSafeRefusal(A, PLAN2)).toBeNull();
  });
});

describe("I'm home safe: a call that never answers", () => {
  /** Each call waits until the test answers it. */
  function stuckApi() {
    const calls: Array<{ ok: () => void; fail: (e: unknown) => void }> = [];
    return { calls, client: { call: () => new Promise((ok, fail) => calls.push({ ok: () => ok({}), fail })) } as never };
  }
  const settle = () => vi.advanceTimersByTimeAsync(0);
  async function stuck() {
    vi.useFakeTimers();
    const kv = memoryKv();
    await saveHomeSafe(kv, A, PLAN, waiting);
    return { kv, ...stuckApi() };
  }
  afterEach(() => vi.useRealTimers());

  it("ends as 'waiting' after 30 seconds, and the next tap sends a new one", async () => {
    const { kv, client, calls } = await stuck();
    let first: string | null = null;
    void tellCrewOutcome(client, kv, A, PLAN).then((o) => (first = o));
    await vi.advanceTimersByTimeAsync(29_000);
    expect(first).toBeNull();
    void tellCrewOutcome(client, kv, A, PLAN); // a second tap meanwhile is the same try
    await settle();
    expect(calls).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(first).toBe("waiting");
    const second = tellCrewOutcome(client, kv, A, PLAN);
    await settle();
    expect(calls).toHaveLength(2);
    calls[1]!.ok();
    expect(await second).toBe("told");
    expect((await loadHomeSafe(kv, A, PLAN)).told).toBe(true);
  });

  it("the retries send a new one too", async () => {
    const { kv, client, calls } = await stuck();
    startHomeSafeRetries(client, kv, A, () => true);
    await vi.advanceTimersByTimeAsync(30_000 + 60_000);
    expect(calls).toHaveLength(2);
    calls[1]!.ok();
    await settle();
    expect((await loadHomeSafe(kv, A, PLAN)).told).toBe(true);
  });

  it("a late yes still counts, and a newer try that fails does not take it back", async () => {
    const { kv, client, calls } = await stuck();
    void tellCrewOutcome(client, kv, A, PLAN);
    await vi.advanceTimersByTimeAsync(30_000);
    const second = tellCrewOutcome(client, kv, A, PLAN);
    await settle();
    calls[0]!.ok();
    await settle();
    expect((await loadHomeSafe(kv, A, PLAN)).told).toBe(true);
    calls[1]!.fail(new ApiCallError(0, "network", "offline"));
    expect(await second).toBe("told");
  });

  it("a late no says nothing about a newer try", async () => {
    const { kv, client, calls } = await stuck();
    void tellCrewOutcome(client, kv, A, PLAN);
    await vi.advanceTimersByTimeAsync(30_000);
    void tellCrewOutcome(client, kv, A, PLAN);
    await settle();
    calls[0]!.fail(status(403));
    await settle();
    expect(homeSafeRefusal(A, PLAN)).toBeNull();
  });
});
