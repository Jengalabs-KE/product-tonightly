import { Button, Chip, ChipRow, Notice, SegmentedControl, space } from "../../me/kit";
import { useRouter } from "expo-router";
import { useRef, useState } from "react";
import { View } from "react-native";
import { messageFor, stillSignedIn } from "@/src/shell/api";
import { ConsentCard } from "@/src/shell/ConsentCard";
import { C_PER } from "@/src/shell/consents";
import { useShell } from "@/src/shell/Shell";
import { AREAS, BUDGET_BANDS, MAX_AREAS, TASTES, toggle, type BudgetKey } from "../model";
import { useOnboarding } from "../Onboarding";
import { answerConsent, saveTaste } from "../save";
import { AuthPage, Label, TasteTile, TextLink } from "../v3";
import { perPerson, useSignedInGuard, useStepNote } from "./useStep";

/**
 * Prototype v3 `taste` (T7): what you like, a usual budget, your areas. Short and skippable; change it
 * any time in Me. The tiles become the starting taste profile (PUT /me/taste), which shapes the match
 * scores only with the personalisation yes, asked here with the exact C-PER words (docs/legal/07).
 */
export const TasteScreen = perPerson(function TasteScreen() {
  const router = useRouter();
  const { session } = useShell();
  const { draft, update, saveDeps, inOrder } = useOnboarding();
  const [per, setPer] = useState<boolean | null>(null);
  const [perBusy, setPerBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);
  useSignedInGuard();
  useStepNote("taste");

  const answer = async (yes: boolean) => {
    if (!saveDeps || perBusy) return;
    setPerBusy(true);
    setError(null);
    try {
      // In turn, also when the page was left and opened again: a slow yes never lands after the no that followed it.
      await inOrder(() => answerConsent(saveDeps, C_PER, yes));
      setPer(yes);
    } catch (e) {
      setError(messageFor(e));
    } finally {
      setPerBusy(false);
    }
  };

  const next = async () => {
    if (!saveDeps || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      // With nothing picked no call checks this: still the person who tapped Next, before anything is kept and before going on.
      stillSignedIn(session, saveDeps.userId);
      await saveTaste(saveDeps, draft);
      stillSignedIn(session, saveDeps.userId);
      router.push("/needs");
    } catch (e) {
      setError(messageFor(e));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  return (
    <AuthPage
      testID="taste"
      title="What's your kind of night?"
      lead="Pick a few. Change it any time in Me, Interests."
      onBack={router.canGoBack() ? () => router.back() : undefined}
      right={<TextLink testID="taste-skip" onPress={() => router.push("/moved?skipped=2")}>Skip</TextLink>}
      bottom={<Button full loading={busy} disabled={busy} onPress={() => void next()} testID="next">Next</Button>}
    >
      <View role="group" aria-label="What you like" style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2] }}>
        {TASTES.map((t) => (
          <TasteTile key={t.key} label={t.label} icon={t.icon} selected={draft.tastes.includes(t.key)} testID={`taste-${t.key}`}
            onPress={() => update((cur) => ({ tastes: toggle(cur.tastes, t.key) }))} />
        ))}
      </View>

      <Label>Usual spend each (KSh)</Label>
      <SegmentedControl label="Usual spend each" value={draft.budget ?? ""}
        options={BUDGET_BANDS.map((b) => ({ value: b.key, label: b.short }))}
        onChange={(v) => update({ budget: draft.budget === v ? null : (v as BudgetKey) })} />

      <Label>Your areas</Label>
      <ChipRow label="Your areas">
        {AREAS.map((a) => (
          <Chip key={a.slug} selected={draft.areas.includes(a.slug)} onPress={() => update((cur) => ({ areas: toggle(cur.areas, a.slug, MAX_AREAS) }))}>{a.name}</Chip>
        ))}
      </ChipRow>

      <View style={{ marginTop: space[6] }}>
        <ConsentCard words={C_PER} icon="sparkle" answer={per} busy={perBusy} onAnswer={(y) => void answer(y)} />
      </View>
      {error ? <View style={{ marginTop: space[3] }}><Notice tone="error">{error}</Notice></View> : null}
    </AuthPage>
  );
});
