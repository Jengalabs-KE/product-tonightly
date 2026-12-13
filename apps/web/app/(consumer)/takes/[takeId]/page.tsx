// A Take on the web (public Takes only): stars, details, words, photos, tags and the venue's reply.
// Anyone with a link can read one; writing one is at /takes/new.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ErrorState, Notice, Text } from "@tonightly/ui-web";
import { ButtonLink } from "@/src/consumer/components/links";
import { API_URL_SERVER } from "@/src/consumer/lib/config";
import { ReactionsBar } from "../_components/ReactionsBar";
import { composeHref } from "../_lib/compose";
import { loadTake, takeView } from "../_lib/takes";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "A Take on Plansy", robots: { index: false } };

export default async function TakePage({ params, searchParams }: { params: Promise<{ takeId: string }>; searchParams?: Promise<{ posted?: string }> }) {
  const { takeId } = await params;
  const posted = (await searchParams)?.posted === "1";
  const r = await loadTake(takeId, API_URL_SERVER);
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
  const t = r.take;
  const v = takeView(t);
  return (
    <article className="c-wrap c-narrow c-stack" style={{ paddingTop: "1.5rem", maxWidth: 640 }} data-testid="take-page">
      {posted ? (
        <Notice tone="success" icon="check">
          <Text variant="label" as="p" data-testid="take-posted">Your Take is up.</Text>
          <Text variant="body" color="text-2" as="p">Friends see it in Takes. You can change it in the app any time.</Text>
        </Notice>
      ) : null}
      <div className="c-stack" style={{ gap: "0.25rem" }}>
        <Text variant="caption" color="muted" as="p">{v.who} wrote a Take{v.edited ? " · edited" : ""}</Text>
        <Text variant="title-1" as="h1" aria-label={`${v.stars} stars`}>{"★".repeat(Math.floor(t.overall))}{t.overall % 1 ? "½" : ""} <span className="tn-t-label">{t.overall}/5</span></Text>
        {v.badge ? <Text variant="label" color="text-2" as="p">{v.badge}</Text> : null}
        {v.criteria ? <Text variant="body" color="text-2" as="p">{v.criteria}</Text> : null}
      </div>
      {t.text ? <Text variant="body" as="p" style={{ whiteSpace: "pre-wrap" }}>{t.text}</Text> : null}
      {v.photos.length ? (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))", gap: "0.5rem" }} data-testid="take-photos">
          {v.photos.map((p) => (
            <figure key={p.id} style={{ margin: 0 }}>
              {/* A plain img: served by our own photo route, sized by the grid. */}
              <img src={p.src} alt={p.alt} loading="lazy" style={{ width: "100%", aspectRatio: "1 / 1", objectFit: "cover", borderRadius: "var(--radius-md)", display: "block" }} />
              {p.dishTag ? <figcaption className="tn-t-caption" style={{ marginTop: 4 }}>{p.dishTag}</figcaption> : null}
            </figure>
          ))}
        </div>
      ) : null}
      {v.tags.length ? <Text variant="caption" color="muted" as="p">{v.tags.join(" · ")}</Text> : null}
      <ReactionsBar initial={t} />
      {t.reply ? (
        <div className="c-soft">
          <Text variant="label" as="p">The venue replied</Text>
          <Text variant="body" color="text-2" as="p">{t.reply.body}</Text>
        </div>
      ) : null}
      <div className="c-wrap-row">
        <ButtonLink href={v.placeHref} variant="secondary" size="sm">See the {t.target.kind === "place" ? "place" : "event"}</ButtonLink>
        {posted ? <ButtonLink href="/takes?tab=yours" variant="ghost" size="sm">All your Takes</ButtonLink> : null}
        <ButtonLink href={composeHref(t.target.kind === "place" ? { kind: "place", id: t.target.placeId } : { kind: "event", id: t.target.eventId })} variant="ghost" size="sm" icon="pencil-simple-line">Write a Take</ButtonLink>
      </div>
    </article>
  );
}
