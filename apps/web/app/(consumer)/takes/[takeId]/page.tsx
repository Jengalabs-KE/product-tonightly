// A Take on the web: stars, details, words, photos, tags and the venue's reply. This page asks as a visitor, so it
// draws public Takes only; ./not-found.tsx asks again as the person signed in. Writing one is at /takes/new.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ErrorState, Text } from "@tonightly/ui-web";
import { ButtonLink } from "@/src/consumer/components/links";
import { API_URL_SERVER } from "@/src/consumer/lib/config";
import { viewerHeaders } from "@/src/consumer/lib/server-api";
import { TakeArticle, TakeImg } from "../_components/TakeArticle";
import { loadTake, loadTargetName } from "../_lib/takes";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "A Take on Plansy", robots: { index: false } };

export default async function TakePage({ params }: { params: Promise<{ takeId: string }> }) {
  const { takeId } = await params;
  const r = await loadTake(takeId, API_URL_SERVER, fetch, await viewerHeaders());
  if (r.kind === "not_found") notFound();
  if (r.kind === "error") {
    return (
      <div className="c-wrap c-narrow c-stack" style={{ paddingTop: "2rem" }} data-testid="take-error">
        <Text variant="title-2" as="h1">We can&apos;t load this Take right now</Text>
        <ErrorState kind="broke" />
        <ButtonLink href={`/takes/${takeId}`} variant="secondary">Try again</ButtonLink>
      </div>
    );
  }
  // A plain img: served by our own photo route, sized by the grid.
  const name = await loadTargetName(r.take.target, API_URL_SERVER);
  return <TakeArticle take={r.take} name={name} photo={(p) => <TakeImg src={p.src} alt={p.alt} />} />;
}
