import { ApiCallError, keptPlanPassed } from "@tonightly/contracts";
import { Button, Notice, space, TAP, Text, TextField } from "../../me/kit";
import { Redirect, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Linking, View } from "react-native";
import { Pressable } from "@/src/ui";
import { messageFor } from "@/src/shell/api";
import { PRIVACY_URL, TERMS_URL } from "@/src/shell/config";
import { normalisePhone } from "@/src/shell/phone";
import { useSession, useShell } from "@/src/shell/Shell";
import { useOnboarding, type Flow } from "../Onboarding";
import { Checkbox } from "../parts";
import { readPhoneSaves } from "../phoneKept";
import { onPhoneLine, readPhonePlans } from "../phonePlans";
import { TERMS_BOX } from "../terms";
import { AuthPage, TextLink } from "../v3";

/**
 * Prototype v3 `signup-phone` (Create account) and `signin` (Sign in): a number, then a 6-digit code
 * (B09: POST /auth/otp/start). Two screens, so a returning person never goes through sign-up. 07,
 * 01, +254 and 254 all work.
 *
 * Create account keeps the unticked terms box (docs/legal/07: accepting the terms is a contract,
 * ticked by the person, never pre-ticked); v3 draws a "by going on" line, the legal rule wins. Sign in
 * has no box: an account that already exists accepted the terms when it was made. A number that turns
 * out to be new on Sign in is asked to accept them on the name screen.
 */
function PhoneForm({ flow }: { flow: Flow }) {
  const router = useRouter();
  const privacyUrl = PRIVACY_URL;
  const termsUrl = TERMS_URL;
  const { session, analytics, kv } = useShell();
  const { phone: codeFor, justSentUntil, setPhone, setTermsTickedAt, setResendAt, setJustSentUntil, setCodeSeconds, setInvite, setFlow } = useOnboarding();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [kept, setKept] = useState<string | null>(null);
  const tracked = useRef(false);
  // Checked once, when the screen opens: after a sign-in this screen still sits under the code screen.
  const status = useSession().status;
  const [signedInAtOpen] = useState(() => status === "signedIn");
  const [agreedAt, setAgreedAt] = useState<string | null>(null);
  const signup = flow === "signup";
  const sentTo = useRef<string | null>(null);
  const agreed = !signup || agreedAt !== null;

  useEffect(() => {
    let live = true;
    void Promise.all([readPhonePlans(kv), readPhoneSaves(kv)]).then(([p, sv]) => live && setKept(onPhoneLine(p.filter((x) => !keptPlanPassed(x, new Date())).length, sv.length)));
    return () => {
      live = false;
    };
  }, [kv]);

  const send = async () => {
    // The button is off until the box is ticked; the keyboard's "submit" must obey the same rule.
    if (busy || !agreed) return;
    const phone = normalisePhone(value);
    if (!phone) {
      setError("Enter your mobile number, like 0712 345 678.");
      return;
    }
    setError(null);
    setBusy(true);
    if (!tracked.current && signup) analytics.track("signup_started", { method: "phone" });
    tracked.current = true;
    try {
      const r = await session.startPhone(phone);
      setFlow(flow);
      setPhone(phone);
      sentTo.current = phone;
      setTermsTickedAt(signup ? agreedAt : null);
      setResendAt(Date.now() + r.resendAfterSeconds * 1000);
      setJustSentUntil(Date.now() + r.resendAfterSeconds * 1000);
      setCodeSeconds(r.expiresInSeconds);
      setInvite(r.codeKind === "invite");
      router.push("/code");
    } catch (e) {
      // Refused because a code for this number has only just been sent: on to the page that takes it.
      if (e instanceof ApiCallError && e.code === "rate_limited" && phone === codeFor && Date.now() < justSentUntil) {
        setFlow(flow);
        sentTo.current = phone;
        setTermsTickedAt(signup ? agreedAt : null);
        router.push("/code");
      } else setError(messageFor(e));
    } finally {
      setBusy(false);
    }
  };

  // Already signed in (for example a sign-in link opened twice): nothing to do here.
  if (signedInAtOpen) return <Redirect href="/tonight" />;

  return (
    <AuthPage
      testID={signup ? "phone" : "sign-in"}
      title={signup ? "Create your account" : "Welcome back"}
      lead={signup ? "Your number is how friends find you. We send a 6-digit code." : "Sign in with your number."}
      onBack={() => (router.canGoBack() ? router.back() : router.replace("/welcome"))}
      bottom={<Button full loading={busy} disabled={busy || !agreed || value.trim().length < 9} onPress={send} testID="send-code">Send code</Button>}
    >
      <View style={{ gap: space[4] }}>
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
            // Another number may be another person: the tick was for the number the code went to.
            if (sentTo.current && normalisePhone(t) !== sentTo.current) {
              sentTo.current = null;
              setAgreedAt(null);
              setTermsTickedAt(null);
            }
            if (error) setError(null);
          }}
          onSubmitEditing={send}
          error={error ?? undefined}
          hint="07…, 01…, +254 or 254: all fine."
          maxLength={20}
          testID="phone-input"
        />
        {signup && kept ? <Notice tone="dusk" icon="device-mobile">{kept}</Notice> : null}
        {signup ? (
          <>
            {/* Told at the moment we collect the number (Kenya Data Protection Act s.29). Not a consent. */}
            <View style={{ gap: space[1] }} testID="privacy-line">
              <Text variant="caption" color="text-2">We use your number to sign you in and so friends can add you. We never show it on your profile.</Text>
              {privacyUrl ? (
                <Pressable role="link" feedback="dim" hitSlop={8} style={{ minHeight: TAP, justifyContent: "center", alignSelf: "flex-start" }}
                  onPress={() => void Linking.openURL(privacyUrl).catch(() => undefined)}>
                  <Text variant="caption" color="primary" weight={700}>How we use your number and data (Privacy notice)</Text>
                </Pressable>
              ) : (
                <Text variant="caption" color="text-2">The privacy notice is not linked in this build.</Text>
              )}
            </View>
            <View style={{ gap: space[1] }} testID="terms-line">
              <Checkbox checked={agreedAt !== null} onChange={(v) => {
                setAgreedAt(v ? new Date().toISOString() : null);
                // Unticking after a code was sent takes the acceptance back: the code screen then sends you here.
                if (!v) setTermsTickedAt(null);
              }} label={TERMS_BOX} testID="terms-agree" />
              {termsUrl ? (
                <Pressable role="link" feedback="dim" hitSlop={8} style={{ minHeight: TAP, justifyContent: "center", alignSelf: "flex-start" }} testID="terms-link"
                  onPress={() => void Linking.openURL(termsUrl).catch(() => undefined)}>
                  <Text variant="caption" color="primary" weight={700}>Read the Terms of use</Text>
                </Pressable>
              ) : (
                <Text variant="caption" color="text-2">The Terms of use are not linked in this build.</Text>
              )}
            </View>
          </>
        ) : null}
        <View style={{ flexDirection: "row", alignItems: "center", gap: space[1] }}>
          <Text variant="footnote" color="muted">{signup ? "Have an account?" : "New here?"}</Text>
          <TextLink testID={signup ? "to-sign-in" : "to-create"} onPress={() => router.replace(signup ? "/sign-in" : "/phone")}>{signup ? "Sign in" : "Create an account"}</TextLink>
        </View>
      </View>
    </AuthPage>
  );
}

export function PhoneScreen() {
  return <PhoneForm flow="signup" />;
}

export function SignInScreen() {
  return <PhoneForm flow="signin" />;
}
