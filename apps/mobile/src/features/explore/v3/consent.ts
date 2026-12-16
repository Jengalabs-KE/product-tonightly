// Recording the person's yes to C-LOC when they tap Allow on the v3 location screen (pb3d). The words on that screen are
// the exact C-LOC words (shell/consents.ts, docs/legal/07), because the version recorded is the one that was shown.
import { useCallback, useSyncExternalStore } from "react";
import { answerConsent } from "@/src/shell/consent";
import { C_LOC } from "@/src/shell/consents";
import { PLATFORM } from "@/src/shell/config";
import { useShellIfAny } from "@/src/shell/Shell";

/**
 * Returns `record()`: saves a yes to C-LOC for the signed-in person and says whether it is safe to ask the phone now.
 * Signed out there is no account to record on: it returns true and nothing is recorded (as before pb3d).
 * A save that fails returns false: the phone is not asked, and the screen says so.
 */
const noSubscribe = () => () => undefined;
const noState = () => null;

export function useRecordLocationYes(): () => Promise<boolean> {
  // The v3 Explore also runs with no shell (fixtures): then there is no account and nothing to record.
  const shell = useShellIfAny();
  const state = useSyncExternalStore(shell ? shell.session.subscribe : noSubscribe, shell ? shell.session.getState : noState, shell ? shell.session.getState : noState);
  const signedIn = !!shell && !!state && state.status === "signedIn";
  const api = shell?.api;
  const analytics = shell?.analytics;
  return useCallback(async () => {
    if (!signedIn || !api || !analytics) return true;
    try {
      await answerConsent({ api, analytics, surface: `${PLATFORM}.explore` }, C_LOC, true);
      return true;
    } catch {
      return false;
    }
  }, [analytics, api, signedIn]);
}
