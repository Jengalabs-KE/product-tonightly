import { useRouter } from "expo-router";
import { useState } from "react";
import { messageFor } from "@/src/shell/api";
import { useFinish } from "../finish";
import type { Step } from "../model";
import { useOnboarding } from "../Onboarding";

/** Save-then-move for a step, with one plain-English error line when the save fails. */
export function useStep(step: Step, next: "/diet" | "/night" | "/asks" | null) {
  const router = useRouter();
  const finish = useFinish();
  const { update } = useOnboarding();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const go = async (save: () => Promise<void>, opts: { skipped?: boolean } = {}) => {
    setBusy(true);
    setError(null);
    try {
      await save();
      if (opts.skipped) update((d) => ({ skipped: d.skipped.includes(step) ? d.skipped : [...d.skipped, step] }));
      if (next) router.push(next);
      else await finish();
    } catch (e) {
      setError(messageFor(e));
    } finally {
      setBusy(false);
    }
  };

  return { busy, error, go, skipAll: () => finish(step), back: () => (router.canGoBack() ? router.back() : undefined) };
}
