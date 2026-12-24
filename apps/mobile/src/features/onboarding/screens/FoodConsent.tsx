import { Button, Icon, Notice, radius, space, Text, useTheme } from "../../me/kit";
import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { messageFor } from "@/src/shell/api";
import { C_SEN, DPA_RIGHTS } from "@/src/shell/consents";
import { foodFacts, NO_FOOD, sensitiveToNeeds, underOf } from "../model";
import { useOnboarding } from "../Onboarding";
import { Checkbox } from "../parts";
import { answerFoodNeeds, saveFoodNeeds } from "../save";
import { AuthPage } from "../v3";
import { perPerson, useSignedInGuard } from "./useStep";

/**
 * Prototype v3 `health-consent`: its own screen, shown the first time a food need is tapped. The words
 * are docs/legal/07 C-SEN v1 exactly, with its separate unticked box and its Save and Skip as equal
 * buttons (rule 3); v3's shorter wording needs a new C-SEN version in docs/legal/07 first.
 * Save (with the tick): records the yes, ticks the need and saves it. Skip: records the no, clears
 * every food need, saves nothing, and sign-up goes on.
 */
export const FoodConsentScreen = perPerson(function FoodConsentScreen() {
  const router = useRouter();
  const c = useTheme().colors;
  const { draft, update, saveDeps, inOrder } = useOnboarding();
  const [ticked, setTicked] = useState(false);
  const [busy, setBusy] = useState<"save" | "skip" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);
  /** The page was closed while the answer was on its way: it must not move the person a second time. */
  const left = useRef(false);
  useSignedInGuard();
  // However the page closes (its Back, the phone's own back, a swipe): the tapped need is let go.
  useEffect(() => () => {
    left.current = true;
    update({ pendingNeed: null });
  }, [update]);

  const leave = () => (router.canGoBack() ? router.back() : router.replace("/needs"));

  const answer = async (yes: boolean) => {
    if (!saveDeps || inFlight.current) return;
    if (yes && !ticked) {
      setError("Tick the box first to save these, or tap Skip.");
      return;
    }
    inFlight.current = true;
    setBusy(yes ? "save" : "skip");
    setError(null);
    try {
      await inOrder(async () => {
        // Until the answer is here the account may or may not hold this: after Back, the needs page looks (Needs.tsx).
        update({ foodUnsure: true });
        await answerFoodNeeds(saveDeps, yes);
        if (yes) {
          // Sign-up picked up after a restart has no ticks in memory: what was saved before comes back ticked, and
          // what this page has no chip for is kept.
          const { sensitive } = await saveDeps.api.call("getMySensitive");
          const needs = [...new Set([...(sensitive ? sensitiveToNeeds(sensitive) : []), ...draft.needs, ...(draft.pendingNeed ? [draft.pendingNeed] : [])])];
          const under = underOf({ needs, under: draft.under }, foodFacts(sensitive));
          update({ under });
          const held = await saveFoodNeeds(saveDeps, { needs, tapped: [], under }, foodFacts(sensitive));
          update({ held, sensitiveConsent: true, needs, tapped: [], savedNeeds: needs, pendingNeed: null, foodUnsure: false });
        } else {
          update({ held: NO_FOOD, tapped: [], under: {}, sensitiveConsent: false, needs: [], savedNeeds: null, pendingNeed: null, foodUnsure: false });
        }
      });
      if (!left.current) leave();
    } catch (e) {
      setError(messageFor(e));
    } finally {
      inFlight.current = false;
      setBusy(null);
    }
  };

  return (
    <AuthPage
      testID="food-consent"
      title={C_SEN.title}
      onBack={() => {
        // Back is neither a yes nor a no: the tapped need stays unticked and nothing is recorded.
        left.current = true;
        update({ pendingNeed: null });
        leave();
      }}
      bottom={
        <View style={{ gap: space[2] }}>
          <Button full variant="secondary" loading={busy === "save"} disabled={busy !== null} onPress={() => void answer(true)} testID="consent-save">{C_SEN.yes}</Button>
          <Button full variant="secondary" loading={busy === "skip"} disabled={busy !== null} onPress={() => void answer(false)} testID="consent-skip">{C_SEN.no}</Button>
        </View>
      }
    >
      <View style={{ width: space[16], height: space[16], borderRadius: radius.lg, backgroundColor: c["primary-soft"], alignItems: "center", justifyContent: "center", alignSelf: "center" }}>
        <Icon name="bowl-food" size={32} weight="fill" color={c["primary-text"]} />
      </View>
      <Text variant="body" style={{ marginTop: space[4] }} testID="consent-body">{C_SEN.body}</Text>
      <View style={{ marginTop: space[4] }}>
        <Checkbox checked={ticked} onChange={(v) => { setTicked(v); if (v) setError(null); }} label={C_SEN.checkbox ?? ""} testID="consent-tick" />
      </View>
      <Text variant="footnote" color="muted" style={{ marginTop: space[3] }}>{C_SEN.ifNo}</Text>
      {error ? <View style={{ marginTop: space[3] }}><Notice tone="error">{error}</Notice></View> : null}
      <View style={{ marginTop: space[4] }}><Notice tone="dusk" icon="seal-check">{DPA_RIGHTS}</Notice></View>
    </AuthPage>
  );
});
