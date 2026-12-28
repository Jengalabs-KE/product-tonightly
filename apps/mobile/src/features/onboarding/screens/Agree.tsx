import { useRouter } from "expo-router";
import { useRef, useState } from "react";
import { View } from "react-native";
import { accountClient } from "@/src/shell/api";
import { goOn } from "@/src/shell/arrival";
import { TERMS_VERSION } from "@/src/shell/config";
import { useSession, useShell } from "@/src/shell/Shell";
import { Button, space } from "../../me/kit";
import { AnotherNumber } from "../AnotherNumber";
import { anyNotMoved } from "../moveIn";
import { useOnboarding } from "../Onboarding";
import { recordTerms, sendTerms } from "../terms";
import { TermsLine } from "../TermsLine";
import { AuthPage } from "../v3";
import { perPerson, useSignedInGuard } from "./useStep";

/**
 * pxterms: an account from before, which the API has no answer to the terms from, is asked once, right after its next
 * sign-in (Code.tsx sends it here), or once an account waiting to be deleted is kept (shell/Gate.tsx). The same box and
 * words as sign-up. Someone who leaves without an answer is brought back here by shell/Gate.tsx: at the next opening, from
 * a link (it waits, and opens after the tick), and from any other page. The tick needs no connection: it is kept on the
 * phone and sent later.
 */
export const AgreeScreen = perPerson(function AgreeScreen() {
  const router = useRouter();
  const { api, session, kv } = useShell();
  const s = useSession();
  const me = s.status === "signedIn" ? s.user : null;
  const { moved, movedPlans, notMoved } = useOnboarding();
  const [agreedAt, setAgreedAt] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  useSignedInGuard();

  const next = async () => {
    if (!agreedAt || !me || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    try {
      const accepted = { version: TERMS_VERSION, acceptedAt: agreedAt };
      await recordTerms(kv, me.id, accepted);
      void sendTerms(accountClient(session, api, me.id), kv, me.id, accepted);
      // On as the code screen does.
      if (moved.length + movedPlans.length > 0 || anyNotMoved(notMoved)) router.replace("/moved?back=1");
      else await goOn({ kv, signedIn: true, toToday: () => router.replace("/tonight"), push: (p) => router.push(p as never) });
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  return (
    <AuthPage testID="agree" title={`Welcome back${me?.firstName ? `, ${me.firstName}` : ""}.`} lead="One thing before you go on."
      bottom={
        <View style={{ gap: space[2] }}>
          <Button full loading={busy} disabled={busy || !agreedAt} onPress={() => void next()} testID="next">Next</Button>
          <AnotherNumber busy={busy} setBusy={setBusy} inFlightRef={inFlight} />
        </View>
      }>
      <TermsLine agreed={agreedAt !== null} onChange={(v) => setAgreedAt(v ? new Date().toISOString() : null)} />
    </AuthPage>
  );
});
