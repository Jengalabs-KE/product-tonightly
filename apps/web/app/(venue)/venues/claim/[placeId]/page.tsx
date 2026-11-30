import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ClaimFlow } from "../../../_components/claim/ClaimFlow";
import { claimPlace } from "../../../_lib/server";

type Props = { params: Promise<{ placeId: string }> };
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const place = await claimPlace((await params).placeId);
  return { title: place ? `Claim ${place.name}` : "Claim your venue" };
}

export default async function ClaimPage({ params }: Props) {
  const place = await claimPlace((await params).placeId);
  if (!place) notFound();
  return <ClaimFlow place={place} />;
}
