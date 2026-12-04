import { Badge, Button, Chip, ChipRow, Notice, radius, space, Text, useTheme } from "../../me/kit";
import { View } from "react-native";
import { AREAS, BUDGET_BANDS, MAX_AREAS, TASTES, toggle } from "../model";
import { useOnboarding } from "../Onboarding";
import { SectionLabel, StepPage } from "../parts";
import { saveNight } from "../save";
import { useStep } from "./useStep";

/** Step 3 of 4 (prototype screen 05, plus taste picks from docs/product/11 screen 6). */
export function NightScreen() {
  const c = useTheme().colors;
  const { draft, update } = useOnboarding();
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
      bottom={<Button full loading={busy} disabled={busy} onPress={() => go((d) => saveNight(d, draft))} testID="next">Next</Button>}
    >
      <View style={{ padding: space[4], borderRadius: radius.lg, backgroundColor: c.card, borderWidth: 0.5, borderColor: c.hair }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text variant="label">Spend a head</Text>
          <Badge tone="dusk" icon="eyes">Private</Badge>
        </View>
        <Text variant="title-1" color={band ? "text" : "muted"} style={{ marginTop: space[3], marginBottom: space[3] }} testID="budget-value">
          {band ? band.label : "Pick one"}
        </Text>
        <ChipRow label="Spend a head">
          {BUDGET_BANDS.map((b) => (
            <Chip key={b.key} selected={draft.budget === b.key} onPress={() => update({ budget: draft.budget === b.key ? null : b.key })}>{b.label}</Chip>
          ))}
        </ChipRow>
        <Text variant="caption" color="muted" style={{ marginTop: space[3] }}>Kept on this phone only. Crews only see "fits budget", never your number.</Text>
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
      {draft.areas.length >= MAX_AREAS ? <Text variant="caption" color="muted" style={{ marginTop: space[2] }}>{`Up to ${MAX_AREAS} areas.`}</Text> : null}

      <SectionLabel>What you're into</SectionLabel>
      <ChipRow label="What you're into">
        {TASTES.map((t) => (
          <Chip key={t.key} selected={draft.tastes.includes(t.key)} selectedLook="soft" icon={draft.tastes.includes(t.key) ? "heart" : undefined}
            onPress={() => update((cur) => ({ tastes: toggle(cur.tastes, t.key) }))}>
            {t.label}
          </Chip>
        ))}
      </ChipRow>
      <Text variant="caption" color="muted" style={{ marginTop: space[2] }}>Pick a few, or none. Tilly learns as you go.</Text>
      {error ? <View style={{ marginTop: space[3] }}><Notice tone="error">{error}</Notice></View> : null}
    </StepPage>
  );
}
