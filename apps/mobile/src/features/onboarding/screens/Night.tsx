import { Badge, Button, Chip, ChipRow, Notice, Text, useTheme } from "@tonightly/ui-native";
import { View } from "react-native";
import { AREAS, BUDGET_BANDS, MAX_AREAS, TASTES, toggle } from "../model";
import { useOnboarding } from "../Onboarding";
import { SectionLabel, StepPage } from "../parts";
import { saveNight } from "../save";
import { useStep } from "./useStep";

/** Step 3 of 4 (prototype screen 05, plus taste picks from docs/product/11 screen 6). */
export function NightScreen() {
  const c = useTheme().colors;
  const { draft, update, saveDeps } = useOnboarding();
  const { busy, error, go, skipAll, back } = useStep("night", "/asks");
  const band = BUDGET_BANDS.find((b) => b.key === draft.budget);
  return (
    <StepPage
      step={3}
      testID="night"
      title="Your usual night out"
      lead="Roughly what you spend a head, where you like to go, and what you're into."
      onBack={back}
      onSkip={skipAll}
      bottom={<Button full loading={busy} disabled={busy} onPress={() => go(() => saveNight(saveDeps, draft))} testID="next">Next</Button>}
    >
      <View style={{ padding: 18, borderRadius: 20, backgroundColor: c.surface, borderWidth: 1, borderColor: c.line }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text variant="label">Spend a head</Text>
          <Badge tone="dusk" icon="eyes">Private</Badge>
        </View>
        <Text variant="display" color={band ? "text" : "muted"} style={{ marginTop: 12, marginBottom: 12, fontSize: 30, lineHeight: 36 }} testID="budget-value">
          {band ? band.label : "Pick one"}
        </Text>
        <View role="radiogroup" aria-label="Spend a head" style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {BUDGET_BANDS.map((b) => (
            <Chip key={b.key} selected={draft.budget === b.key} onPress={() => update({ budget: draft.budget === b.key ? null : b.key })}>{b.label}</Chip>
          ))}
        </View>
        <Text variant="caption" color="muted" style={{ marginTop: 12 }}>
          {draft.sensitiveConsent === true ? "Crews only see \"fits budget\". Never your number." : "Kept on this phone only. Crews only see \"fits budget\"."}
        </Text>
      </View>

      <SectionLabel>Areas you go out in</SectionLabel>
      <ChipRow label="Areas you go out in">
        {AREAS.map((a) => {
          const on = draft.areas.includes(a.slug);
          return (
            <Chip key={a.slug} selected={on} icon={on ? "map-pin" : undefined} onPress={() => update((cur) => ({ areas: toggle(cur.areas, a.slug, MAX_AREAS) }))}>
              {a.name}
            </Chip>
          );
        })}
      </ChipRow>
      {draft.areas.length >= MAX_AREAS ? <Text variant="caption" color="muted" style={{ marginTop: 8 }}>{`Up to ${MAX_AREAS} areas.`}</Text> : null}

      <SectionLabel>What you're into</SectionLabel>
      <ChipRow label="What you're into">
        {TASTES.map((t) => (
          <Chip key={t.key} selected={draft.tastes.includes(t.key)} selectedLook="soft" icon={draft.tastes.includes(t.key) ? "heart" : undefined}
            onPress={() => update((cur) => ({ tastes: toggle(cur.tastes, t.key) }))}>
            {t.label}
          </Chip>
        ))}
      </ChipRow>
      <Text variant="caption" color="muted" style={{ marginTop: 8 }}>Pick a few, or none. Tilly learns as you go.</Text>
      {error ? <View style={{ marginTop: 12 }}><Notice tone="error">{error}</Notice></View> : null}
    </StepPage>
  );
}
