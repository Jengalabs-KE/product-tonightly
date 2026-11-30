import { Button, Notice } from "@tonightly/ui-native";
import { View } from "react-native";
import { PERSONAS } from "../model";
import { useOnboarding } from "../Onboarding";
import { ChoiceCard, StepPage } from "../parts";
import { savePersona } from "../save";
import { useStep } from "./useStep";

/** Step 1 of 4 (prototype screen 03): who's going out. Sets first picks; changeable any time. */
export function PersonaScreen() {
  const { draft, update, saveDeps } = useOnboarding();
  const { busy, error, go, skipAll } = useStep("persona", "/diet");
  return (
    <StepPage
      step={1}
      testID="persona"
      title="First, who's going out?"
      lead="Pick one. It sets your first picks, and you can change it any time."
      onSkip={skipAll}
      bottom={
        <Button full loading={busy} disabled={busy} onPress={() => go(() => savePersona(saveDeps, draft), { skipped: !draft.persona })} testID="next">
          Next
        </Button>
      }
    >
      <View role="radiogroup" aria-label="Who's going out" style={{ gap: 12 }}>
        {PERSONAS.map((p) => (
          <ChoiceCardFor key={p.key} p={p} selected={draft.persona === p.key} onPress={() => update({ persona: p.key })} />
        ))}
      </View>
      {error ? <View style={{ marginTop: 14 }}><Notice tone="error">{error}</Notice></View> : null}
    </StepPage>
  );
}

function ChoiceCardFor({ p, selected, onPress }: { p: (typeof PERSONAS)[number]; selected: boolean; onPress: () => void }) {
  return <ChoiceCard title={p.title} detail={p.detail} icon={p.icon} tone={p.tone} selected={selected} onPress={onPress} testID={`persona-${p.key}`} />;
}
