import { Button, Chip, ChipRow, Icon, Notice, SegmentedControl, space, Text, useTheme } from "../../me/kit";
import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { messageFor } from "@/src/shell/api";
import { AVOID_AREAS, FOOD_NEEDS, sameKeys, SPEND_CAPS, toggle, type SpendCapKey } from "../model";
import { useOnboarding } from "../Onboarding";
import { readSaved, saveFoodNeeds, saveNeeds } from "../save";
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

  /** What the account already holds is read once per person; every save waits for it (`inOrder`). */
  const known = useRef<{ limitsSaved: boolean; other: { diet: string[]; allergies: string[] } }>({ limitsSaved: false, other: { diet: [], allergies: [] } });
  const api = saveDeps?.api;
  const userId = saveDeps?.userId;
  useEffect(() => {
    known.current = { limitsSaved: false, other: { diet: [], allergies: [] } };
    if (!api || !userId) return;
    let live = true;
    void inOrder(() => readSaved({ api }))
      .then((s) => {
        if (!live) return;
        known.current = { limitsSaved: s.limits !== null, other: s.other };
        update((cur) => ({
          ...(s.needs && cur.sensitiveConsent === null && cur.pendingNeed === null ? { needs: s.needs, savedNeeds: s.needs, sensitiveConsent: true } : {}),
          ...(s.limits && cur.spendCap === null && cur.avoid.length === 0 ? s.limits : {}),
        }));
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [api, userId, update, inOrder]);

  /** The answers as they are now: a save that waited its turn sends these, not the ones at the tap. */
  const latest = useRef(draft);
  useEffect(() => {
    latest.current = draft;
    // After a no nothing about food is kept here either, so a later yes cannot bring the old needs back.
    if (draft.sensitiveConsent === false) known.current.other = { diet: [], allergies: [] };
  }, [draft]);

  const [saving, setSaving] = useState(false);
  const last = useRef(0);
  /** One save at a time, in order; only the newest is sent. */
  const saveFood = (needs: string[]) => {
    if (!saveDeps) return;
    const mine = ++last.current;
    setSaving(true);
    void inOrder(async () => {
      if (mine !== last.current) return;
      try {
        await saveFoodNeeds(saveDeps, needs, known.current.other);
        update({ savedNeeds: needs });
      } catch {
        // The page says it is not saved, and Done tries again.
      } finally {
        if (mine === last.current) setSaving(false);
      }
    });
  };

  const tap = (key: string) => {
    if (draft.sensitiveConsent === true) {
      const needs = toggle(draft.needs, key);
      update({ needs });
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
      await inOrder(async () => {
        const d = latest.current;
        await saveNeeds(saveDeps, d, known.current);
        if (d.sensitiveConsent === true) update({ savedNeeds: d.needs });
        known.current.limitsSaved ||= d.avoid.length > 0 || d.spendCap !== null;
      });
      router.push("/moved");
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
      right={ticked || limited || (agreed && !saved) ? undefined : <TextLink testID="needs-skip" onPress={() => router.push("/moved?skipped=1")}>Skip</TextLink>}
      bottom={<Button full loading={busy} disabled={busy} onPress={() => void done()} testID="done">Done</Button>}
    >
      {saved && ticked ? (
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
