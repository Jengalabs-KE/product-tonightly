/**
 * Every route in the contract has a handler, every handler has a route, and every route is called
 * by at least one test through the typed client (which checks each response against the contract).
 */
import { routes, type RouteName } from "@tonightly/contracts";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { allHandlers } from "../src/app";

function testFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? testFiles(p) : p.endsWith(".test.ts") && !p.endsWith("coverage.test.ts") ? [p] : [];
  });
}

describe("contract coverage", () => {
  const names = Object.keys(routes) as RouteName[];

  it("every route has a handler and every handler a route", () => {
    expect(Object.keys(allHandlers).sort()).toEqual([...names].sort());
  });

  it("no two routes share a method and path", () => {
    const keys = names.map((n) => `${routes[n].method} ${routes[n].path}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("every route is called by a test", () => {
    const src = testFiles(join(__dirname)).map((f) => readFileSync(f, "utf8")).join("\n");
    const called = new Set([...src.matchAll(/call\("([A-Za-z]+)"/g), ...src.matchAll(/\["([A-Za-z]+)", \{/g)].map((m) => m[1]!));
    const missing = names.filter((n) => !called.has(n));
    expect(missing).toEqual([]);
  });
});
