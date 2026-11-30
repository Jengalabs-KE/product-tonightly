import { Button, IconButton, Notice, Text, TextField } from "@tonightly/ui-native";
import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { messageFor } from "@/src/shell/api";
import { normalisePhone } from "@/src/shell/phone";
import { Screen } from "@/src/shell/Screen";
import { useShell } from "@/src/shell/Shell";
import { useOnboarding } from "../Onboarding";

/** Phone number, then a 6-digit code by SMS (B09: POST /auth/otp/start). */
export function PhoneScreen() {
  const router = useRouter();
  const { session, analytics } = useShell();
  const { setPhone, setResendAt } = useOnboarding();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const send = async () => {
    const phone = normalisePhone(value);
    if (!phone) {
      setError("Enter your mobile number, like 0712 345 678.");
      return;
    }
    setError(null);
    setBusy(true);
    analytics.track("signup_started", { method: "phone" });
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

  return (
    <Screen testID="phone" bottom={<Button full loading={busy} disabled={busy || value.trim().length < 9} onPress={send} testID="send-code">Send code</Button>}>
      <View style={{ minHeight: 44, justifyContent: "center", alignItems: "flex-start" }}>
        <IconButton icon="caret-left" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace("/welcome"))} />
      </View>
      <Text variant="title-1" heading style={{ marginTop: 14 }}>What's your number?</Text>
      <Text variant="body" color="text-2" style={{ marginTop: 6 }}>We'll text you a 6-digit code. No password to remember.</Text>
      <View style={{ marginTop: 24, gap: 14 }}>
        <TextField
          label="Mobile number"
          icon="device-mobile"
          placeholder="0712 345 678"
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
      </View>
    </Screen>
  );
}
