import { describe, expect, it } from "vitest";
import { ApiCallError, createClient } from "../../packages/contracts/src/client";

function clientFor(status: number, body: unknown) {
  return createClient({
    baseUrl: "http://x.test",
    fetch: (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch,
  });
}

describe("typed client keeps the error issues (plmn03-fix1 finding 7)", () => {
  it("a 409 with livePlanId in issues reaches the app", async () => {
    const c = clientFor(409, {
      error: { code: "conflict", message: "Already repeated.", issues: [{ path: "livePlanId", message: "abc" }] },
    });
    const err = await c.call("repeatDraft", { params: { planId: "p1" } }).catch((e) => e);
    expect(err).toBeInstanceOf(ApiCallError);
    expect((err as ApiCallError).status).toBe(409);
    expect((err as ApiCallError).issues).toEqual([{ path: "livePlanId", message: "abc" }]);
  });

  it("an error with no issues leaves the field undefined", async () => {
    const c = clientFor(409, { error: { code: "conflict", message: "Nope." } });
    const err = await c.call("repeatDraft", { params: { planId: "p1" } }).catch((e) => e);
    expect((err as ApiCallError).issues).toBeUndefined();
  });
});
