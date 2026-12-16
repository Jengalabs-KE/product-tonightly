// Recording the person's yes to C-LOC when they tap Allow on the v3 location screen (pb3d). The words on that screen are
// the exact C-LOC words (shell/consents.ts, docs/legal/07), because the version recorded is the one that was shown.
import { useCallback } from "react";
import { answerConsent } from "@/src/shell/consent";
import { C_LOC } from "@/src/shell/consents";
import { PLATFORM } from "@/src/shell/config";
import { useSession, useShell } from "@/src/shell/Shell";

/**
 * Returns `record()`: saves a yes to C-LOC for the signed-in person and says whether it is safe to ask the phone now.
 * Signed out there is no account to record on: it returns true and nothing is recorded (as before pb3d).
 * A save that fails returns false: the phone is not asked, and the screen says so.
 */
export function useRecordLocationYes(): () => Promise<boolean> {
  const { api, analytics } = useShell();
  const session = useSession();
  const signedIn = session.status === "signedIn";
  return useCallback(async () => {
    if (!signedIn) return true;
    try {
      await answerConsent({ api, analytics, surface: `${PLATFORM}.explore` }, C_LOC, true);
      return true;
    } catch {
      return false;
    }
  }, [analytics, api, signedIn]);
}
