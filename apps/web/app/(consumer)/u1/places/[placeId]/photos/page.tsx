import { loadU1, scenarioOf } from "../../../../_lib/u1/load";
import { PlacePhotosView } from "../../../PlaceDataView";

type SP = Record<string, string | string[] | undefined>;

export default async function U1PlacePhotos({ params, searchParams }: { params: Promise<{ placeId: string }>; searchParams: Promise<SP> }) {
  const [{ placeId }, sp] = await Promise.all([params, searchParams]);
  const now = new Date();
  return <PlacePhotosView data={await loadU1(scenarioOf(sp.state), now)} placeId={placeId} now={now} />;
}
