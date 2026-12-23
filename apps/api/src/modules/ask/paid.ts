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
  // A settle that fails leaves its estimate booked, never less. It is logged, and never hides the first error.
  const lost: unknown[] = [];
  const note = (e: unknown) => {
    lost.push(e);
    rt.log.error("spend not settled", { error: e instanceof Error ? e.message.slice(0, 200) : "unknown" });
  };
  const booked = await rt.budget.reserve(estimate).catch(async (e: unknown) => {
    if (hold) await rt.usage.settleSpend(hold, 0).catch(note);
    throw e;
  });
  if (!booked) {
    if (hold) await rt.usage.settleSpend(hold, 0).catch(note);
    return { ok: false, why: "breaker" };
  }
  let actual: SpendLine[] = estimate;
  let failed: { error: unknown } | undefined;
  let value: T | undefined;
  try {
    ({ value, actual } = await run());
  } catch (error) {
    failed = { error };
  }
  // Both are settled even if one fails.
  await rt.budget.settle(booked, actual).catch(note);
  if (hold) await rt.usage.settleSpend(hold, totalUsd(actual)).catch(note);
  // The step's own error comes first: it is why the call failed.
  if (failed) throw failed.error;
  if (lost.length) throw lost[0];
  return { ok: true, value: value as T };
}
