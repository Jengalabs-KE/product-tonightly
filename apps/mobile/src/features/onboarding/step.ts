import { accountKeys } from "@/src/shell/prefs";
import type { Kv } from "@/src/shell/kv";

/** The sign-up pages after the name, in order. */
export type SignUpStep = "taste" | "needs" | "moved";

/** The page this account's sign-up was last on, kept with its answers on this phone; the taste pick when none is noted. */
export async function readStep(kv: Kv, userId: string): Promise<SignUpStep> {
  try {
    const step = (JSON.parse((await kv.get(accountKeys.onboardingDraft(userId))) ?? "{}") as { step?: unknown }).step;
    return step === "needs" || step === "moved" ? step : "taste";
  } catch {
    return "taste";
  }
}
