import { Button, Notice, space, TAP, Text, TextField } from "../../me/kit";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useRef, useState } from "react";
import { Linking, Pressable, View } from "react-native";
import { messageFor } from "@/src/shell/api";
import { TERMS_URL, TERMS_VERSION } from "@/src/shell/config";
import { useSession, useShell } from "@/src/shell/Shell";
import { moveIn } from "../moveIn";
import { useOnboarding } from "../Onboarding";
import { Checkbox } from "../parts";
import { recordTerms } from "../terms";
import { AuthPage } from "../v3";
import { useSignedInGuard } from "./useStep";

/**
 * Prototype v3 `signup-name`: first name only, shown on plans and Takes. Then the taste pick.
 * `terms=1`: the number was new but came in through Sign in, so the terms were not ticked yet; the
 * same unticked box is asked here before going on (docs/legal/07).
 */
export function NameScreen() {
  const router = useRouter();
  const { api, session, kv } = useShell();
  const s = useSession();
  const me = s.status === "signedIn" ? s.user : null;
  const needsTerms = useLocalSearchParams<{ terms?: string }>().terms === "1";
  const { setMoved, setMovedPlans } = useOnboarding();
  const [name, setName] = useState(me?.firstName ?? "");
  const [agreedAt, setAgreedAt] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);
  useSignedInGuard();

  const ok = name.trim().length > 0 && (!needsTerms || agreedAt !== null);
  const next = async () => {
    if (!ok || inFlight.current || !me) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      if (needsTerms && agreedAt) await recordTerms(kv, me.id, { version: TERMS_VERSION, acceptedAt: agreedAt });
      const updated = await api.call("updateMe", { body: { firstName: name.trim() } });
      await session.setUser(updated);
      // The terms are accepted now: what waited on this phone moves into the account.
      if (needsTerms) {
        const { plans, saves } = await moveIn(api, kv, me.id);
        setMovedPlans(plans);
        setMoved(saves);
      }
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
      bottom={<Button full loading={busy} disabled={busy || !ok} onPress={() => void next()} testID="next">Next</Button>}>
      <View style={{ gap: space[4] }}>
        <TextField label="First name" placeholder="Your first name" autoComplete="given-name" textContentType="givenName" autoFocus maxLength={40}
          value={name} onChangeText={(t) => { setName(t); if (error) setError(null); }} onSubmitEditing={() => void next()} testID="name-input" />
        {needsTerms ? (
          <View style={{ gap: space[1] }} testID="terms-line">
            <Text variant="footnote" color="text-2">This number is new to Plansy, so this makes your account.</Text>
            <Checkbox checked={agreedAt !== null} onChange={(v) => setAgreedAt(v ? new Date().toISOString() : null)} label="I agree to the Terms of use and Community rules" testID="terms-agree" />
            <Pressable role="link" hitSlop={8} style={{ minHeight: TAP, justifyContent: "center", alignSelf: "flex-start" }} onPress={() => void Linking.openURL(TERMS_URL).catch(() => undefined)}>
              <Text variant="caption" color="primary" weight={700}>Read the Terms of use</Text>
            </Pressable>
          </View>
        ) : null}
        {error ? <Notice tone="error">{error}</Notice> : null}
      </View>
    </AuthPage>
  );
}
