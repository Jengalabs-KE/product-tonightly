import { Button, Chip, ChipRow, Notice, Text, useTheme } from "@tonightly/ui-native";
import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { View } from "react-native";
import { useShell } from "@/src/shell/Shell";
import { C_SEN } from "@/src/shell/consents";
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
  const { api } = useShell();
  const { draft, update } = useOnboarding();
  const { busy, error, setError, go, skipAll, back } = useStep("diet", "/night");
  /**
   * Is a profile saved on the server already (before a restart, or before Back from step 3)? Read
   * from the profile itself, each time the screen comes into view, and shown in the chips. Then Skip
   * must not record a "no": the API deletes the saved profile on a C-SEN withdrawal.
   */
  const [alreadySaved, setAlreadySaved] = useState(false);
  const [action, setAction] = useState<"save" | "skip" | null>(null);
  // Chips tapped while the saved profile loads win over it.
  const tappedSinceFocus = useRef(false);
  const pick = (patch: Parameters<typeof update>[0]) => {
    tappedSinceFocus.current = true;
    update(patch);
  };
  useFocusEffect(
    useCallback(() => {
      let live = true;
      tappedSinceFocus.current = false;
      void api
        .call("getMySensitive")
        .then(({ sensitive }) => {
          if (!live || !sensitive) return;
          setAlreadySaved(true);
          if (!tappedSinceFocus.current) update({ diet: [...sensitive.diet, ...sensitive.faithRules], allergies: [...sensitive.allergies] });
        })
        .catch(() => undefined);
      return () => {
        live = false;
      };
    }, [api, update]),
  );
  const agreed = draft.sensitiveConsent === true;
  const picked = draft.diet.length + draft.allergies.length;

  // Save stays as visible as Skip (docs/legal/07 rule 3); without the tick it explains instead of saving.
  const save = () => {
    if (!agreed) {
      setError("Tick the box first to save these, or tap Skip.");
      return;
    }
    // Nothing to keep and nothing kept before: no consent to sensitive data for nothing.
    if (picked === 0 && !alreadySaved) {
      setError("Pick what you never eat, or tap Skip if there's nothing.");
      return;
    }
    setAction("save");
    return go(async (d) => {
      await saveDiet(d, { ...draft, sensitiveConsent: true });
      setAlreadySaved(true);
    }).finally(() => setAction(null));
  };
  // Skip keeps nothing new: the picks are dropped from this phone too. A profile saved earlier stays.
  const skip = () => {
    setAction("skip");
    // Asked again at the moment of Skip, so a tap before the profile loaded (or a failed load) can
    // never record a "no" over a saved profile. If the check fails, nothing is recorded.
    return go(async (d) => {
      const { sensitive } = await d.api.call("getMySensitive");
      if (sensitive) {
        setAlreadySaved(true);
        return;
      }
      await saveDiet(d, { ...draft, sensitiveConsent: false });
    }, { skipped: !alreadySaved })
      .then((ok) => {
        if (ok) update({ diet: [], allergies: [], sensitiveConsent: null });
      })
      .finally(() => setAction(null));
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
        <View style={{ flexDirection: "row", gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Button full variant="secondary" disabled={busy} loading={action === "save"} onPress={save} testID="sen-save">
              {C_SEN.yes}
            </Button>
          </View>
          <View style={{ flex: 1 }}>
            <Button full variant="secondary" disabled={busy} loading={action === "skip"} onPress={skip} testID="sen-skip">{C_SEN.no}</Button>
          </View>
        </View>
      }
    >
      {alreadySaved ? (
        <View style={{ marginBottom: 6 }}>
          <Notice tone="success" icon="check-circle">Your allergies, diet and faith are saved, as shown below. Skip keeps them as they are; Save keeps your changes.</Notice>
        </View>
      ) : null}
      <SectionLabel>Diet and faith</SectionLabel>
      <ChipRow label="Diet and faith">
        {DIETS.map((d) => (
          <Chip key={d.key} selected={draft.diet.includes(d.key)} icon={draft.diet.includes(d.key) ? "check" : undefined}
            onPress={() => pick((cur) => ({ diet: toggle(cur.diet, d.key) }))}>
            {d.label}
          </Chip>
        ))}
      </ChipRow>
      <SectionLabel>Allergies</SectionLabel>
      <View role="group" aria-label="Allergies" style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        {ALLERGENS.map((a) => (
          <AllergenTile key={a.key} label={a.label} selected={draft.allergies.includes(a.key)}
            onPress={() => pick((cur) => ({ allergies: toggle(cur.allergies, a.key) }))} />
        ))}
      </View>
      <View style={{ marginTop: 16, padding: 14, borderRadius: 16, backgroundColor: c["surface-2"], gap: 6 }} testID="sen-words">
        <Text variant="label" heading>{C_SEN.title}</Text>
        <Text variant="caption" color="text-2" style={{ fontSize: 13, lineHeight: 18 }}>{C_SEN.body}</Text>
        <Text variant="caption" color="muted" style={{ fontSize: 13, lineHeight: 18 }}>{`If you skip: ${C_SEN.ifNo}`}</Text>
        <View style={{ marginTop: 6 }}>
          <Checkbox checked={agreed} onChange={(v) => {
            update({ sensitiveConsent: v ? true : null });
            if (v) setError(null);
          }} label={C_SEN.checkbox!} testID="sen-consent" />
        </View>
      </View>
      {picked > 0 && !agreed ? (
        <View style={{ marginTop: 12 }}>
          <Notice tone="dusk" icon="info">Tick the box above to save these. Only you see them; in a group plan, Tilly just filters places and never names who has which allergy.</Notice>
        </View>
      ) : null}
      {error ? <View style={{ marginTop: 12 }}><Notice tone="error">{error}</Notice></View> : null}
    </StepPage>
  );
}
