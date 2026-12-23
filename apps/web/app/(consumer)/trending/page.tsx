// pu1 (U1 `trending`). Shown only with TONIGHTLY_U1=fixtures until a live route serves trend counts
// with their sources and run time. Web Explore keeps its own "Trending now" section (pltrend).
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ExampleData } from "@/src/consumer/components/ExampleData";
import { u1Source } from "@/src/consumer/lib/config";
import { U1_AREAS } from "../_lib/u1/fixture";
import { loadU1, scenarioOf } from "../_lib/u1/load";
import { TrendingView } from "./TrendingView";

type SP = Record<string, string | string[] | undefined>;

export const metadata: Metadata = {
  title: "Trending in Nairobi",
  description: "Places Nairobi is posting about this week, counted from public posts. Counts only, never who posted.",
  robots: { index: false, follow: false },
};

export default async function TrendingPage({ searchParams }: { searchParams: Promise<SP> }) {
  if (u1Source() !== "fixtures") notFound();
  const sp = await searchParams;
  const area = typeof sp.area === "string" && (U1_AREAS as readonly string[]).includes(sp.area) ? sp.area : null;
  const now = new Date();
  return <><ExampleData /><TrendingView data={await loadU1(scenarioOf(sp.state), now)} area={area} now={now} /></>;
}
