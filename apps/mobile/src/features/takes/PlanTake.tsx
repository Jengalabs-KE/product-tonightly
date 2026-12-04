/**
 * "How was it?" from a Plan (B24's link `plan/<id>/take`, B12's route `app/plan/[planId]/take.tsx`):
 * finds the place or event the Plan chose and opens the composer for it, linked to the Plan.
 *
 * Asked once (plan/13 V12): when the person hasn't said whether they went, the screen first asks
 * "Did you go?" and tells the API it asked (so the in-app card does not ask again). "Yes" opens the
 * composer; "No" is kept as the night's answer and nothing is written.
 */
import { Button, space, Text } from "../me/kit";
import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { Screen } from "@/src/shell/Screen";
import { useApi } from "@/src/shell/Shell";
import { useLoad } from "../me/data/load";
import { LoadError, Loading, PageHeader } from "../me/ui";
import { Composer } from "./Composer";
import { DidYouGoQuestion, useDidYouGoClient } from "./DidYouGo";

export function PlanTake({ planId }: { planId: string }) {
  const router = useRouter();
  const api = useApi();
  const dyg = useDidYouGoClient();
  const chosen = useLoad(async () => {
    const { result } = await api.call("getResult", { params: { planId } });
    if (!result.winningPitchId) return null;
    const { pitches } = await api.call("listPitches", { params: { planId } });
    const p = pitches.find((x) => x.id === result.winningPitchId);
    if (!p) return null;
    if (p.placeId) return { kind: "place" as const, id: p.placeId, name: p.target?.name };
    if (p.eventId) return { kind: "event" as const, id: p.eventId, name: p.target?.name };
    return null;
  }, `plan-take:${planId}`);
  // Whether to ask first. If the night can't be read (not decided yet, offline), go straight on:
  // the question is a courtesy, never a wall in front of the composer.
  const night = useLoad(async () => {
    try {
      return (await dyg.night(planId)).me.went;
    } catch {
      return "unknown" as const;
    }
  }, `plan-take-night:${planId}`);
  const [step, setStep] = useState<"ask" | "write" | "didnt">("ask");
  const [busy, setBusy] = useState<"yes" | "no" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const asking = step === "ask" && night.data === null && !!chosen.data;
  const told = useRef(false);
  useEffect(() => {
    if (!asking || told.current) return;
    told.current = true;
    dyg.seen(planId).catch(() => undefined);
  }, [asking, dyg, planId]);

  if (chosen.loading || night.loading) return <Screen><PageHeader title="Your Take" /><Loading /></Screen>;
  if (chosen.error) return <Screen><PageHeader title="Your Take" /><LoadError message={chosen.error} onRetry={() => void chosen.reload()} /></Screen>;
  if (!chosen.data) {
    return (
      <Screen testID="plan-take-none">
        <PageHeader title="Your Take" />
<<<<<<< HEAD
        <Text variant="body" color="text-2">This plan didn't settle on a place, so there's nothing to review from it. Find the place you went to and write a Take there.</Text>
        <Button variant="secondary" style={{ marginTop: space[4] }} onPress={() => router.replace(`/plan/${planId}` as never)}>Open the plan</Button>
=======
        <Text variant="body" color="text-2">This plan didn&apos;t settle on a place, so there&apos;s nothing to review from it. Find the place you went to and write a Take there.</Text>
        <Button variant="secondary" style={{ marginTop: 16 }} onPress={() => router.replace(`/plan/${planId}` as never)}>Open the plan</Button>
>>>>>>> origin/main
      </Screen>
    );
  }
  if (step === "didnt") {
    return (
      <Screen testID="plan-take-didnt">
        <PageHeader title="Your Take" />
        <Text variant="body" color="text-2">Thanks for telling us. Nothing is posted, and we won&apos;t ask about this one again.</Text>
        <Button variant="secondary" style={{ marginTop: 16 }} onPress={() => router.replace(`/plan/${planId}` as never)}>Open the plan</Button>
      </Screen>
    );
  }
  if (asking) {
    const target = { kind: chosen.data.kind, id: chosen.data.id, name: chosen.data.name ?? "the place" };
    const answer = async (went: boolean) => {
      setBusy(went ? "yes" : "no");
      setError(null);
      try {
        await dyg.went(planId, went);
      } catch {
        if (!went) {
          setBusy(null);
          setError("We couldn't save that. Check your connection and try again.");
          return;
        }
      }
      setBusy(null);
      setStep(went ? "write" : "didnt");
    };
    return (
      <Screen testID="plan-take-ask">
        <PageHeader title="Your Take" />
        <View style={{ marginTop: 8 }}>
          <DidYouGoQuestion ask={{ target, title: null }} busy={busy} error={error} onYes={() => void answer(true)} onNo={() => void answer(false)} />
        </View>
      </Screen>
    );
  }
  return <Composer target={chosen.data} planId={planId} />;
}
