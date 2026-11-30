import { useRouter } from "expo-router";
import { useCallback } from "react";
import { useShell } from "@/src/shell/Shell";
import { STEPS, type Step } from "./model";
import { useOnboarding } from "./Onboarding";

/** Ends onboarding: tracks it, clears the pending flag and the draft, and opens Tonight. */
export function useFinish() {
  const router = useRouter();
  const { prefs, analytics } = useShell();
  const { draft, reset, startedAt } = useOnboarding();
  return useCallback(
    async (skipFrom?: Step) => {
      const skipped = new Set(draft.skipped);
      if (skipFrom) for (const s of STEPS.slice(STEPS.indexOf(skipFrom))) skipped.add(s);
      analytics.track("onboarding_completed", { steps_skipped: skipped.size });
      if (typeof __DEV__ !== "undefined" && __DEV__) console.info(`Onboarding took ${Math.round((Date.now() - startedAt) / 1000)} s`);
      await prefs.setOnboardingPending(null);
      await prefs.markFirstOpenSeen();
      await reset();
      // Leave nothing of sign-in or onboarding behind the Tonight tab.
      if (router.canDismiss()) router.dismissAll();
      router.replace("/tonight");
    },
    [analytics, draft.skipped, prefs, reset, router, startedAt],
  );
}
