// Search (V26 "Find it fast"): words, Right Now, category and tag chips, filters, list or map, on the
// real search route. Searches are links but not indexed.
import type { Metadata } from "next";
import { serverApi } from "@/src/consumer/lib/server-api";
import { loadSearch } from "./load";
import { parse } from "./model";
import { SearchView } from "./SearchView";

export const dynamic = "force-dynamic";

type RawSP = Record<string, string | string[] | undefined>;

export const metadata: Metadata = {
  title: "Search Nairobi",
  description: "Search places and events in Nairobi: Right Now, chips, tags and filters, as a list or on the map.",
  robots: { index: false, follow: true },
};

export default async function SearchPage({ searchParams }: { searchParams: Promise<RawSP> }) {
  const s = parse(await searchParams);
  const data = await loadSearch(serverApi(60), s);
  return <SearchView s={s} data={data} base="/search" />;
}
