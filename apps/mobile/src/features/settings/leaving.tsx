/**
 * Signing out clears the night from this phone, and with it an "I'm home" that has not reached the crew. So every
 * button that signs out tries that message once more first, and if it still does not go, asks before losing it.
 */
import { useEffect, useState, useSyncExternalStore } from "react";
import { View } from "react-native";
import { useShell } from "@/src/shell/Shell";
import { signedInAs } from "@/src/shell/session";
import { crewNotToldYet, homeSafeRefusal, homeSafeWaiting, onHomeSafeTold, waitingPlans } from "../night/data/homeSafeTell";
import { dropNotTold, getNotTold, subscribeNotTold } from "../night/data/notTold";
import { Button, Notice, space } from "../me/kit";

export function useLeaving(go: () => Promise<void>): { leave: () => Promise<void>; checking: boolean; asking: boolean; stay: () => void } {
  const { api, kv, session } = useShell();
  const [checking, setChecking] = useState(false);
  const [asking, setAsking] = useState(false);
  const leave = async () => {
    const s = session.getState();
    if (!asking && s.status === "signedIn") {
      setChecking(true);
      const notTold = await crewNotToldYet(api, kv, s.user.id, signedInAs(session, s.user.id)).catch(() => false);
      setChecking(false);
      if (notTold) {
        setAsking(true);
        return;
      }
    }
    await go();
    // They chose to lose it: nothing stays, even if the server ended the session before the sign-out did.
    if (asking && s.status === "signedIn" && session.getState().status === "signedOut") await dropNotTold(kv, s.user.id);
  };
  // The crew was told while the question was up: there is nothing left to ask.
  useEffect(() => {
    if (!asking) return;
    return onHomeSafeTold(() => {
      const s = session.getState();
      if (s.status === "signedIn") void waitingPlans(kv, s.user.id).then((left) => left.length || setAsking(false));
    });
  }, [asking, kv, session]);
  const stay = () => {
    setAsking(false);
    const s = session.getState();
    if (s.status === "signedIn") homeSafeWaiting(api, kv, s.user.id, signedInAs(session, s.user.id));
  };
  return { leave, checking, asking, stay };
}

/** The question, in place of the button that was tapped. Staying is the filled button. */
export function CrewNotTold({ onStay, onLeave, busy, leaveLabel = "Sign out anyway" }: { onStay: () => void; onLeave: () => void; busy?: boolean; leaveLabel?: string }) {
  const n = useSyncExternalStore(subscribeNotTold, getNotTold, getNotTold);
  // Refused by the try just before this: there is nothing to keep trying (the banner says why).
  const refused = !!n?.homes.length && n.homes.every((h) => homeSafeRefusal(n.userId, h.planId) !== null);
  return (
    <View style={{ gap: space[3], marginTop: space[5] }} testID="crew-not-told">
      <Notice tone="error">{refused
        ? "Your crew wasn't told you're home, and we can't send it right now. If you sign out, that message is deleted. You can message them yourself."
        : "Your crew hasn't been told you're home. If you sign out now, that message is deleted and won't be sent. Stay signed in and we'll keep trying while Plansy is open, or message them yourself."}</Notice>
      <Button full disabled={busy} onPress={onStay} testID="stay-signed-in">Stay signed in</Button>
      <Button variant="danger" full loading={busy} onPress={onLeave} testID="sign-out-anyway">{leaveLabel}</Button>
    </View>
  );
}
