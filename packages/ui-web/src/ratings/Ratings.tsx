import { Button } from "../components/Button";
import { Text } from "../components/Text";
import type { CardRatingLineLike, RatingLinkLike, RatingRowLike, RatingsBlockStateLike, RatingsBySourceLike } from "./types";

/*
 * RS: ratings by source on the place page (docs/product/06 "Display rules", docs/product/11 F-3 step 3).
 * One row per source, each with its label, count and its own link out. Never one blended number.
 */

export type RatingsBySourceBlockProps = {
  /** ranking.ratingsBlockState(). */
  state: RatingsBlockStateLike;
  /** ranking.ratingsBySource(), or null while loading or after an error. */
  view: RatingsBySourceLike | null;
  /** "Try again" after an error. */
  onRetry?: () => void;
  /** Opens the Takes tab (the Plansy and Friends rows). */
  onOpenTakes?: () => void;
  /** Called before a link out opens, for link-out tracking. */
  onLinkOut?: (link: RatingLinkLike) => void;
};

const TITLE = "Ratings by source";

function LinkOut({ link, onLinkOut }: { link: RatingLinkLike; onLinkOut?: (l: RatingLinkLike) => void }) {
  return (
    <a href={link.href} target="_blank" rel="noopener noreferrer nofollow" className="tn-source" data-part="link-out"
      onClick={() => onLinkOut?.(link)} aria-label={`${link.text} (opens a new tab)`}>
      {link.text}
    </a>
  );
}

function Row({ row, onOpenTakes, onLinkOut }: { row: RatingRowLike; onOpenTakes?: () => void; onLinkOut?: (l: RatingLinkLike) => void }) {
  const ours = row.kind !== "outside";
  const body = (
    <>
      <Text variant="caption" color="muted"><span data-part="source">{row.source}</span></Text>
      <Text variant="title-2"><span aria-hidden data-part="value">{row.valueText ? `${row.valueText} ★` : "—"}</span></Text>
      <Text variant="caption" color="muted">
        <span aria-hidden data-part="count">{[row.countText, row.detail].filter(Boolean).join(" · ")}</span>
      </Text>
      <span className="tn-sr">{row.spoken}</span>
    </>
  );
  return (
    <li data-rating={row.kind} className="tn-card-flat" style={{ listStyle: "none", padding: 12, borderRadius: 16, display: "grid", gap: 2 }}>
      {ours && onOpenTakes ? (
        <button type="button" onClick={onOpenTakes} aria-label={`${row.spoken} Open Takes`}
          style={{ background: "none", border: 0, padding: 0, textAlign: "left", cursor: "pointer", display: "grid", gap: 2, color: "inherit" }}>
          {body}
        </button>
      ) : body}
      {row.link ? <LinkOut link={row.link} onLinkOut={onLinkOut} /> : null}
    </li>
  );
}

/** The place page block: loading, error, empty and ready states. */
export function RatingsBySource({ state, view, onRetry, onOpenTakes, onLinkOut }: RatingsBySourceBlockProps) {
  const title = view?.title ?? TITLE;
  return (
    <section aria-labelledby="tn-ratings-title" data-state={state} aria-busy={state === "loading" || undefined} style={{ display: "grid", gap: 8 }}>
      <Text variant="label" as="h2" id="tn-ratings-title">{title}</Text>
      {state === "loading" ? (
        <div role="status" data-part="loading" style={{ display: "flex", gap: 8 }}>
          {[0, 1].map((i) => <div key={i} className="tn-card-flat" style={{ flex: 1, height: 72, borderRadius: 16 }} aria-hidden />)}
          <span className="tn-sr">Loading ratings</span>
        </div>
      ) : state === "error" || !view ? (
        <div role="alert" data-part="error" style={{ display: "grid", gap: 6 }}>
          <Text variant="body">We couldn't load the ratings.</Text>
          {onRetry ? <Button variant="secondary" size="sm" onClick={onRetry}>Try again</Button> : null}
        </div>
      ) : (
        <>
          {state === "empty" ? (
            <Text variant="body" color="text-2"><span data-part="empty">No ratings yet. Be the first to post a Take.</span></Text>
          ) : null}
          <ul data-part="rows" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))", gap: 8, margin: 0, padding: 0 }}>
            {view.rows.map((r) => (
              <Row key={r.kind} row={r} onOpenTakes={onOpenTakes} onLinkOut={onLinkOut} />
            ))}
          </ul>
          {view.links.length ? (
            <div data-part="links" style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
              {view.links.map((l) => <LinkOut key={l.href} link={l} onLinkOut={onLinkOut} />)}
            </div>
          ) : null}
          <Text variant="caption" color="muted"><span data-part="note">{view.note}</span></Text>
        </>
      )}
    </section>
  );
}

export type CardRatingProps = {
  /** ranking.cardRatingLine(), or null: then nothing is drawn. */
  line: CardRatingLineLike | null | undefined;
};

/** The one rating line on a card: "★ 4.4 Plansy (38)". The source is always in the words. */
export function CardRating({ line }: CardRatingProps) {
  if (!line) return null;
  return (
    <span className="tn-source" data-rating-source={line.source}>
      <span aria-hidden data-part="line">{line.text}</span>
      <span className="tn-sr">{line.spoken}</span>
    </span>
  );
}
