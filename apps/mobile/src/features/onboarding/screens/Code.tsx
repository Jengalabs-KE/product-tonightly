import { Button, Notice, space, Text, TextField } from "../../me/kit";
import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { ApiCallError, inviteCodeComplete, tidyInviteCode } from "@tonightly/contracts";
import { nav } from "@/src/features/me/nav";
import { accountClient, messageFor } from "@/src/shell/api";
import { goOn } from "@/src/shell/arrival";
import { STAGING_SIGN_IN, TERMS_VERSION } from "@/src/shell/config";
import { formatPhone } from "@/src/shell/phone";
import { useShell } from "@/src/shell/Shell";
import { useOnboarding } from "../Onboarding";
import { ALL_MOVED, anyNotMoved, moveIn } from "../moveIn";
import { noteTerms, readTerms, recordTerms, sendTerms } from "../terms";
import { AuthPage, CodeCells, TextLink } from "../v3";

/** How many wrong tries a code takes before the server ends it (apps/api limits, OTP.maxAttempts). */
const CODE_TRIES = 5;

/**
 * Prototype v3 `signup-code`, `signin-code` and `code-error`: six cells, checked by itself at the sixth
 * digit (B09: POST /auth/otp/verify). One screen for both doors; where it goes next depends on the
 * door and on whether the number already had an account:
 * - an account with no name, new or left at the name step before, goes on to the name (then the taste pick);
 * - an account that has its name, but no answer to the terms at the API, is asked for it once (Agree.tsx);
 * - any other account that has its name goes to Tonight, through "Moved to your account" when this phone had
 *   saves waiting (v3 `today-back` names them; that note lives on Today, which pb3 owns).
 * The test group (pt1) types a personal invite code here instead: nothing was texted, so nothing is sent again.
 * In both cases the plans and saves kept on this phone move into the account first. A new account from Sign in has
 * not accepted the terms yet, so nothing moves here: the name screen asks, then moves them.
 */
