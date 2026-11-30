import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { messageFor } from "@/src/shell/api";
import { useSession } from "@/src/shell/Shell";
import { useFinish } from "../finish";
import type { Step } from "../model";
import { useOnboarding } from "../Onboarding";
import type { SaveDeps } from "../save";

/** The steps need an account: if the session ends (signed out elsewhere, expired), back to Welcome. */
export function useSignedInGuard() {
  const router = useRouter();
  const status = useSession().status;
  useEffect(() => {
    if (status === "signedOut") {
      if (router.canDismiss()) router.dismissAll();
      router.replace("/welcome");
    }
  }, [router, status]);
}

/** Save-then-move for a step, with one plain-English error line when the save fails. */
export function useStep(step: Step, next: "/diet" | "/night" | "/asks" | null) {
  const router = useRouter();
  const finish = useFinish();
  const { update, saveDeps } = useOnboarding();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // State lags a render behind; the ref stops a fast double tap from saving or moving twice.
  const inFlight = useRef(false);
  useSignedInGuard();

  /** True when the step saved and moved on. */
  const go = async (save: (d: SaveDeps) => Promise<void>, opts: { skipped?: boolean } = {}): Promise<boolean> => {
    if (inFlight.current || !saveDeps) return false;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      await save(saveDeps);
      update((d) => ({
        done: d.done.includes(step) ? d.done : [...d.done, step],
        ...(opts.skipped ? { skipped: d.skipped.includes(step) ? d.skipped : [...d.skipped, step] } : {}),
      }));
      if (next) router.push(next);
      else await finish();
      return true;
    } catch (e) {
      setError(messageFor(e));
      return false;
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  const skipAll = () => {
    if (inFlight.current) return;
    inFlight.current = true;
    void finish(step).finally(() => {
      inFlight.current = false;
    });
  };

  // A step resumed after a restart is alone in the stack: no Back arrow that would do nothing.
  return { busy, error, setError, go, skipAll, back: router.canGoBack() ? () => router.back() : undefined };
}
