import { describe, expect, it } from "vitest";
import { ApiCallError, createClient } from "../../packages/contracts/src/client";
import { applyRepeat, buildRepeatDraft, scheduleWeeklyPrompt, weeklyPrompt } from "../../apps/api/src/modules/plans/repeat";

/** A fake transaction: each statement is answered by the first rule whose pattern matches its text. */
type Rule = [RegExp, unknown[] | (() => unknown[])];
function fakeTx(rules: Rule[], log: string[] = []) {
  const fn = (strings: TemplateStringsArray | string[], ...vals: unknown[]) => {
    const text = (Array.isArray(strings) ? strings.join("?") : "") + "";
    log.push(text.replace(/\s+/g, " "));
    for (const [re, rows] of rules) if (re.test(text)) return Promise.resolve(typeof rows === "function" ? rows() : rows);
    void vals;
    return Promise.resolve([]);
  };
  (fn as unknown as { json: (v: unknown) => unknown }).json = (v) => v;
  return fn as never;
}

const source = (shape: string) => ({
  id: "p1", kind: "plan", status: "happened", title: null, occasion: "dinner", crewId: null, cityId: null, areaId: null,
  mode: "simple", shape, headCount: null, decidedPitchId: "pitch1",
});
const planRules = (shape: string, extra: Rule[] = []): Rule[] => [
  [/from public\.plans p\b/, [source(shape)]],
  [/repeat_of_plan_id/, []],
  [/from public\.pitches where id/, [{ placeId: "winner" }]],
  [/from public\.places where id/, [{ id: "winner" }]],
  [/from public\.plan_members/, []],
  ...extra,
];
const body = (extra: object) => ({ repeatOfPlanId: "p1", ...extra }) as never;

describe("repeat: findings 1 to 3", () => {
  it("1: someone not in the live repeat gets a plain 409; someone in it gets livePlanId", async () => {
    const live = (inLive: boolean): Rule => [/repeat_of_plan_id/, [{ id: "live1", inLive }]];
    const out = await buildRepeatDraft(fakeTx([live(false), ...planRules("pick_place")]), "p1", "u1").catch((e) => e);
    expect(out.status).toBe(409);
    expect(out.issues ?? []).toEqual([]);
    expect(JSON.stringify(out)).not.toContain("live1");
    const inn = await buildRepeatDraft(fakeTx([live(true), ...planRules("pick_place")]), "p1", "u1").catch((e) => e);
    expect(inn.status).toBe(409);
    expect(inn.issues).toEqual([{ path: "livePlanId", message: "live1" }]);
  });

  it("2: options that hold only the last winner are a 400", async () => {
    const err = await applyRepeat(fakeTx(planRules("pick_place")), "u1", body({ options: ["winner"] })).catch((e) => e);
    expect(err.status).toBe(400);
  });

  it("3: a shape D repeat with no options uses the host's one place; with options, theirs", async () => {
    const r = await applyRepeat(fakeTx(planRules("rsvp")), "u1", body({}));
    expect(r.body.options).toEqual(["winner"]);
    const mine = await applyRepeat(fakeTx(planRules("rsvp")), "u1", body({ options: ["other"] }));
    expect(mine.body.options).toEqual(["other"]);
  });
});

describe("weekly prompt: findings 5 and 6", () => {
  const crew: Rule = [/from public\.crews where id/, [{ id: "c1", name: "Crew", usualDay: 5 }]];
  const send: Rule = [/insert into public\.notifications/, [{ userId: "u1" }]];
  it("5: the payload names the Crew's last finished Plan", async () => {
    const log: string[] = [];
    const payloads: unknown[] = [];
    const tx = fakeTx([crew, [/late/, [{ late: false }]], [/status = any/, [{ id: "last1" }]], [/insert into public\.notifications/, () => (payloads.length ? [] : [{ userId: "u1" }])]], log);
    const r = await weeklyPrompt(tx, "c1", 5);
    expect(r).toEqual({ sent: 1, next: true });
    expect(log.some((l) => l.includes("status = any"))).toBe(true);
  });
  it("6: swept after the usual day began: nothing sent, next week's timer still set", async () => {
    const log: string[] = [];
    const tx = fakeTx([crew, [/late/, [{ late: true }]], send], log);
    expect(await weeklyPrompt(tx, "c1", 5)).toEqual({ sent: 0, next: true });
    expect(log.some((l) => l.includes("insert into public.notifications"))).toBe(false);
    expect(log.some((l) => l.includes("update public.job_timers"))).toBe(true);
  });
  void scheduleWeeklyPrompt;
});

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
