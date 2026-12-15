import { FreedAlertButton } from "@/src/consumer/components/FreedAlert";
import { u1Places } from "../../../_lib/u1/fixture";
import { loadU1, scenarioOf } from "../../../_lib/u1/load";
import { PlaceErrorView, PlacePageView } from "../../PlaceDataView";

type SP = Record<string, string | string[] | undefined>;

export default async function U1PlacePage({ params, searchParams }: { params: Promise<{ placeId: string }>; searchParams: Promise<SP> }) {
  const [{ placeId }, sp] = await Promise.all([params, searchParams]);
  const now = new Date();
  const data = await loadU1(scenarioOf(sp.state), now);
  // place-error keeps the name the list already showed.
  if (data.status !== "ready") return <PlaceErrorView name={u1Places(now).find((p) => p.id === placeId)?.name ?? null} placeId={placeId} />;
  const name = data.places.find((p) => p.id === placeId)?.name ?? "";
  return <PlacePageView data={data} placeId={placeId} now={now} alert={<FreedAlertButton target={{ kind: "table", placeId }} name={name} />} />;
}
