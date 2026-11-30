import { Button, Notice } from "@tonightly/ui-native";
import { useRef, useState } from "react";
import { View } from "react-native";
import { messageFor } from "@/src/shell/api";
import { answerConsent } from "@/src/shell/consent";
import { ConsentCard } from "@/src/shell/ConsentCard";
import { C_CON, C_LOC, C_PER, DPA_RIGHTS, type ConsentWords } from "@/src/shell/consents";
import { useFinish } from "../finish";
import { useOnboarding } from "../Onboarding";
import { StepPage } from "../parts";
import { useSignedInGuard } from "./useStep";

type AskType = "location" | "contacts" | "personalisation";

/**
 * Step 4 of 4 (prototype screen 06): location, contacts and personalisation, each its own ask
 * with the exact words of docs/legal/07. Our ask comes first; the phone's pop-up only after a yes.
 * Contacts: nothing reads them yet, so the phone is asked the first time someone invites from
 * contacts (B14), not here.
 */
export function AsksScreen() {
  const { saveDeps, permissions } = useOnboarding();
  const finish = useFinish();
  const [answers, setAnswers] = useState<Record<AskType, boolean | null>>({ location: null, contacts: null, personalisation: null });
  const [notes, setNotes] = useState<Partial<Record<AskType, { text: string; ok: boolean }>>>({});
  const [busy, setBusy] = useState<AskType | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [finishing, setFinishing] = useState(false);
  const inFlight = useRef(false);
  useSignedInGuard();

  const answer = async (words: ConsentWords & { type: AskType }, yes: boolean) => {
    if (!saveDeps || inFlight.current) return;
    inFlight.current = true;
    setBusy(words.type);
    setError(null);
    try {
      await answerConsent(saveDeps, words, yes);
      setAnswers((a) => ({ ...a, [words.type]: yes }));
      if (yes && words.type === "location" && !(await permissions.location())) {
        setNotes((n) => ({ ...n, location: { text: "Your phone said no. You can turn location on in its Settings, or type an area instead.", ok: false } }));
      }
      if (yes && words.type === "contacts") {
        setNotes((n) => ({ ...n, contacts: { text: "Saved. Your phone will ask once, the first time you invite friends from your contacts.", ok: true } }));
      }
    } catch (e) {
      setError(messageFor(e));
    } finally {
      inFlight.current = false;
      setBusy(null);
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
      title="Three quick asks"
      lead="All optional. Say no and the app still works."
      onSkip={() => void done(true)}
      bottom={
        <Button full loading={finishing} disabled={finishing || busy !== null} testID="finish"
          onPress={() => void done(false)}>
          Show me tonight
        </Button>
      }
    >
      <View style={{ gap: 12 }}>
        <ConsentCard words={C_LOC} icon="navigation-arrow" answer={answers.location} busy={busy !== null} note={notes.location} onAnswer={(y) => answer(C_LOC as ConsentWords & { type: AskType }, y)} />
        <ConsentCard words={C_CON} icon="users" answer={answers.contacts} busy={busy !== null} note={notes.contacts} onAnswer={(y) => answer(C_CON as ConsentWords & { type: AskType }, y)} />
        <ConsentCard words={C_PER} icon="sparkle" answer={answers.personalisation} busy={busy !== null} onAnswer={(y) => answer(C_PER as ConsentWords & { type: AskType }, y)} />
        {error ? <Notice tone="error">{error}</Notice> : null}
        <Notice tone="dusk" icon="seal-check">{DPA_RIGHTS}</Notice>
      </View>
    </StepPage>
  );
}
