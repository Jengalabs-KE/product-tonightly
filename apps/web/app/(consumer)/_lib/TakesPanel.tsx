// The Takes tab and the ratings rows on a place page, from the real Takes routes.
import { Badge, EmptyState, Notice, Text } from "@tonightly/ui-web";
import { dayLabel } from "@/src/consumer/lib/format";
import { byline, stars, type RatingsCard, type TakeCard } from "./takes";

const VERIFIED: Record<TakeCard["verification"]["level"], string | null> = {
  v0: null,
  v1: "Checked in",
  v2: "Booked through Tonightly",
  v3: "Receipt checked",
};

export function TakesPanel({ takes, failed }: { takes: TakeCard[]; failed: boolean }) {
  if (failed) return <Notice tone="warning">Takes can&apos;t load right now. Try again in a minute.</Notice>;
  if (takes.length === 0) {
    return <EmptyState kind="quiet-feed" title="No takes yet." body="Been here? Takes are short reviews from people who went. Write one in the app." />;
  }
  return (
    <ul className="c-stack" style={{ listStyle: "none", margin: 0, padding: 0 }} aria-label="Takes, newest first">
      {takes.map((t) => {
        const ver = t.verification.badge ?? VERIFIED[t.verification.level];
        return (
          <li key={t.id} className="c-panel-flat">
            <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", flexWrap: "wrap" }}>
              <Text variant="label" as="span">{byline(t)}</Text>
              <Badge tone="dusk" icon="star">{stars(t.overall)}</Badge>
              {ver ? <Badge tone="success" icon="seal-check">{ver}</Badge> : null}
              <Text variant="caption" color="muted" as="span">{dayLabel(t.createdAt)}{t.editedAt ? " · edited" : ""}</Text>
            </div>
            {t.text ? <Text variant="body" as="p" style={{ marginTop: 6, whiteSpace: "pre-line" }}>{t.text}</Text> : null}
            {t.tags.length ? <Text variant="caption" color="muted" as="p" style={{ marginTop: 4 }}>{t.tags.join(" · ")}</Text> : null}
          </li>
        );
      })}
    </ul>
  );
}

export function RatingsRows({ ratings, failed }: { ratings: RatingsCard | null; failed: boolean }) {
  const t = ratings?.tonightly;
  return (
    <>
      <div className="c-ratings" style={{ marginTop: "0.75rem" }}>
        <div className="c-rating">
          <Text variant="caption" color="muted" as="p">Friends</Text>
          <Text variant="label" as="p">{ratings?.friends ? `${stars(ratings.friends.rating)} from ${ratings.friends.count}` : "See friends' ratings in the app"}</Text>
        </div>
        <div className="c-rating">
          <Text variant="caption" color="muted" as="p">Tonightly</Text>
          <Text variant="label" as="p">
            {failed || !t ? "Can't load right now" : t.state === "rated" && t.rating !== null ? `${stars(t.rating)} from ${t.count} takes` : t.count ? t.label : "No takes yet"}
          </Text>
        </div>
      </div>
      {ratings?.removedForRules ? (
        <Text variant="caption" color="muted" as="p" style={{ marginTop: 6 }}>We removed {ratings.removedForRules} takes here for breaking our rules.</Text>
      ) : null}
    </>
  );
}
