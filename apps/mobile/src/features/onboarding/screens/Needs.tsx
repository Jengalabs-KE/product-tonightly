import { Button, Chip, ChipRow, Icon, Notice, SegmentedControl, space, Text, useTheme } from "../../me/kit";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { messageFor } from "@/src/shell/api";
import { AVOID_AREAS, FOOD_NEEDS, otherFoodWords, sameKeys, SPEND_CAPS, toggle, underOf, type Draft, type FoodFacts, type SpendCapKey } from "../model";
import { useOnboarding } from "../Onboarding";
import { isFoodChanged, readSaved, saveFoodNeeds, saveNeeds, withSaved } from "../save";
import { AuthPage, Label, TextLink } from "../v3";
import { perPerson, useSignedInGuard, useStepNote } from "./useStep";

/**
 * Prototype v3 `taste-needs`, `taste-needs-ticked` and `taste-needs-declined` (T38): food needs, the
 * most I'll spend, and where I can't travel to. Food needs are health and belief facts: nothing is
 * ticked at first, and the first one tapped opens the health-facts screen (`/food-consent`) before
 * anything is kept. "Skip" there keeps nothing and sign-up goes on. After the yes, each tap on a food need
 * is saved at once, so the account holds what the page shows. The other two answers are saved at Done.
 * A save replaces the food lists on the account, so nothing is saved before they are read, and what has no chip here
 * is shown in words and stays.
 */
