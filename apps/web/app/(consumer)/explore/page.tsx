// Explore. Two pages behind one address, chosen by a server setting (exploreSource() in lib/config.ts):
// - unset (the default): the place search /explore has always been (places-explore.tsx), unchanged;
// - "v3": the v3 Explore screens (pb3b) on made-up data, state in the address (v3/nav.ts);
// - "fixtures": the new Explore (time switch, kinds, list or map, why lines and sources) on a fixture
//   reply, read through loadExplore(), until the real Explore route exists.
import type { Metadata } from "next";
import { ExampleData } from "@/src/consumer/components/ExampleData";
import { exploreSource } from "@/src/consumer/lib/config";
import { ExploreTheme } from "./ExploreTheme";
import { ExploreView } from "./ExploreView";
import { parseV3 } from "@tonightly/contracts";
import { loadExplore } from "./load";
import { parse, toRequest } from "./model";
import { PlacesExplore, placesMetadata, type RawSP } from "./places-explore";

// Read on every visit: a hidden listing is gone at once.
export const dynamic = "force-dynamic";

export async function generateMetadata({ searchParams }: { searchParams: Promise<RawSP> }): Promise<Metadata> {
  const raw = await searchParams;
  if (exploreSource() === null) return placesMetadata(raw);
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
  const source = exploreSource();
  if (source === null) return PlacesExplore({ raw });
  if (source === "v3") {
    // Loaded only on this path, so the default Explore first load does not carry the v3 screens.
    const { ExploreV3 } = await import("./v3/ExploreV3");
    return <><ExampleData /><ExploreTheme><ExploreV3 state={parseV3(raw)} /></ExploreTheme></>;
  }
  const now = new Date();
  const s = parse(raw, now);
  const data = await loadExplore(toRequest(s, now), now);
  return <><ExampleData /><ExploreView s={s} data={data} now={now} /></>;
}
