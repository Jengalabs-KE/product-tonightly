/**
 * A settle error in paidStep never hides the step's own error. Stand-in hosts only: no network, no key.
 */
import { describe, expect, it } from "vitest";
import { paidStep } from "../paid";
import type { AskRuntime } from "../runtime";


describe("a settle error never hides the step's own error", () => {
  const estimate = [{ service: "tier_s" as const, usd: 0.01 }];
  function fake(fails: { breaker?: boolean; month?: boolean }) {
    const settled: string[] = [];
    const logged: unknown[] = [];
    const rt = {
      limits: { monthlySpendUsd: 1 },
      log: { error: (...a: unknown[]) => logged.push(a) },
      usage: {
        reserveSpend: async () => ({}),
        settleSpend: async () => {
          settled.push("month");
          if (fails.month) throw new Error("month settle broke");
        },
      },
      budget: {
        reserve: async () => ({}),
        settle: async () => {
          settled.push("breaker");
          if (fails.breaker) throw new Error("breaker settle broke");
        },
      },
    } as unknown as AskRuntime;
    return { rt, settled, logged };
  }
  const failing = async () => {
    throw new Error("the host said no");
  };

  it("shows the step's error when the breaker settle fails too, and still settles the month", async () => {
    const f = fake({ breaker: true });
    await expect(paidStep(f.rt, "u", "asks", estimate, failing)).rejects.toThrow("the host said no");
    expect(f.settled).toEqual(["breaker", "month"]);
    expect(JSON.stringify(f.logged)).toContain("breaker settle broke");
  });

  it("shows the step's error when the month settle fails too", async () => {
    const f = fake({ month: true });
    await expect(paidStep(f.rt, "u", "asks", estimate, failing)).rejects.toThrow("the host said no");
  });

  it("still fails with the settle error when the step itself worked", async () => {
    const f = fake({ month: true });
    await expect(paidStep(f.rt, "u", "asks", estimate, async () => ({ value: 1, actual: estimate }))).rejects.toThrow("month settle broke");
  });
});
