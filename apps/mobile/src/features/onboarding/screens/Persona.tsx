import { Button, Notice, space } from "../../me/kit";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useRef } from "react";
import { BackHandler, Platform, View } from "react-native";
import { PERSONAS, resumeStep, STEP_PATHS } from "../model";
import { useOnboarding } from "../Onboarding";
import { ChoiceCard, StepPage } from "../parts";
import { savePersona } from "../save";
import { useStep } from "./useStep";

/** Step 1 of 4 (prototype screen 03): who's going out. Sets first picks; changeable any time. */
export function PersonaScreen() {
  const router = useRouter();
  const { draft, update, loaded } = useOnboarding();
  const { busy, error, go, skipAll } = useStep("persona", "/diet");
  // Coming back after a restart: carry on at the first step not yet done (checked once).
  const resumed = useRef(false);
  useEffect(() => {
    if (!loaded || resumed.current) return;
    resumed.current = true;
    const at = resumeStep(draft.done);
    if (at !== "persona") router.replace(STEP_PATHS[at]);
  }, [loaded, draft.done, router]);
  // Step 1 comes straight after sign-in: Android's back button must not return to the code screen.
  // Only while step 1 is on screen; later steps keep their normal Back.
  useFocusEffect(
    useCallback(() => {
      if (Platform.OS !== "android") return;
      const sub = BackHandler.addEventListener("hardwareBackPress", () => true);
      return () => sub.remove();
    }, []),
  );
  return (
    <StepPage
      step={1}
      testID="persona"
      title="First, who's going out?"
      lead="Pick one. It sets your first picks, and you can change it any time."
      onSkip={skipAll}
      bottom={
        <Button full loading={busy} disabled={busy} onPress={() => go((d) => savePersona(d, draft), { skipped: !draft.persona })} testID="next">
          Next
        </Button>
      }
    >
      <View role="radiogroup" aria-label="Who's going out" style={{ gap: space[3] }}>
        {PERSONAS.map((p) => (
          <ChoiceCardFor key={p.key} p={p} selected={draft.persona === p.key} onPress={() => update({ persona: p.key })} />
        ))}
      </View>
      {error ? <View style={{ marginTop: space[4] }}><Notice tone="error">{error}</Notice></View> : null}
    </StepPage>
  );
}

function ChoiceCardFor({ p, selected, onPress }: { p: (typeof PERSONAS)[number]; selected: boolean; onPress: () => void }) {
  return <ChoiceCard title={p.title} detail={p.detail} icon={p.icon} tone={p.tone} selected={selected} onPress={onPress} testID={`persona-${p.key}`} />;
}
