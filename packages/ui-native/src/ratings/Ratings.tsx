import { Linking, View } from "react-native";
import { Pressable } from "../v2/press";
import { Button } from "../components/Button";
import { Text } from "../components/Text";
import { useTheme } from "../theme";
import type { CardRatingLineLike, RatingLinkLike, RatingRowLike, RatingsBlockStateLike, RatingsBySourceLike } from "./types";

/*
 * RS: ratings by source on the place page (docs/product/06 "Display rules", docs/product/11 F-3 step 3).
 * One tile per source, each with its label, count and its own link out. Never one blended number.
 * The app passes ranking.ratingsBySource() and ranking.ratingsBlockState(); the kit decides nothing.
 */

export type RatingsBySourceBlockProps = {
  state: RatingsBlockStateLike;
  view: RatingsBySourceLike | null;
  onRetry?: () => void;
  /** Opens the Takes tab (the Plansy and Friends tiles). */
  onOpenTakes?: () => void;
  /** Called before a link out opens, for link-out tracking. */
  onLinkOut?: (link: RatingLinkLike) => void;
  testID?: string;
};

const TITLE = "Ratings by source";

function open(link: RatingLinkLike, onLinkOut?: (l: RatingLinkLike) => void) {
  onLinkOut?.(link);
  void Linking.openURL(link.href);
}

function LinkOut({ link, onLinkOut }: { link: RatingLinkLike; onLinkOut?: (l: RatingLinkLike) => void }) {
  return (
    <Pressable role="link" aria-label={link.text} onPress={() => open(link, onLinkOut)} hitSlop={14} testID={`link-${link.source}`}>
      <Text variant="caption" color="primary" weight={700}>{link.text}</Text>
    </Pressable>
  );
}

function Tile({ row, onOpenTakes, onLinkOut }: { row: RatingRowLike; onOpenTakes?: () => void; onLinkOut?: (l: RatingLinkLike) => void }) {
  const c = useTheme().colors;
  const words = [row.countText, row.detail].filter(Boolean).join(" · ");
  const inner = (
    <View accessible aria-label={row.spoken} style={{ gap: 2 }}>
      <Text variant="caption" color="muted" testID={`source-${row.kind}`}>{row.source}</Text>
      <Text variant="title-2" heading={false} testID={`value-${row.kind}`}>{row.valueText ? `${row.valueText} ★` : "—"}</Text>
      {words ? <Text variant="caption" color="muted" testID={`count-${row.kind}`}>{words}</Text> : null}
    </View>
  );
  return (
    <View testID={`rating-${row.kind}`} style={{ flexGrow: 1, flexBasis: 120, padding: 12, borderRadius: 16, backgroundColor: c["surface-2"], gap: 6 }}>
      {row.kind !== "outside" && onOpenTakes ? (
        <Pressable role="button" aria-label={`${row.spoken} Open Takes`} onPress={onOpenTakes}>{inner}</Pressable>
      ) : inner}
      {row.link ? <LinkOut link={row.link} onLinkOut={onLinkOut} /> : null}
    </View>
  );
}

/** The place page block: loading, error, empty and ready states. */
export function RatingsBySource({ state, view, onRetry, onOpenTakes, onLinkOut, testID }: RatingsBySourceBlockProps) {
  const c = useTheme().colors;
  return (
    <View testID={testID ?? "ratings-by-source"} aria-busy={state === "loading"} style={{ gap: 8 }}>
      <Text variant="label" heading>{view?.title ?? TITLE}</Text>
      {state === "loading" ? (
        <View role="progressbar" aria-label="Loading ratings" testID="ratings-loading" style={{ flexDirection: "row", gap: 8 }}>
          {[0, 1].map((i) => <View key={i} style={{ flex: 1, height: 72, borderRadius: 16, backgroundColor: c["surface-2"] }} />)}
        </View>
      ) : state === "error" || !view ? (
        <View role="alert" testID="ratings-error" style={{ gap: 6 }}>
          <Text variant="body">We couldn't load the ratings.</Text>
          {onRetry ? <Button variant="secondary" size="sm" onPress={onRetry}>Try again</Button> : null}
        </View>
      ) : (
        <>
          {state === "empty" ? <Text variant="body" color="text-2" testID="ratings-empty">No ratings yet. Be the first to post a Take.</Text> : null}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {view.rows.map((r) => <Tile key={r.kind} row={r} onOpenTakes={onOpenTakes} onLinkOut={onLinkOut} />)}
          </View>
          {view.links.length ? (
            <View testID="ratings-links" style={{ flexDirection: "row", flexWrap: "wrap", gap: 16 }}>
              {view.links.map((l) => <LinkOut key={l.href} link={l} onLinkOut={onLinkOut} />)}
            </View>
          ) : null}
          <Text variant="caption" color="muted" testID="ratings-note">{view.note}</Text>
        </>
      )}
    </View>
  );
}

export type CardRatingProps = {
  /** ranking.cardRatingLine(), or null: then nothing is drawn. */
  line: CardRatingLineLike | null | undefined;
  testID?: string;
};

/** The one rating line on a card: "★ 4.4 Plansy (38)". The source is always in the words. */
export function CardRating({ line, testID }: CardRatingProps) {
  if (!line) return null;
  return (
    <View accessible aria-label={line.spoken} testID={testID} data-rating-source={line.source}>
      <Text variant="caption" color="text-2">{line.text}</Text>
    </View>
  );
}
