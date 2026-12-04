import { Button, IconButton, Notice, space, TAP, Text, TextField } from "../../me/kit";
import { Redirect, useRouter } from "expo-router";
import { useRef, useState } from "react";
import { Linking, Pressable, View } from "react-native";
import { messageFor } from "@/src/shell/api";
import { PRIVACY_URL } from "@/src/shell/config";
import { normalisePhone } from "@/src/shell/phone";
import { Screen } from "@/src/shell/Screen";
import { useSession, useShell } from "@/src/shell/Shell";
import { useOnboarding } from "../Onboarding";

/** Phone number, then a 6-digit code by SMS (B09: POST /auth/otp/start). */
export function PhoneScreen() {
  const router = useRouter();
  const { session, analytics } = useShell();
  const { setPhone, setResendAt } = useOnboarding();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const tracked = useRef(false);
  // Checked once, when the screen opens: after a sign-in this screen still sits under the code screen.
  const status = useSession().status;
  const [signedInAtOpen] = useState(() => status === "signedIn");

  const send = async () => {
    if (busy) return;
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
    <Screen testID="phone" bottom={<Button full loading={busy} disabled={busy || value.trim().length < 9} onPress={send} testID="send-code">Send code</Button>}>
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
<<<<<<< HEAD
        <View style={{ gap: space[1] }} testID="privacy-line">
          <Text variant="caption" color="text-2">Tonightly is for people 18 and over.</Text>
          <Pressable role="link" hitSlop={8} style={{ minHeight: TAP, justifyContent: "center", alignSelf: "flex-start" }}
=======
        <View style={{ gap: 2 }} testID="privacy-line">
          <Text variant="caption" color="text-2">Plansy is for people 18 and over.</Text>
          <Pressable role="link" hitSlop={8} style={{ minHeight: 32, justifyContent: "center", alignSelf: "flex-start" }}
>>>>>>> origin/main
            onPress={() => void Linking.openURL(PRIVACY_URL).catch(() => undefined)}>
            <Text variant="caption" color="primary" weight={700}>How we use your number and data (Privacy notice)</Text>
          </Pressable>
        </View>
      </View>
    </Screen>
  );
}