export const NeedsScreen = perPerson(function NeedsScreen() {
  const router = useRouter();
  const c = useTheme().colors;
  // A tap, and a save that waited its turn, start from `latest`: the answers as they are now, not as they were drawn.
  const { draft, update, latest, saveDeps, inOrder } = useOnboarding();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);
  useSignedInGuard();
  useStepNote("limits");

  const api = saveDeps?.api;
  /** The account could not be read: said on the page, with a way to try again. */
  const [couldNotLook, setCouldNotLook] = useState(false);
  /** What the account holds, read in turn with the saves. Needs tapped and not saved yet stand; the account says the rest. */
  const read = useCallback(async (client: NonNullable<typeof api>) => {
    const s = await readSaved({ api: client });
    const now = latest();
    const patch = withSaved(now, s);
    const next = { ...now, ...patch };
    // With the yes and nothing saved yet the account holds none: a tap that is not saved stays a tap.
    const theirs = next.sensitiveConsent === true ? (s.needs ?? []) : null;
    const needs = theirs ? FOOD_NEEDS.map((n) => n.key).filter((k) => (now.tapped.includes(k) ? next.needs : theirs).includes(k)) : next.needs;
    // At once, not at the next render: a Done already waiting its turn sends what the account says now.
    update({
      ...patch, needs, held: s.held,
      // A tap the account agrees with by now is done: it must not undo a later change on another phone.
      tapped: theirs ? now.tapped.filter((k) => needs.includes(k) !== theirs.includes(k)) : [],
      under: Object.fromEntries(Object.entries(now.under).filter(([k]) => theirs?.includes(k))),
    });
    setCouldNotLook(false);
    return s;
  }, [update, latest]);
  const look = useCallback((client: NonNullable<typeof api>) => {
    void inOrder(() => read(client)).catch(() => setCouldNotLook(true));
  }, [inOrder, read]);
  // Each time the page is opened or come back to: an answer may have changed in Me meanwhile.
  useFocusEffect(useCallback(() => {
    if (api && !latest().foodUnsure) look(api);
  }, [api, look, latest]));

  /** Back from the health-facts screen after a Save or Skip with no answer: look what was kept. */
  const unsure = draft.foodUnsure && draft.pendingNeed === null;
  useEffect(() => {
    if (api && unsure) look(api);
  }, [api, unsure, look]);

  /**
   * A save that holds the food needs, only ever over what was read. If they changed somewhere else meanwhile, the account
   * is read again and the save goes once more, with what was tapped here. With no answer, what the account holds is not
   * known any more, so the next save reads it first.
   */
  const send = async (client: NonNullable<typeof api>, save: (d: Draft) => Promise<FoodFacts | null>): Promise<void> => {
    const once = async () => {
      // Before it is sent: with no answer, the account may hold the new lists.
      const before = latest();
      if (before.sensitiveConsent === true && before.held) update({ under: underOf(before, before.held) });
      const d = latest();
      const held = await save(d);
      if (held === null) return;
      update({ held, savedNeeds: d.needs });
      if (sameKeys(latest().needs, d.needs)) update({ tapped: [], under: Object.fromEntries(Object.entries(d.under).filter(([k]) => d.needs.includes(k))) });
    };
    try {
      try {
        await once();
      } catch (e) {
        if (!isFoodChanged(e)) throw e;
        await read(client);
        await once();
      }
    } catch (e) {
      if (latest().sensitiveConsent === true) update({ held: null });
      throw e;
    }
  };

  const [saving, setSaving] = useState(false);
  const last = useRef(0);
  /** One save at a time, in order; only the newest is sent. */
  const saveFood = () => {
    if (!saveDeps) return;
    const mine = ++last.current;
    setSaving(true);
    void inOrder(async () => {
      if (mine !== last.current) return;
      try {
        if (latest().held === null) await read(saveDeps.api);
        // Null until the answer is here: a save that seems to fail may have been kept.
        update({ savedNeeds: null });
        await send(saveDeps.api, async (d) => (d.sensitiveConsent === true && d.held ? saveFoodNeeds(saveDeps, d, d.held) : null));
      } catch {
        // The page says it is not saved, and Done sends the full answer again.
      } finally {
        if (mine === last.current) setSaving(false);
      }
    });
  };

  const tap = (key: string) => {
    // From the answers as they are now, not as they were when the button was drawn.
    const now = latest();
    if (now.sensitiveConsent === true) {
      update({ needs: toggle(now.needs, key), savedNeeds: null, tapped: [...new Set([...now.tapped, key])] });
      return saveFood();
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
      const blind = latest().foodUnsure;
      /** The page showed food needs as on when Done was tapped. */
      const agreedHere = latest().sensitiveConsent === true;
      const on = await inOrder(async () => {
        if (blind || latest().foodUnsure) {
          const s = await read(saveDeps.api);
          // The account holds a yes this page did not show: the person sees it before going on.
          if (s.consent === true) return "look";
        } else if (latest().sensitiveConsent === true && latest().held === null) await read(saveDeps.api);
        // Turned off somewhere else: the person sees that before going on.
        if (agreedHere && latest().sensitiveConsent !== true) return "off";
        const d = latest();
        const same = d.savedNeeds !== null && sameKeys(d.savedNeeds, d.needs);
        // Before it is sent, as for a tap: with no answer, the next Done sends everything again.
        update({ ...(d.sensitiveConsent === true && !same ? { savedNeeds: null } : {}), limitsSaved: d.limitsSaved || d.avoid.length > 0 || d.spendCap !== null });
        await send(saveDeps.api, (now) => saveNeeds(saveDeps, now));
        return agreedHere && latest().sensitiveConsent !== true ? "off" : "on";
      });
      if (on === "on") router.push("/moved");
      else if (on === "off") setError("Food needs were turned off somewhere else, so none are saved. Tap one to turn them on again, or tap Done to go on without them. Check your limits too.");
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
  /** Not read yet: no chips, because unticked ones would look like "no allergy". */
  const unread = unsure || (draft.held === null && draft.sensitiveConsent === null);
  /** Saved, with no chip here: shown, so the person sees that it stays. */
  const also = agreed && draft.held ? otherFoodWords(draft.held) : [];
  const saved = agreed && draft.savedNeeds !== null && sameKeys(draft.savedNeeds, draft.needs);
  return (
    <AuthPage
      testID="needs"
      title="Three quick taps"
      lead="So we can filter places for you. Always tell the venue about an allergy."
      onBack={router.canGoBack() ? () => router.back() : undefined}
      right={ticked || also.length > 0 || limited || (agreed && !saved) || draft.foodUnsure || draft.limitsSaved ? undefined : <TextLink testID="needs-skip" onPress={() => router.push("/moved?skipped=1")}>Skip</TextLink>}
      bottom={<Button full loading={busy} disabled={busy} onPress={() => void done()} testID="done">Done</Button>}
    >
      {unread ? (
        couldNotLook ? (
          <View style={{ gap: space[2] }}>
            <Notice tone="error">We couldn't check the food needs on your account, so you can't change them yet. Nothing is lost.</Notice>
            <Button variant="secondary" size="sm" testID="needs-look-again" onPress={() => { setCouldNotLook(false); if (api) look(api); }}>Try again</Button>
          </View>
        ) : (
          <Notice tone="plain" icon="lock-simple">Checking your food needs…</Notice>
        )
      ) : saved && (ticked || also.length > 0) ? (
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
      {unread ? null : (
        <ChipRow label="Food needs">
          {FOOD_NEEDS.map((n) => <Chip key={n.key} selected={draft.needs.includes(n.key)} onPress={() => tap(n.key)}>{n.label}</Chip>)}
        </ChipRow>
      )}
      {also.length > 0 ? <Text variant="footnote" color="muted" style={{ marginTop: space[2] }} testID="needs-also">{`Also saved, and kept: ${also.join(", ")}. Change them in Me, Privacy.`}</Text> : null}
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
