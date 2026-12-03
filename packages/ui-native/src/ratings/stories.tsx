// Gallery stories for ratings by source (RS), one per state, in the gallery's Story shape. To show them in the
// gallery (and so in its snapshot and a11y tests), add `...ratingsStories` to the gallery stories (src/gallery).
import type { ReactNode } from "react";
import { CardRating, RatingsBySource } from "./Ratings";
import { RATINGS_STATES } from "./states";

export type RatingsStory = { id: string; group: string; title: string; notes?: string; render: () => ReactNode };

export const ratingsStories: RatingsStory[] = RATINGS_STATES.map((s) => ({
  id: `ratings-${s.id}`,
  group: "Ratings by source",
  title: s.title,
  render: () => (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <CardRating line={s.card} />
      <RatingsBySource state={s.id === "loading" || s.id === "error" || s.id === "empty" ? s.id : "ready"} view={s.view} onRetry={() => {}} onOpenTakes={() => {}} />
    </div>
  ),
}));
