// One Take, drawn from its data: the public page draws it on the server, the page for friends in the browser.
import type { ReactNode } from "react";
import { Text } from "@tonightly/ui-web";
import { ButtonLink } from "@/src/consumer/components/links";
import { pastDay } from "@/src/consumer/lib/format";
import { composeHref } from "../_lib/compose";
import { takeView, type Take } from "../_lib/takes";

export type TakePhoto = ReturnType<typeof takeView>["photos"][number];

/** `photo` draws one photo: from its address on the public page, asked for as the person otherwise. */
export function TakeArticle({ take: t, photo, name }: { take: Take; photo: (p: TakePhoto) => ReactNode; name?: string | null }) {
  const v = takeView(t);
  return (
    <article className="c-wrap c-narrow c-stack" style={{ paddingTop: "1.5rem", maxWidth: 640 }} data-testid="take-page">
      <div className="c-stack" style={{ gap: "0.25rem" }}>
        <Text variant="caption" color="muted" as="p">{v.who} wrote a Take {name ? <>about <a href={v.placeHref}>{name}</a> </> : null}on {pastDay(t.createdAt)}{v.edited ? " · edited" : ""}</Text>
        <Text variant="title-1" as="h1" aria-label={`${v.stars} stars`}>{"★".repeat(Math.floor(t.overall))}{t.overall % 1 ? "½" : ""} <span className="tn-t-label">{t.overall}/5</span></Text>
        {t.status !== "live" ? <Text variant="label" color="text-2" as="p">{t.status === "removed" ? "Removed: only you see this" : "Only you see this while we check it"}</Text> : null}
        {v.badge ? <Text variant="label" color="text-2" as="p">{v.badge}</Text> : null}
        {v.criteria ? <Text variant="body" color="text-2" as="p">{v.criteria}</Text> : null}
      </div>
      {t.text ? <Text variant="body" as="p" style={{ whiteSpace: "pre-wrap" }}>{t.text}</Text> : null}
      {v.photos.length ? (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))", gap: "0.5rem" }} data-testid="take-photos">
          {v.photos.map((p) => (
            <figure key={p.id} style={{ margin: 0 }}>
              {photo(p)}
              {p.dishTag ? <figcaption className="tn-t-caption" style={{ marginTop: 4 }}>{p.dishTag}</figcaption> : null}
            </figure>
          ))}
        </div>
      ) : null}
      {v.tags.length ? <Text variant="caption" color="muted" as="p">{v.tags.join(" · ")}</Text> : null}
      {v.reactions ? <Text variant="caption" color="muted" as="p">{v.reactions} {v.reactions === 1 ? "reaction" : "reactions"}</Text> : null}
      {t.reply ? (
        <div className="c-soft">
          <Text variant="label" as="p">The venue replied</Text>
          <Text variant="body" color="text-2" as="p">{t.reply.body}</Text>
        </div>
      ) : null}
      <div className="c-wrap-row">
        <ButtonLink href={v.placeHref} variant="secondary" size="sm">See the {t.target.kind === "place" ? "place" : "event"}</ButtonLink>
        <ButtonLink href={composeHref(t.target.kind === "place" ? { kind: "place", id: t.target.placeId } : { kind: "event", id: t.target.eventId })} variant="ghost" size="sm" icon="pencil-simple-line">Write a Take</ButtonLink>
      </div>
    </article>
  );
}

/** A photo's picture, sized by the grid. */
export function TakeImg({ src, alt }: { src: string; alt: string }) {
  return <img src={src} alt={alt} loading="lazy" style={{ width: "100%", aspectRatio: "1 / 1", objectFit: "cover", borderRadius: "var(--radius-md)", display: "block" }} />;
}
