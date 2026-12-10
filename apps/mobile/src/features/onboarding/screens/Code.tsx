import { Button, IconButton, space, TAP, Text, TextField } from "../../me/kit";
import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { messageFor } from "@/src/shell/api";
import { TERMS_VERSION } from "@/src/shell/config";
import { formatPhone } from "@/src/shell/phone";
import { Screen } from "@/src/shell/Screen";
import { useShell } from "@/src/shell/Shell";
import { useOnboarding } from "../Onboarding";
import { recordTerms } from "../terms";

/** The 6-digit code. Checks itself as soon as six digits are in (B09: POST /auth/otp/verify). */
export function CodeScreen() {
  const router = useRouter();
  const { session } = useShell();
  const { phone, termsTickedAt, resendAt, setResendAt } = useOnboarding();
  const { kv } = useShell();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const sent = useRef<string | null>(null);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    // No number, or the terms box was unticked again: back to the phone screen.
    if (!phone || !termsTickedAt) router.replace("/phone");
  }, [phone, termsTickedAt, router]);

  const verify = async (value: string) => {
    if (!phone || !termsTickedAt || busy || sent.current === value) return;
    sent.current = value;
    setBusy(true);
    setError(null);
    try {
      // The shell marks a new account's onboarding as pending before this returns.
      const s = await session.verifyPhone(phone, value);
      // The code was right: keep the accepted terms version on this phone for this account. A failed write never blocks sign-in.
      await recordTerms(kv, s.user.id, { version: TERMS_VERSION, acceptedAt: termsTickedAt });
      // Sign-in screens leave the history, so Back on step 1 never returns to them.
      if (s.isNewAccount) {
        if (router.canDismiss()) router.dismissAll();
        router.replace("/persona");
      } else {
        router.dismissTo("/tonight");
      }
    } catch (e) {
      setError(messageFor(e));
      setCode("");
      sent.current = null;
    } finally {
      setBusy(false);
    }
  };

  const [resending, setResending] = useState(false);
  const resend = async () => {
    if (!phone || resending) return;
    setResending(true);
    setError(null);
    try {
      const r = await session.startPhone(phone);
      setResendAt(Date.now() + r.resendAfterSeconds * 1000);
    } catch (e) {
      setError(messageFor(e));
    } finally {
      setResending(false);
    }
  };

  const wait = Math.max(0, Math.ceil((resendAt - now) / 1000));
  return (
    <Screen testID="code" bottom={<Button full loading={busy} disabled={busy || code.length !== 6} onPress={() => verify(code)} testID="verify-code">Continue</Button>}>
      <View style={{ minHeight: TAP, justifyContent: "center", alignItems: "flex-start" }}>
        <IconButton icon="caret-left" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace("/phone"))} />
      </View>
      <Text variant="title-1" heading style={{ marginTop: space[4] }}>Enter your code</Text>
      <Text variant="body" color="text-2" style={{ marginTop: space[2] }}>{`We sent it to ${phone ? formatPhone(phone) : "your phone"}.`}</Text>
      <View style={{ marginTop: space[6], gap: space[4] }}>
        <TextField
          label="6-digit code"
          placeholder="123456"
          keyboardType="number-pad"
          textContentType="oneTimeCode"
          autoComplete="sms-otp"
          autoFocus
          maxLength={6}
          value={code}
          onChangeText={(t) => {
            const v = t.replace(/\D/g, "").slice(0, 6);
            setCode(v);
            if (v.length === 6) void verify(v);
          }}
          error={error ?? undefined}
          testID="code-input"
        />
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Pressable role="button" onPress={() => (router.canGoBack() ? router.back() : router.replace("/phone"))} hitSlop={8} style={{ minHeight: TAP, justifyContent: "center" }}>
            <Text variant="label" color="primary">Change number</Text>
          </Pressable>
          <Pressable role="button" aria-disabled={wait > 0 || resending} disabled={wait > 0 || resending} onPress={resend} hitSlop={8} style={{ minHeight: TAP, justifyContent: "center" }} testID="resend-code">
            <Text variant="label" color={wait > 0 ? "muted" : "primary"}>{wait > 0 ? `Send again in ${wait} s` : "Send a new code"}</Text>
          </Pressable>
        </View>
      </View>
    </Screen>
  );
}