export function CodeScreen() {
  const router = useRouter();
  const { session, kv, api } = useShell();
  const { phone, flow, termsTickedAt, resendAt, setResendAt, codeSeconds, setCodeSeconds, invite, setInvite, setMoved, setMovedPlans, setNotMoved } = useOnboarding();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const sent = useRef<string | null>(null);
  /** Refusals of the code now out. The API ends a code at the fifth and answers every try the same way. */
  const refused = useRef(0);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    // No number, or (Create account) the terms box was unticked again: back to the number screen.
    if (!phone) router.replace(flow === "signin" ? "/sign-in" : "/phone");
    else if (flow === "signup" && !termsTickedAt) router.replace("/phone");
  }, [phone, flow, termsTickedAt, router]);

  const verify = async (value: string) => {
    if (!phone || busy || sent.current === value) return;
    if (flow === "signup" && !termsTickedAt) return;
    sent.current = value;
    setBusy(true);
    setError(null);
    try {
      // The shell marks a new account's onboarding as pending before this returns.
      const s = await session.verifyPhone(phone, value);
      // The accepted terms go to the API, with a copy on this phone. A failed write never blocks sign-in, and is sent again later.
      if (termsTickedAt) {
        const accepted = { version: TERMS_VERSION, acceptedAt: termsTickedAt };
        await recordTerms(kv, s.user.id, accepted);
        // The API takes nothing from an account waiting to be deleted: it goes once the account is kept (shell/Gate.tsx).
        if (!s.user.deleteAt) void sendTerms(accountClient(session, api, s.user.id), kv, s.user.id, accepted);
      }
      // Waiting to be deleted: every other screen and call refuses this account, so go to "Keep my
      // account". Saves kept on the phone stay there until a sign-in that can take them.
      if (s.user.deleteAt) {
        // No record at the API: asked once the account is kept, never before (shell/Gate.tsx).
        if (s.askTerms) await noteTerms(kv, s.user.id, "ask");
        // A record, and no name yet: the name step, once the account is kept, does not ask again.
        else if (s.askTerms === false && !termsTickedAt && !s.user.firstName) await noteTerms(kv, s.user.id, "has");
        if (router.canDismiss()) router.dismissAll();
        router.replace(nav.settings("delete") as never);
        return;
      }
      // No name and no tick: the account is new (or was left at the name), so what is kept waits for the terms.
      // Left at the name step, with a record at the API from another device: the name step does not ask again. Only when
      // the API says so: an older one says nothing, and then the name step asks.
      if (!termsTickedAt && s.askTerms === false && !s.user.firstName) await noteTerms(kv, s.user.id, "has");
      const held = !termsTickedAt && (s.isNewAccount || !s.user.firstName);
      const { plans, saves: moved, notMoved } = held ? { plans: [], saves: [], notMoved: ALL_MOVED } : await moveIn(session, api, kv, s.user.id);
      setMovedPlans(plans);
      setMoved(moved);
      setNotMoved(notMoved);
      // Sign-in screens leave the history, so Back on the next step never returns to them.
      if (router.canDismiss()) router.dismissAll();
      if (s.isNewAccount || !s.user.firstName) router.replace("/name");
      // An account from before, with no answer at the API: asked once, now. One still waiting on this phone is not asked again.
      else if (s.askTerms && !termsTickedAt && (await readTerms(kv, s.user.id))?.sent !== false) router.replace("/agree");
      else if (moved.length + plans.length > 0 || anyNotMoved(notMoved)) router.replace("/moved?back=1");
      else await goOn({ kv, signedIn: true, toToday: () => router.replace("/tonight"), push: (p) => router.push(p as never) });
    } catch (e) {
      if (!invite && e instanceof ApiCallError && e.code === "code_wrong") refused.current += 1;
      setError(refused.current >= CODE_TRIES ? "This code has been refused five times. Ask for a new code." : messageFor(e));
      if (!invite) setCode(""); // an invite code is long: keep it, to fix one letter
      sent.current = null;
      // Too many tries: the wait the API asked for is the earliest a new code helps.
      if (e instanceof ApiCallError && e.status === 429 && e.retryAfterSeconds) setResendAt(Date.now() + e.retryAfterSeconds * 1000);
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
      refused.current = 0;
      setResendAt(Date.now() + r.resendAfterSeconds * 1000);
      setCodeSeconds(r.expiresInSeconds);
      setInvite(r.codeKind === "invite");
    } catch (e) {
      setError(messageFor(e));
    } finally {
      setResending(false);
    }
  };

  const wait = Math.max(0, Math.ceil((resendAt - now) / 1000));
  const mins = Math.max(1, Math.round(codeSeconds / 60));
  const back = () => (router.canGoBack() ? router.back() : router.replace(flow === "signin" ? "/sign-in" : "/phone"));
  if (invite) {
    const ready = inviteCodeComplete(code);
    return (
      <AuthPage
        testID="code"
        title="Enter your invite code"
        lead={
          <View style={{ gap: space[1], marginTop: space[2] }}>
            <Text variant="body" color="text-2">{`Plansy is open to a small test group. Your code came from the person who invited you, and works only with your own number (${phone ? formatPhone(phone) : ""}). We don't text you one.`}</Text>
            <TextLink onPress={back} testID="change-number">Change number</TextLink>
          </View>
        }
        onBack={back}
        bottom={<Button full loading={busy} disabled={busy || !ready} onPress={() => void verify(code)} testID="check-invite">Continue</Button>}
      >
        <TextField
          label="Invite code"
          placeholder="ABCDE-23456"
          autoCapitalize="characters"
          autoCorrect={false}
          autoComplete="off"
          autoFocus
          value={code}
          onChangeText={(t) => {
            setCode(tidyInviteCode(t));
            if (error) setError(null);
          }}
          onSubmitEditing={() => { if (ready) void verify(code); }}
          error={error ?? undefined}
          testID="invite-input"
        />
      </AuthPage>
    );
  }
  return (
    <AuthPage
      testID="code"
      title="Enter the code"
      lead={
        <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: space[1], marginTop: space[1] }}>
          <Text variant="body" color="text-2">{`Sent to ${phone ? formatPhone(phone) : "your phone"}.`}</Text>
          <TextLink onPress={back} testID="change-number">Change</TextLink>
        </View>
      }
      onBack={back}
      bottom={error ? <Button full variant="secondary" loading={resending} disabled={wait > 0 || resending} onPress={() => void resend()} testID="resend-code-main">{wait > 0 ? `Send a new code in ${fmt(wait)}` : "Send a new code"}</Button> : undefined}
    >
      <CodeCells
        value={code}
        error={!!error}
        disabled={busy}
        onChange={(v) => {
          setCode(v);
          if (error && v.length > 0) setError(null);
          if (v.length === 6) void verify(v);
        }}
      />
      {error ? (
        <View style={{ marginTop: space[3], gap: space[3] }} testID="code-error">
          <Text variant="footnote" color="error" style={{ textAlign: "center" }} testID="code-error-text">{error}</Text>
          <Notice tone="plain" icon="timer">{`Code expired? Codes last ${mins} minute${mins === 1 ? "" : "s"}. Send a new one.`}</Notice>
          <Notice tone="plain" icon="lock-simple">After too many wrong tries we ask you to wait a while, to keep your number safe.</Notice>
        </View>
      ) : (
        <View style={{ marginTop: space[4], alignItems: "center" }}>
          {wait > 0 ? (
            <Text variant="footnote" color="muted" testID="resend-wait">{`Resend in ${fmt(wait)}`}</Text>
          ) : (
            <TextLink onPress={() => void resend()} testID="resend-code">Send a new code</TextLink>
          )}
        </View>
      )}
      {STAGING_SIGN_IN ? (
        <View style={{ marginTop: space[6] }} testID="staging-note">
          <Notice tone="warning" icon="info">Test build: any 6 digits work. Real codes come later (decision 44).</Notice>
        </View>
      ) : null}
    </AuthPage>
  );
}

/** 24 → "0:24". */
function fmt(s: number): string {
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
