import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { messageFor } from "@/src/shell/api";
import { useSession } from "@/src/shell/Shell";
import { useFinish } from "../finish";
import type { Step } from "../model";
import { useOnboarding } from "../Onboarding";
import type { SaveDeps } from "../save";

/**
 * Save-then-move for a step, with one plain-English error line when the save fails. The steps need
 * an account: if the session ends (signed out elsewhere, expired), the person goes back to Welcome.
 */
export function useStep(step: Step, next: "/diet" | "/night" | "/asks" | null) {
  const router = useRouter();
  const finish = useFinish();
  const session = useSession();
  const { update, saveDeps } = useOnboarding();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (session.status === "signedOut") {
      if (router.canDismiss()) router.dismissAll();
      router.replace("/welcome");
    }
  }, [router, session.status]);

  /** True when the step saved and moved on. */
  const go = async (save: (d: SaveDeps) => Promise<void>, opts: { skipped?: boolean } = {}): Promise<boolean> => {
    if (busy || !saveDeps) return false;
    setBusy(true);
    setError(null);
    try {
      await save(saveDeps);
      if (opts.skipped) update((d) => ({ skipped: d.skipped.includes(step) ? d.skipped : [...d.skipped, step] }));
      if (next) router.push(next);
      else await finish();
      return true;
    } catch (e) {
      setError(messageFor(e));
      return false;
    } finally {
      setBusy(false);
    }
  };

  return { busy, error, setError, go, skipAll: () => finish(step), back: () => (router.canGoBack() ? router.back() : undefined) };
}
