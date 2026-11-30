import { Button, Chip, ChipRow, Notice, Text, useTheme } from "@tonightly/ui-native";
import { View } from "react-native";
import { C_SEN } from "../consents";
import { ALLERGENS, DIETS, toggle } from "../model";
import { useOnboarding } from "../Onboarding";
import { AllergenTile, Checkbox, SectionLabel, StepPage } from "../parts";
import { saveDiet } from "../save";
import { useStep } from "./useStep";

/**
 * Step 2 of 4 (prototype screen 04): diet, faith and allergies. Sensitive data under the Kenya
 * Data Protection Act (s.44-46): saved only with the separate, unticked C-SEN box. Save and Skip
 * are equal buttons; Skip keeps nothing and the app still works.
 */
export function DietScreen() {
  const c = useTheme().colors;
  const { draft, update, saveDeps } = useOnboarding();
  const { busy, error, go, skipAll, back } = useStep("diet", "/night");
  const agreed = draft.sensitiveConsent === true;
  const picked = draft.diet.length + draft.allergies.length;

  const save = () => go(() => saveDiet(saveDeps, { ...draft, sensitiveConsent: true }));
  const skip = () => {
    update({ sensitiveConsent: false });
    return go(() => saveDiet(saveDeps, { ...draft, sensitiveConsent: false }), { skipped: true });
  };

  return (
    <StepPage
      step={2}
      testID="diet"
      title="What do you never eat?"
      lead="Allergies and no-gos, so we never suggest the wrong place."
      onBack={back}
      onSkip={skipAll}
      bottom={
        <View style={{ gap: 8 }}>
          <Checkbox checked={agreed} onChange={(v) => update({ sensitiveConsent: v ? true : null })} label={C_SEN.checkbox!} testID="sen-consent" />
          <View style={{ flexDirection: "row", gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Button full variant="primary" disabled={busy || !agreed} loading={busy && agreed} onPress={save} testID="sen-save"
                label={agreed ? C_SEN.yes : `${C_SEN.yes}. Tick the box first.`}>
                {C_SEN.yes}
              </Button>
            </View>
            <View style={{ flex: 1 }}>
              <Button full variant="secondary" disabled={busy} onPress={skip} testID="sen-skip">{C_SEN.no}</Button>
            </View>
          </View>
        </View>
      }
    >
      <SectionLabel>Diet and faith</SectionLabel>
      <ChipRow label="Diet and faith">
        {DIETS.map((d) => (
          <Chip key={d.key} selected={draft.diet.includes(d.key)} icon={draft.diet.includes(d.key) ? "check" : undefined}
            onPress={() => update((cur) => ({ diet: toggle(cur.diet, d.key) }))}>
            {d.label}
          </Chip>
        ))}
      </ChipRow>
      <SectionLabel>Allergies</SectionLabel>
      <View role="group" aria-label="Allergies" style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        {ALLERGENS.map((a) => (
          <AllergenTile key={a.key} label={a.label} selected={draft.allergies.includes(a.key)}
            onPress={() => update((cur) => ({ allergies: toggle(cur.allergies, a.key) }))} />
        ))}
      </View>
      <View style={{ marginTop: 16, padding: 14, borderRadius: 16, backgroundColor: c["surface-2"], gap: 6 }} testID="sen-words">
        <Text variant="label" heading>{C_SEN.title}</Text>
        <Text variant="caption" color="text-2" style={{ fontSize: 13, lineHeight: 18 }}>{C_SEN.body}</Text>
        <Text variant="caption" color="muted" style={{ fontSize: 13, lineHeight: 18 }}>{`If you skip: ${C_SEN.ifNo}`}</Text>
      </View>
      {picked > 0 && !agreed ? (
        <View style={{ marginTop: 12 }}>
          <Notice tone="dusk" icon="info">Tick the box to save these. Only you see them; in a group plan, Tilly just filters places and never names who has which allergy.</Notice>
        </View>
      ) : null}
      {error ? <View style={{ marginTop: 12 }}><Notice tone="error">{error}</Notice></View> : null}
    </StepPage>
  );
}
