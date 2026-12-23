import { Button, Chip, ChipRow, Icon, Notice, SegmentedControl, space, Text, useTheme } from "../../me/kit";
import { useRouter } from "expo-router";
import { useRef, useState } from "react";
import { View } from "react-native";
import { messageFor } from "@/src/shell/api";
import { AVOID_AREAS, FOOD_NEEDS, SPEND_CAPS, toggle, type SpendCapKey } from "../model";
import { useOnboarding } from "../Onboarding";
import { saveNeeds } from "../save";
import { AuthPage, Label, TextLink } from "../v3";
import { useSignedInGuard } from "./useStep";

/**
 * Prototype v3 `taste-needs`, `taste-needs-ticked` and `taste-needs-declined` (T38): food needs, the
 * most I'll spend, and where I can't travel to. Food needs are health and belief facts: nothing is
 * ticked at first, and the first one tapped opens the health-facts screen (`/food-consent`) before
 * anything is kept. "Skip" there keeps nothing and sign-up goes on.
 */
export function NeedsScreen() {
  const router = useRouter();
  const c = useTheme().colors;
  const { draft, update, saveDeps } = useOnboarding();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);
  useSignedInGuard();

  const tap = (key: string) => {
    if (draft.needs.includes(key)) return update((cur) => ({ needs: cur.needs.filter((k) => k !== key) }));
    if (draft.sensitiveConsent === true) return update((cur) => ({ needs: toggle(cur.needs, key) }));
    // No yes yet: ask first; the need is ticked only if the person allows.
    update({ pendingNeed: key });
    router.push("/food-consent");
  };

  const done = async () => {
    if (!saveDeps || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      await saveNeeds(saveDeps, draft);
      router.push("/moved");
    } catch (e) {
      setError(messageFor(e));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  const ticked = draft.needs.length > 0;
  return (
    <AuthPage
      testID="needs"
      title="Three quick taps"
      lead="So we can filter places for you. Always tell the venue about an allergy."
      onBack={router.canGoBack() ? () => router.back() : undefined}
      right={ticked ? undefined : <TextLink testID="needs-skip" onPress={() => router.push("/moved?skipped=1")}>Skip</TextLink>}
      bottom={<Button full loading={busy} disabled={busy} onPress={() => void done()} testID="done">Done</Button>}
    >
      {draft.sensitiveConsent === true && ticked ? (
        <Notice tone="success" icon="check-circle">Saved, with your yes. Only used to filter. Turn it off any time in Me, Privacy.</Notice>
      ) : draft.sensitiveConsent === false ? (
        <Notice tone="plain" icon="lock-simple">Food needs not saved. You said not now, so nothing was kept. You can add them later in Me.</Notice>
      ) : null}

      <Label>Food needs</Label>
      <ChipRow label="Food needs">
        {FOOD_NEEDS.map((n) => <Chip key={n.key} selected={draft.needs.includes(n.key)} onPress={() => tap(n.key)}>{n.label}</Chip>)}
      </ChipRow>
      <View style={{ flexDirection: "row", gap: space[2], alignItems: "flex-start", marginTop: space[2] }}>
        <Icon name="lock-simple" size={16} color={c["text-muted"]} />
        <Text variant="footnote" color="muted" style={{ flex: 1 }}>Allergies are health facts: kept private, used only to filter. Other people see a count, never who set what.</Text>
      </View>

      <Label>Most I'll spend each (KSh)</Label>
      <SegmentedControl label="Most I'll spend each" value={draft.spendCap ?? ""}
        options={SPEND_CAPS.map((s) => ({ value: s.key, label: s.label }))}
        onChange={(v) => update({ spendCap: draft.spendCap === v ? null : (v as SpendCapKey) })} />

      <Label>Can't travel to</Label>
      <ChipRow label="Can't travel to">
        {AVOID_AREAS.map((a) => <Chip key={a.key} selected={draft.avoid.includes(a.key)} onPress={() => update((cur) => ({ avoid: toggle(cur.avoid, a.key) }))}>{a.label}</Chip>)}
        <Chip selected={draft.avoid.length === 0} onPress={() => update({ avoid: [] })}>Anywhere is fine</Chip>
      </ChipRow>
      {error ? <View style={{ marginTop: space[3] }}><Notice tone="error">{error}</Notice></View> : null}
    </AuthPage>
  );
}
