/**
 * "How was it?" from a Plan (B24's link `plan/<id>/take`, B12's route `app/plan/[planId]/take.tsx`):
 * finds the place or event the Plan chose and opens the composer for it, linked to the Plan.
 */
import { Button, space, Text } from "../me/kit";
import { useRouter } from "expo-router";
import { Screen } from "@/src/shell/Screen";
import { useApi } from "@/src/shell/Shell";
import { useLoad } from "../me/data/load";
import { LoadError, Loading, PageHeader } from "../me/ui";
import { Composer } from "./Composer";

export function PlanTake({ planId }: { planId: string }) {
  const router = useRouter();
  const api = useApi();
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
  if (chosen.loading) return <Screen><PageHeader title="Your Take" /><Loading /></Screen>;
  if (chosen.error) return <Screen><PageHeader title="Your Take" /><LoadError message={chosen.error} onRetry={() => void chosen.reload()} /></Screen>;
  if (!chosen.data) {
    return (
      <Screen testID="plan-take-none">
        <PageHeader title="Your Take" />
        <Text variant="body" color="text-2">This plan didn't settle on a place, so there's nothing to review from it. Find the place you went to and write a Take there.</Text>
        <Button variant="secondary" style={{ marginTop: space[4] }} onPress={() => router.replace(`/plan/${planId}` as never)}>Open the plan</Button>
      </Screen>
    );
  }
  return <Composer target={chosen.data} planId={planId} />;
}
