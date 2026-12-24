// The map (V26): the same search as /search, shown as pins on open map tiles (OpenFreeMap, built
// from OpenStreetMap, no key and no cost). Results with no exact spot are listed under the map.
import type { Metadata } from "next";
import { serverApi } from "@/src/consumer/lib/server-api";
import { loadSearch } from "../search/load";
import { isBlank, parse } from "../search/model";
import { SearchView } from "../search/SearchView";

export const dynamic = "force-dynamic";

type RawSP = Record<string, string | string[] | undefined>;

export const metadata: Metadata = {
  title: "Map of Nairobi",
  description: "Places and events in Nairobi on the map: Right Now, chips, tags and filters.",
  robots: { index: false, follow: true },
};

export default async function MapPage({ searchParams }: { searchParams: Promise<RawSP> }) {
  const raw = await searchParams;
  const s = parse(raw, "map");
  // A bare /map shows what is open right now rather than an empty map.
  const shown = Object.keys(raw).length ? s : { ...s, rightNow: true };
  // With nothing picked ("/map?all=1") the map shows every place: it is never just an invitation.
  const data = await loadSearch(serverApi(60), isBlank(shown) ? { ...shown, kind: "place" } : shown);
  return <SearchView s={shown} data={data} base="/map" />;
}
