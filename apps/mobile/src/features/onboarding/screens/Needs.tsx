import { Button, Chip, ChipRow, Icon, Notice, SegmentedControl, space, Text, useTheme } from "../../me/kit";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { messageFor } from "@/src/shell/api";
import { AVOID_AREAS, FOOD_NEEDS, sameKeys, SPEND_CAPS, toggle, type SpendCapKey } from "../model";
import { useOnboarding } from "../Onboarding";
import { readSaved, saveFoodNeeds, saveNeeds, withSaved, type Food } from "../save";
import { AuthPage, Label, TextLink } from "../v3";
import { perPerson, useSignedInGuard } from "./useStep";

/**
 * Prototype v3 `taste-needs`, `taste-needs-ticked` and `taste-needs-declined` (T38): food needs, the
 * most I'll spend, and where I can't travel to. Food needs are health and belief facts: nothing is
 * ticked at first, and the first one tapped opens the health-facts screen (`/food-consent`) before
 * anything is kept. "Skip" there keeps nothing and sign-up goes on. After the yes, each tap on a food need
 * is saved at once, so the account holds what the page shows. The other two answers are saved at Done.
 */
export const NeedsScreen = perPerson(function NeedsScreen() {
  const router = useRouter();
  const c = useTheme().colors;
  const { draft, update, saveDeps, inOrder } = useOnboarding();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);
  useSignedInGuard();

  /** Saved food needs this page has no chip for (added in Me): sent back with every save. */
  const other = useRef<Food>({ diet: [], allergies: [] });
  /** The answers as they are now: a save that waited its turn sends these, not the ones at the tap. */
  const latest = useRef(draft);
  useEffect(() => {
    latest.current = draft;
    // After a no nothing about food is kept here either, so a later yes cannot bring the old needs back.
    if (draft.sensitiveConsent === false) other.current = { diet: [], allergies: [] };
  }, [draft]);

  const api = saveDeps?.api;
  /** What the account holds, read in turn with the saves. */
  const read = useCallback(async (client: NonNullable<typeof api>) => {
    const s = await readSaved({ api: client });
    other.current = s.other;
    update((cur) => withSaved(cur, s));
    // At once, not at the next render: a Done already waiting its turn sends what the account says now.
    latest.current = { ...latest.current, ...withSaved(latest.current, s) };
    return s;
  }, [update]);
  // Each time the page is opened or come back to: an answer may have changed in Me meanwhile.
  useFocusEffect(useCallback(() => {
    if (api && !latest.current.foodUnsure) void inOrder(() => read(api)).catch(() => undefined);
  }, [api, inOrder, read]));

  /** Back from the health-facts screen after a Save or Skip with no answer: look what was kept. */
  const unsure = draft.foodUnsure && draft.pendingNeed === null;
  const [couldNotLook, setCouldNotLook] = useState(false);
  useEffect(() => {
    if (!api || !unsure) return;
    let live = true;
    void inOrder(() => read(api)).then(
      () => { if (live) setCouldNotLook(false); },
      () => { if (live) setCouldNotLook(true); },
    );
    return () => {
      live = false;
    };
  }, [api, unsure, inOrder, read]);

  const [saving, setSaving] = useState(false);
  const last = useRef(0);
  /** One save at a time, in order; only the newest is sent. */
  const saveFood = (needs: string[]) => {
    if (!saveDeps) return;
    const mine = ++last.current;
    setSaving(true);
    void inOrder(async () => {
      if (mine !== last.current) return;
      // Null until the answer is here: a save that seems to fail may have been kept.
      update({ savedNeeds: null });
      try {
        await saveFoodNeeds(saveDeps, needs, other.current);
        update({ savedNeeds: needs });
      } catch {
        // The page says it is not saved, and Done sends the full answer again.
      } finally {
        if (mine === last.current) setSaving(false);
      }
    });
  };

  const tap = (key: string) => {
    if (draft.sensitiveConsent === true) {
      const needs = toggle(draft.needs, key);
      update({ needs, savedNeeds: null });
      return saveFood(needs);
    }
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
      const blind = draft.foodUnsure;
      const on = await inOrder(async () => {
        let d = latest.current;
        if (blind || d.foodUnsure) {
          const s = await read(saveDeps.api);
          d = { ...d, ...withSaved(d, s) };
          // The account holds a yes this page did not show: the person sees it before going on.
          if (s.consent === true) return false;
        }
        const yes = d.sensitiveConsent === true;
        const same = d.savedNeeds !== null && sameKeys(d.savedNeeds, d.needs);
        // Before it is sent, as for a tap: with no answer, the next Done sends everything again.
        update({ ...(yes && !same ? { savedNeeds: null } : {}), limitsSaved: d.limitsSaved || d.avoid.length > 0 || d.spendCap !== null });
        await saveNeeds(saveDeps, d, other.current);
        if (yes) update({ savedNeeds: d.needs });
        return true;
      });
      if (on) router.push("/moved");
      else setError("We looked at your account. Check your food needs, then tap Done again.");
    } catch (e) {
      setError(messageFor(e));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  const ticked = draft.needs.length > 0;
  const limited = draft.avoid.length > 0 || draft.spendCap !== null;
  const agreed = draft.sensitiveConsent === true;
  const saved = agreed && draft.savedNeeds !== null && sameKeys(draft.savedNeeds, draft.needs);
  return (
    <AuthPage
      testID="needs"
      title="Three quick taps"
      lead="So we can filter places for you. Always tell the venue about an allergy."
      onBack={router.canGoBack() ? () => router.back() : undefined}
      right={ticked || limited || (agreed && !saved) || draft.foodUnsure || draft.limitsSaved ? undefined : <TextLink testID="needs-skip" onPress={() => router.push("/moved?skipped=1")}>Skip</TextLink>}
      bottom={<Button full loading={busy} disabled={busy} onPress={() => void done()} testID="done">Done</Button>}
    >
      {unsure ? (
        couldNotLook ? (
          <Notice tone="error">We couldn't check whether your food needs were saved. Tap Done to look again.</Notice>
        ) : (
          <Notice tone="plain" icon="lock-simple">Checking your food needs…</Notice>
        )
      ) : saved && ticked ? (
        <Notice tone="success" icon="check-circle">Saved, with your yes. Only used to filter. Turn it off any time in Me, Privacy.</Notice>
      ) : saved ? (
        <Notice tone="plain" icon="lock-simple">No food needs saved.</Notice>
      ) : agreed && saving ? (
        <Notice tone="plain" icon="lock-simple">Saving your food needs…</Notice>
      ) : agreed ? (
        <Notice tone="error">Your last change isn't saved yet. Tap Done to try again.</Notice>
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
        {AVOID_AREAS.map((a) => <Chip key={a.slug} selected={draft.avoid.includes(a.slug)} onPress={() => update((cur) => ({ avoid: toggle(cur.avoid, a.slug) }))}>{a.name}</Chip>)}
        <Chip selected={draft.avoid.length === 0} onPress={() => update({ avoid: [] })}>Anywhere is fine</Chip>
      </ChipRow>
      <Text variant="footnote" color="muted" style={{ marginTop: space[2] }}>Your limit and areas count in every plan. Change them any time in Me, Spending and travel.</Text>
      {error ? <View style={{ marginTop: space[3] }}><Notice tone="error">{error}</Notice></View> : null}
    </AuthPage>
  );
});
