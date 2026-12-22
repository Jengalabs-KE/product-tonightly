// pu1 (U1 `sources`). Shown only with TONIGHTLY_U1=fixtures until the live source registry route exists.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ExampleData } from "@/src/consumer/components/ExampleData";
import { u1Source } from "@/src/consumer/lib/config";
import { loadU1, scenarioOf } from "../_lib/u1/load";
import { SourcesView } from "./SourcesView";

type SP = Record<string, string | string[] | undefined>;

export const metadata: Metadata = {
  title: "Where the data comes from",
  description: "The sources behind Plansy's places, events and trends, how often each is checked, and which are paused.",
  // The fixture is made up: never indexed.
  robots: { index: false, follow: false },
};

export default async function SourcesPage({ searchParams }: { searchParams: Promise<SP> }) {
  if (u1Source() !== "fixtures") notFound();
  const sp = await searchParams;
  return <><ExampleData /><SourcesView data={await loadU1(scenarioOf(sp.state))} /></>;
}
