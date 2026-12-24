import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ClaimFlow } from "../../../_components/claim/ClaimFlow";
import { claimPlace, claimsOpen } from "../../../_lib/server";

type Props = { params: Promise<{ placeId: string }> };
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [place, open] = await Promise.all([params.then((p) => claimPlace(p.placeId)), claimsOpen()]);
  if (!open) return { title: place?.name ?? "Your venues" };
  return { title: place ? `Claim ${place.name}` : "Claim your venue" };
}

export default async function ClaimPage({ params }: Props) {
  const place = await claimPlace((await params).placeId);
  if (!place) notFound();
  return <ClaimFlow place={place} />;
}
