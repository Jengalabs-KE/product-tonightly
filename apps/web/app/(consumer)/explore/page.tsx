// Explore. Two pages behind one address, chosen by a server setting (exploreSource() in lib/config.ts):
// - unset (the default): the place search /explore has always been (places-explore.tsx), unchanged;
// - "fixtures": the new Explore (time switch, kinds, list or map, why lines and sources) on a fixture
//   reply, read through loadExplore(), until the real Explore route exists.
import type { Metadata } from "next";
import { exploreSource } from "@/src/consumer/lib/config";
import { ExploreView } from "./ExploreView";
import { loadExplore } from "./load";
import { parse, toRequest } from "./model";
import { PlacesExplore, placesMetadata, type RawSP } from "./places-explore";

export const revalidate = 300;

export async function generateMetadata({ searchParams }: { searchParams: Promise<RawSP> }): Promise<Metadata> {
  const raw = await searchParams;
  if (exploreSource() !== "fixtures") return placesMetadata(raw);
  // The fixture's cards are made up: never indexed.
  return {
    title: "Explore Nairobi",
    description: "Things to do in Nairobi now, today, tonight and this weekend, each with its source and why it is here.",
    alternates: { canonical: "/explore" },
    robots: { index: false, follow: false },
  };
}

export default async function ExplorePage({ searchParams }: { searchParams: Promise<RawSP> }) {
  const raw = await searchParams;
  if (exploreSource() !== "fixtures") return PlacesExplore({ raw });
  const now = new Date();
  const s = parse(raw, now);
  const data = await loadExplore(toRequest(s, now), now);
  return <ExploreView s={s} data={data} now={now} />;
}
