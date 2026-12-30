import { accountKeys } from "@/src/shell/prefs";
import type { Kv } from "@/src/shell/kv";

/**
 * The sign-up pages after the name, in order, each with the word kept on the phone for it. The food and limits page is
 * kept as "limits": what the phone stores never names food needs.
 */
export const STEP_PAGES = { taste: "/taste", limits: "/needs", moved: "/moved" } as const;
export type SignUpStep = keyof typeof STEP_PAGES;

/** The page this account's sign-up was last on, kept with its answers on this phone; the taste pick when none is noted. */
export async function readStep(kv: Kv, userId: string): Promise<SignUpStep> {
  try {
    const step = (JSON.parse((await kv.get(accountKeys.onboardingDraft(userId))) ?? "{}") as { step?: unknown }).step;
    return step === "limits" || step === "moved" ? step : "taste";
  } catch {
    return "taste";
  }
}
