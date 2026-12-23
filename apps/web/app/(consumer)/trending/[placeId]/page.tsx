// PF21 (U1 `trending-why`). Behind the same switch as the trending feed: TONIGHTLY_U1=fixtures, until a
// live route serves counts by source and day.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ExampleData } from "@/src/consumer/components/ExampleData";
import { u1Source } from "@/src/consumer/lib/config";
import { loadU1, scenarioOf } from "../../_lib/u1/load";
import { TrendWhyView } from "../TrendWhyView";

type SP = Record<string, string | string[] | undefined>;

export const metadata: Metadata = { title: "Why it's trending", robots: { index: false, follow: false } };

export default async function TrendWhyPage({ params, searchParams }: { params: Promise<{ placeId: string }>; searchParams: Promise<SP> }) {
  if (u1Source() !== "fixtures") notFound();
  const [{ placeId }, sp] = await Promise.all([params, searchParams]);
  const now = new Date();
  return <><ExampleData /><TrendWhyView data={await loadU1(scenarioOf(sp.state), now)} placeId={placeId} now={now} /></>;
}
