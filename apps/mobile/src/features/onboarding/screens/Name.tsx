import { Button, Notice, space, TAP, Text, TextField } from "../../me/kit";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Linking, View } from "react-native";
import { Pressable } from "@/src/ui";
import { accountClient, messageFor } from "@/src/shell/api";
import { keepReturn, readReturn } from "@/src/shell/arrival";
import { TERMS_URL, TERMS_VERSION } from "@/src/shell/config";
import { useSession, useShell } from "@/src/shell/Shell";
import { ALL_MOVED, moveIn } from "../moveIn";
import { useOnboarding } from "../Onboarding";
import { Checkbox } from "../parts";
import { readPhoneSaves } from "../phoneKept";
import { readPhonePlans } from "../phonePlans";
import { readTerms, recordTerms, TERMS_BOX } from "../terms";
import { AuthPage } from "../v3";
import { perPerson, useSignedInGuard } from "./useStep";

/**
 * Prototype v3 `signup-name`: first name only, shown on plans and Takes. Then the taste pick.
 * With no acceptance kept for this account (the number was new but came in through Sign in), the same unticked
 * box is asked here before going on (docs/legal/07). Read from the phone, so a restart asks too.
 */
export const NameScreen = perPerson(function NameScreen() {
  const router = useRouter();
  const termsUrl = TERMS_URL;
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
    void readTerms(kv, userId).then((t) => live && setAccepted(t !== null));
    return () => {
      live = false;
    };
  }, [kv, userId]);
  const { moved, movedPlans, notMoved, setMoved, setMovedPlans, setNotMoved, setPhone, setTermsTickedAt } = useOnboarding();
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
      if (needsTerms && agreedAt) await recordTerms(kv, me.id, { version: TERMS_VERSION, acceptedAt: agreedAt });
      const updated = await accountClient(session, api, me.id).call("updateMe", { body: { firstName: name.trim() } });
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

  // Out of the step without finishing it, as on the web: signed out (the guard goes to Welcome), and nothing is
  // left for the next person.
  const anotherNumber = async (sure: boolean) => {
    if (inFlight.current) return;
    inFlight.current = true;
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
      inFlight.current = false;
      setBusy(false);
    }
  };

  return (
    <AuthPage testID="name" title="What do friends call you?" lead="Shown on plans and Takes."
      bottom={
        <View style={{ gap: space[2] }}>
          <Button full loading={busy} disabled={busy || !ok} onPress={() => void next()} testID="next">Next</Button>
          {holds ? <Text variant="footnote" color="text-2" style={{ textAlign: "center" }}>This also clears the plans and saves kept on this phone.</Text> : null}
          {asking ? (
            <>
              <Button full variant="secondary" disabled={busy} onPress={() => void anotherNumber(true)} testID="another-number-sure">Clear them and use another number</Button>
              <Button full variant="ghost" disabled={busy} onPress={() => setAsking(false)} testID="keep-them">Keep them</Button>
            </>
          ) : (
            <Button full variant="ghost" disabled={busy} onPress={() => void anotherNumber(false)} testID="another-number">Use another number</Button>
          )}
        </View>
      }>
      <View style={{ gap: space[4] }}>
        <TextField label="First name" placeholder="Your first name" autoComplete="given-name" textContentType="givenName" autoFocus maxLength={40}
          value={name} onChangeText={(t) => { setName(t); if (error) setError(null); }} onSubmitEditing={() => void next()} testID="name-input" />
        {needsTerms ? (
          <View style={{ gap: space[1] }} testID="terms-line">
            <Text variant="footnote" color="text-2">This number is new to Plansy, so this makes your account.</Text>
            <Checkbox checked={agreedAt !== null} onChange={(v) => setAgreedAt(v ? new Date().toISOString() : null)} label={TERMS_BOX} testID="terms-agree" />
            {termsUrl ? (
              <Pressable role="link" feedback="dim" hitSlop={8} style={{ minHeight: TAP, justifyContent: "center", alignSelf: "flex-start" }} onPress={() => void Linking.openURL(termsUrl).catch(() => undefined)}>
                <Text variant="caption" color="primary" weight={700}>Read the Terms of use</Text>
              </Pressable>
            ) : (
              <Text variant="caption" color="text-2">The Terms of use are not linked in this build.</Text>
            )}
          </View>
        ) : null}
        {error ? <Notice tone="error">{error}</Notice> : null}
      </View>
    </AuthPage>
  );
});
