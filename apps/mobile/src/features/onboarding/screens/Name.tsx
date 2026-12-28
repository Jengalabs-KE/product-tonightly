import { Button, Notice, space, TextField } from "../../me/kit";
import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { accountClient, messageFor } from "@/src/shell/api";
import { TERMS_VERSION } from "@/src/shell/config";
import { useSession, useShell } from "@/src/shell/Shell";
import { AnotherNumber } from "../AnotherNumber";
import { moveIn } from "../moveIn";
import { useOnboarding } from "../Onboarding";
import { hasAgreed, recordTerms, sendTerms } from "../terms";
import { TermsLine } from "../TermsLine";
import { AuthPage } from "../v3";
import { perPerson, useSignedInGuard } from "./useStep";

/**
 * Prototype v3 `signup-name`: first name only, shown on plans and Takes. Then the taste pick.
 * With no acceptance kept for this account (the number was new but came in through Sign in), the same unticked
 * box is asked here before going on (docs/legal/07). Read from the phone, so a restart asks too. A copy from an older
 * build never went to the API, so it is asked too.
 */
export const NameScreen = perPerson(function NameScreen() {
  const router = useRouter();
  const { api, session, kv } = useShell();
  const s = useSession();
  const me = s.status === "signedIn" ? s.user : null;
  // Null until read: Next waits for it.
  const [accepted, setAccepted] = useState<boolean | null>(null);
  const needsTerms = accepted === false;
  const userId = me?.id;
  useEffect(() => {
    if (!userId) return;
    let live = true;
    void hasAgreed(kv, userId).then((yes) => live && setAccepted(yes));
    return () => {
      live = false;
    };
  }, [kv, userId]);
  const { moved, movedPlans, notMoved, setMoved, setMovedPlans, setNotMoved } = useOnboarding();
  const [name, setName] = useState(me?.firstName ?? "");
  const [agreedAt, setAgreedAt] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);
  useSignedInGuard();

  const ok = name.trim().length > 0 && accepted !== null && (!needsTerms || agreedAt !== null);
  const next = async () => {
    if (!ok || inFlight.current || !me) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      const mine = accountClient(session, api, me.id);
      const agreed = needsTerms && agreedAt ? { version: TERMS_VERSION, acceptedAt: agreedAt } : null;
      if (agreed) {
        await recordTerms(kv, me.id, agreed);
        void sendTerms(mine, kv, me.id, agreed);
      }
      const updated = await mine.call("updateMe", { body: { firstName: name.trim() } });
      await session.setUser(updated);
      // The terms are accepted: whatever still waits on this phone moves into the account. What moves adds to what
      // moved before, so coming back here (Back from the taste pick) empties nothing. What still waits is as of now.
      const now = await moveIn(session, api, kv, me.id);
      if (now.plans.length > 0) setMovedPlans([...movedPlans, ...now.plans]);
      if (now.saves.length > 0) setMoved([...moved, ...now.saves]);
      setNotMoved({ ...now.notMoved, dropped: [...notMoved.dropped, ...now.notMoved.dropped] });
      router.push("/taste");
    } catch (e) {
      setError(messageFor(e));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  return (
    <AuthPage testID="name" title="What do friends call you?" lead="Shown on plans and Takes."
      bottom={
        <View style={{ gap: space[2] }}>
          <Button full loading={busy} disabled={busy || !ok} onPress={() => void next()} testID="next">Next</Button>
          <AnotherNumber busy={busy} setBusy={setBusy} inFlightRef={inFlight} />
        </View>
      }>
      <View style={{ gap: space[4] }}>
        <TextField label="First name" placeholder="Your first name" autoComplete="given-name" textContentType="givenName" autoFocus maxLength={40}
          value={name} onChangeText={(t) => { setName(t); if (error) setError(null); }} onSubmitEditing={() => void next()} testID="name-input" />
        {needsTerms ? (
          <TermsLine agreed={agreedAt !== null} onChange={(v) => setAgreedAt(v ? new Date().toISOString() : null)} above="This number is new to Plansy, so this makes your account." />
        ) : null}
        {error ? <Notice tone="error">{error}</Notice> : null}
      </View>
    </AuthPage>
  );
});
