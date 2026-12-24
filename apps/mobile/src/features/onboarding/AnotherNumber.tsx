import { useCallback, useEffect, useState, type RefObject } from "react";
import { keepReturn, readReturn } from "@/src/shell/arrival";
import { useShell } from "@/src/shell/Shell";
import { Button, Text } from "../me/kit";
import { ALL_MOVED } from "./moveIn";
import { useOnboarding } from "./Onboarding";
import { readPhoneSaves } from "./phoneKept";
import { readPhonePlans } from "./phonePlans";

/**
 * Out of a step without finishing it, as on the web: signed out (the step's guard goes to Welcome), and nothing is
 * left for the next person. Shares the step's `busy` and `inFlightRef`, so the two never run at once.
 */
export function AnotherNumber({ busy, setBusy, inFlightRef }: { busy: boolean; setBusy: (b: boolean) => void; inFlightRef: RefObject<boolean> }) {
  const { session, kv } = useShell();
  const { setMoved, setMovedPlans, setNotMoved, setPhone, setTermsTickedAt } = useOnboarding();
  // Signing out clears what is kept on this phone, so say so first.
  const [holds, setHolds] = useState(false);
  const [asking, setAsking] = useState(false);
  const holdsAny = useCallback(async () => (await readPhonePlans(kv)).length + (await readPhoneSaves(kv)).length > 0, [kv]);
  useEffect(() => {
    let live = true;
    void holdsAny().then((h) => live && setHolds(h));
    return () => {
      live = false;
    };
  }, [holdsAny]);

  const go = async (sure: boolean) => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setBusy(true);
    try {
      // Read at the tap, so a quick one cannot get past the question.
      if (!sure && (await holdsAny())) {
        setHolds(true);
        setAsking(true);
        return;
      }
      setPhone(null);
      setTermsTickedAt(null);
      setMoved([]);
      setMovedPlans([]);
      setNotMoved(ALL_MOVED);
      // Signing out clears what is kept here; an invite that brought them still waits for the other number.
      const waiting = await readReturn(kv);
      await session.signOut();
      if (waiting) await keepReturn(kv, waiting);
    } finally {
      inFlightRef.current = false;
      setBusy(false);
    }
  };

  return (
    <>
      {holds ? <Text variant="footnote" color="text-2" style={{ textAlign: "center" }}>This also clears the plans and saves kept on this phone.</Text> : null}
      {asking ? (
        <>
          <Button full variant="secondary" disabled={busy} onPress={() => void go(true)} testID="another-number-sure">Clear them and use another number</Button>
          <Button full variant="ghost" disabled={busy} onPress={() => setAsking(false)} testID="keep-them">Keep them</Button>
        </>
      ) : (
        <Button full variant="ghost" disabled={busy} onPress={() => void go(false)} testID="another-number">Use another number</Button>
      )}
    </>
  );
}
