/**
 * One paid step outside the finder (speech to text, a Take draft, a submission read): book the
 * person's month (when there is a person) and the company breakers first, all or nothing; run the
 * step; settle both with the real cost. If the step fails after money may have been spent, the
 * estimate is kept as the cost: the caps can over-count, never under-count.
 */
import { totalUsd, type Meter, type SpendLine } from "./agents";
import type { AskRuntime } from "./runtime";

export type PaidResult<T> = { ok: true; value: T } | { ok: false; why: "month" | "breaker" };

export async function paidStep<T>(
  rt: AskRuntime,
  userId: string | null,
  meter: Meter,
  estimate: SpendLine[],
  run: () => Promise<{ value: T; actual: SpendLine[] }>,
): Promise<PaidResult<T>> {
  const hold = userId ? await rt.usage.reserveSpend(userId, meter, totalUsd(estimate), rt.limits.monthlySpendUsd) : null;
  if (userId && !hold) return { ok: false, why: "month" };
  const booked = await rt.budget.reserve(estimate).catch(async (e: unknown) => {
    if (hold) await rt.usage.settleSpend(hold, 0);
    throw e;
  });
  if (!booked) {
    if (hold) await rt.usage.settleSpend(hold, 0);
    return { ok: false, why: "breaker" };
  }
  let actual: SpendLine[] = estimate;
  try {
    const r = await run();
    actual = r.actual;
    return { ok: true, value: r.value };
  } finally {
    await rt.budget.settle(booked, actual);
    if (hold) await rt.usage.settleSpend(hold, totalUsd(actual));
  }
}
