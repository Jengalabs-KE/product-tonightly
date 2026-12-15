import { loadU1, scenarioOf } from "../../../../_lib/u1/load";
import { PlaceSourcesView } from "../../../PlaceDataView";

type SP = Record<string, string | string[] | undefined>;

export default async function U1PlaceSources({ params, searchParams }: { params: Promise<{ placeId: string }>; searchParams: Promise<SP> }) {
  const [{ placeId }, sp] = await Promise.all([params, searchParams]);
  const now = new Date();
  return <PlaceSourcesView data={await loadU1(scenarioOf(sp.state), now)} placeId={placeId} now={now} />;
}
