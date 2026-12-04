import { Button, Notice, space } from "../../me/kit";
import { useRef, useState } from "react";
import { View } from "react-native";
import { messageFor } from "@/src/shell/api";
import { answerConsent } from "@/src/shell/consent";
import { ConsentCard } from "@/src/shell/ConsentCard";
import { C_PER, DPA_RIGHTS } from "@/src/shell/consents";
import { useFinish } from "../finish";
import { useOnboarding } from "../Onboarding";
import { StepPage } from "../parts";
import { useSignedInGuard } from "./useStep";

/**
 * Step 4 of 4 (prototype screen 06): personalisation only, with the exact words of docs/legal/07.
 * Location and contacts are not asked here (founder decision #31, 30 Nov 2026, as docs/legal/07
 * says): each is asked the first time it is used, on its own screen (B17's consent screens), and the
 * phone's pop-up comes only after a yes there.
 */
export function AsksScreen() {
  const { saveDeps } = useOnboarding();
  const finish = useFinish();
  const [answer, setAnswer] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [finishing, setFinishing] = useState(false);
  const inFlight = useRef(false);
  useSignedInGuard();

  const onAnswer = async (yes: boolean) => {
    if (!saveDeps || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      await answerConsent(saveDeps, C_PER, yes);
      setAnswer(yes);
    } catch (e) {
      setError(messageFor(e));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  const done = async (skip: boolean) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setFinishing(true);
    await finish(skip ? "asks" : undefined);
  };

  return (
    <StepPage
      step={4}
      testID="asks"
      title="One quick ask"
      lead="Optional. Say no and the app still works. We ask about your location and contacts only when you first use them."
      onSkip={() => void done(true)}
      bottom={
        <Button full loading={finishing} disabled={finishing || busy} testID="finish"
          onPress={() => void done(false)}>
          Show me tonight
        </Button>
      }
    >
      <View style={{ gap: space[3] }}>
        <ConsentCard words={C_PER} icon="sparkle" answer={answer} busy={busy} onAnswer={(y) => onAnswer(y)} />
        {error ? <Notice tone="error">{error}</Notice> : null}
        <Notice tone="dusk" icon="seal-check">{DPA_RIGHTS}</Notice>
      </View>
    </StepPage>
  );
}
