import { Button, IconButton, Notice, space, TAP, Text, TextField } from "../../me/kit";
import { Redirect, useRouter } from "expo-router";
import { useRef, useState } from "react";
import { Linking, Pressable, View } from "react-native";
import { messageFor } from "@/src/shell/api";
import { PRIVACY_URL, TERMS_URL } from "@/src/shell/config";
import { normalisePhone } from "@/src/shell/phone";
import { Screen } from "@/src/shell/Screen";
import { useSession, useShell } from "@/src/shell/Shell";
import { useOnboarding } from "../Onboarding";
import { Checkbox } from "../parts";

/** Phone number, then a 6-digit code by SMS (B09: POST /auth/otp/start). */
export function PhoneScreen() {
  const router = useRouter();
  const { session, analytics } = useShell();
  const { setPhone, setTermsTickedAt, setResendAt } = useOnboarding();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const tracked = useRef(false);
  // Checked once, when the screen opens: after a sign-in this screen still sits under the code screen.
  const status = useSession().status;
  const [signedInAtOpen] = useState(() => status === "signedIn");

  // Accepting the terms is a contract, not a data consent (docs/legal/07): an unticked box, kept in memory only.
  const [agreedAt, setAgreedAt] = useState<string | null>(null);
  const agreed = agreedAt !== null;

  const send = async () => {
    // The button is off until the box is ticked; the keyboard's "submit" must obey the same rule.
    if (busy || !agreed) return;
    const phone = normalisePhone(value);
    if (!phone) {
      setError("Enter your mobile number, like 07XX XXX XXX.");
      return;
    }
    setError(null);
    setBusy(true);
    if (!tracked.current) analytics.track("signup_started", { method: "phone" });
    tracked.current = true;
    try {
      const r = await session.startPhone(phone);
      setPhone(phone);
      setTermsTickedAt(agreedAt);
      setResendAt(Date.now() + r.resendAfterSeconds * 1000);
      router.push("/code");
    } catch (e) {
      setError(messageFor(e));
    } finally {
      setBusy(false);
    }
  };

  // Already signed in (for example a sign-in link opened twice): nothing to do here.
  if (signedInAtOpen) return <Redirect href="/tonight" />;

  return (
    <Screen testID="phone" bottom={<Button full loading={busy} disabled={busy || !agreed || value.trim().length < 9} onPress={send} testID="send-code">Send code</Button>}>
      <View style={{ minHeight: TAP, justifyContent: "center", alignItems: "flex-start" }}>
        <IconButton icon="caret-left" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace("/welcome"))} />
      </View>
      <Text variant="title-1" heading style={{ marginTop: space[4] }}>What's your number?</Text>
      <Text variant="body" color="text-2" style={{ marginTop: space[2] }}>We'll text you a 6-digit code. No password to remember.</Text>
      <View style={{ marginTop: space[6], gap: space[4] }}>
        <TextField
          label="Mobile number"
          icon="device-mobile"
          placeholder="07XX XXX XXX"
          keyboardType="phone-pad"
          textContentType="telephoneNumber"
          autoComplete="tel"
          autoFocus
          value={value}
          onChangeText={(t) => {
            setValue(t);
            if (error) setError(null);
          }}
          onSubmitEditing={send}
          error={error ?? undefined}
          hint="Kenyan numbers for now."
          maxLength={20}
          testID="phone-input"
        />
        <Notice tone="plain" icon="info">We use your number to sign you in and so friends can add you. We never show it on your profile.</Notice>
        {/* Told at the moment we collect the number (Kenya Data Protection Act s.29). Not a consent. */}
        <View style={{ gap: space[1] }} testID="privacy-line">
          <Text variant="caption" color="text-2">Plansy is for people 18 and over.</Text>
          <Pressable role="link" hitSlop={8} style={{ minHeight: TAP, justifyContent: "center", alignSelf: "flex-start" }}
            onPress={() => void Linking.openURL(PRIVACY_URL).catch(() => undefined)}>
            <Text variant="caption" color="primary" weight={700}>How we use your number and data (Privacy notice)</Text>
          </Pressable>
        </View>
        {/* A contract, not a consent (docs/legal/07): unticked at the start, and sending a code waits for the tick. */}
        <View style={{ gap: space[1] }} testID="terms-line">
          <Checkbox checked={agreed} onChange={(v) => {
            setAgreedAt(v ? new Date().toISOString() : null);
            // Unticking after a code was sent takes the acceptance back: the code screen then sends you here.
            if (!v) setTermsTickedAt(null);
          }} label="I agree to the Terms of use and Community rules" testID="terms-agree" />
          <Pressable role="link" hitSlop={8} style={{ minHeight: TAP, justifyContent: "center", alignSelf: "flex-start" }} testID="terms-link"
            onPress={() => void Linking.openURL(TERMS_URL).catch(() => undefined)}>
            <Text variant="caption" color="primary" weight={700}>Read the Terms of use</Text>
          </Pressable>
        </View>
      </View>
    </Screen>
  );
}
