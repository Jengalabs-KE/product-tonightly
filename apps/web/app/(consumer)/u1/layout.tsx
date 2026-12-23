// pu1b: the full-data place and event screens, on a made-up fixture. Shown only with TONIGHTLY_U1=fixtures
// until a live route gives per-fact sources, photo credits and run times; never indexed. The live
// /places and /events pages are unchanged.
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { ExampleData } from "@/src/consumer/components/ExampleData";
import { u1Source } from "@/src/consumer/lib/config";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function U1Layout({ children }: { children: ReactNode }) {
  if (u1Source() !== "fixtures") notFound();
  return <><ExampleData />{children}</>;
}
