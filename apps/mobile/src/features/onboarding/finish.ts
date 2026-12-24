import { useRouter } from "expo-router";
import { useCallback } from "react";
import { readKeptLink } from "@/src/features/explore/saveLink/kept";
import { useShell } from "@/src/shell/Shell";
import { useOnboarding } from "./Onboarding";

/** Ends sign-up: tracks it, clears the pending flag and the draft, and opens Tonight. */
export function useFinish() {
  const router = useRouter();
  const { prefs, analytics, kv } = useShell();
  const { reset, startedAt } = useOnboarding();
  return useCallback(
    async (opts: { skipped?: number } = {}) => {
      analytics.track("onboarding_completed", { steps_skipped: opts.skipped ?? 0 });
      if (typeof __DEV__ !== "undefined" && __DEV__) console.info(`Sign-up took ${Math.round((Date.now() - startedAt) / 1000)} s`);
      await prefs.setOnboardingPending(null);
      await prefs.markFirstOpenSeen();
      await reset();
      // Back to the Tonight tab already in the history (signed in from Me), or replace with it.
      router.dismissTo("/tonight");
      // Sign-up started from Save from a link: on to it, with the link and place still there.
      if (await readKeptLink(kv)) router.push("/save-link" as never);
    },
    [analytics, kv, prefs, reset, router, startedAt],
  );
}
