// "Home safe?" to the crew (T42): the route's shape. Nothing is sent but the Plan id in the path, and
// nothing comes back that could say where anyone is.
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { HOME_SAFE_ASK_EVERY_MIN, NightAskResult, NightView, routes } from "../src/index";

const PLAN = "44444444-4444-4444-8444-444444444444";

/** Every key anywhere in a zod object schema, nested objects and arrays included. */
function keysOf(s: z.ZodType): string[] {
  const def = (s as unknown as { def: { type: string; shape?: Record<string, z.ZodType>; element?: z.ZodType; innerType?: z.ZodType } }).def;
  if (def.type === "object") return Object.entries(def.shape!).flatMap(([k, v]) => [k, ...keysOf(v)]);
  if (def.type === "array") return keysOf(def.element!);
  if (def.type === "nullable" || def.type === "optional") return keysOf(def.innerType!);
  return [];
}

const view = { planId: PLAN, here: [], homeSafe: [], went: { yes: 0, no: 0 }, me: { hereAt: null, homeSafeAt: null, went: null } };

describe("the 'Home safe?' ask route", () => {
  it("is a POST on the Plan's night, for signed-in users, with no body and no query", () => {
    const def = routes.nightAskHomeSafe;
    expect(def).toMatchObject({ method: "POST", path: "/plans/:planId/night/ask-home-safe", access: "member", limit: "write", status: 200 });
    expect("body" in def).toBe(false);
    expect("query" in def).toBe(false);
    expect(Object.keys(def.params.shape)).toEqual(["planId"]);
  });

  it("the limit is one ask per Plan per 30 minutes", () => {
    expect(HOME_SAFE_ASK_EVERY_MIN).toBe(30);
  });

  it("no location is sent or stored: neither the answer nor the night view has any place field", () => {
    const keys = [...keysOf(NightAskResult), ...keysOf(NightView)];
    expect(keys).toContain("outcome");
    expect(keys).toContain("ask");
    for (const k of keys) expect(k, k).not.toMatch(/lat|lng|lon|location|address|geo|coord|place|where|pin/i);
  });

  it("says why nothing was sent: too soon, or nobody left to ask", () => {
    expect(NightAskResult.shape.outcome.options).toEqual(["sent", "too_soon", "nobody_to_ask"]);
    const r = NightAskResult.parse({ outcome: "too_soon", asked: 0, night: { ...view, ask: { lastAt: "2026-12-05T22:10:00.000Z", nextAt: "2026-12-05T22:40:00.000Z" } } });
    expect(r.night.ask?.nextAt).toBe("2026-12-05T22:40:00.000Z");
    expect(() => NightAskResult.parse({ outcome: "maybe", asked: 0, night: view })).toThrow();
  });

  it("an older night view without `ask` still reads", () => {
    expect(NightView.parse(view).ask).toBeUndefined();
    expect(NightView.parse({ ...view, ask: null }).ask).toBeNull();
  });
});
