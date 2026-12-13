// The Takes tab and the ratings rows on a place page, from the real Takes routes.
import { Badge, EmptyState, Notice, Text } from "@tonightly/ui-web";
import { dayLabel } from "@/src/consumer/lib/format";
import { ButtonLink } from "@/src/consumer/components/links";
import type { Take } from "../takes/_lib/takes";
import { FriendsRatingValue, PlaceTakesLive } from "../takes/_components/PlaceTakesLive";
import { byline, checkedText, excerptsTitle, outsideDetail, outsideValue, ratingsLink, stars, type OutsideCard, type RatingsCard, type TakeCard } from "./takes";

const VERIFIED: Record<TakeCard["verification"]["level"], string | null> = {
  v0: null,
  v1: "Checked in",
  v2: "Booked through Plansy",
  v3: "Receipt checked",
};

export function TakesPanel({ takes, full, placeId, failed, outside }: { takes: TakeCard[]; full?: Take[]; placeId?: string; failed: boolean; outside?: OutsideCard | null }) {
  const extra = outside?.excerpts.length ? <OutsideExcerpts outside={outside} /> : null;
  if (failed) {
    return (
      <>
        <Notice tone="warning">Takes can&apos;t load right now. Try again in a minute.</Notice>
        {extra}
      </>
    );
  }
  if (takes.length === 0) {
    return (
      <>
        <EmptyState kind="quiet-feed" title="No takes yet." body="Been here? Takes are short reviews from people who went. A Take takes 20 seconds." />
        {extra}
      </>
    );
  }
  return (
    <>
      {placeId && full && full.length ? <PlaceTakesLive placeId={placeId} initial={full} /> : <TakesList takes={takes} />}
      {extra}
    </>
  );
}

/** Short outside excerpts, each credited with the fixed line and the source; never a reviewer's name. */
export function OutsideExcerpts({ outside }: { outside: OutsideCard }) {
  const detail = outsideDetail(outside);
  return (
    <section aria-label={excerptsTitle(outside)} style={{ marginTop: "1rem" }}>
      <Text variant="label" as="h3">{excerptsTitle(outside)}</Text>
      {detail ? <Text variant="caption" color="muted" as="p">{detail}. Not part of the Plansy rating.</Text> : null}
      <ul className="c-stack" style={{ listStyle: "none", margin: "0.5rem 0 0", padding: 0 }}>
        {outside.excerpts.map((e, i) => (
          <li key={i} className="c-panel-flat">
            <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", flexWrap: "wrap" }}>
              <Text variant="label" as="span">{e.author}</Text>
              {e.rating !== null ? <Badge tone="glass" icon="star">{e.rating.toFixed(0)}</Badge> : null}
              {checkedText(e.date) ? <Text variant="caption" color="muted" as="span">{checkedText(e.date)}</Text> : null}
            </div>
            <Text variant="body" as="p" style={{ marginTop: 6, whiteSpace: "pre-line" }}>{e.text}</Text>
          </li>
        ))}
      </ul>
    </section>
  );
}

function TakesList({ takes }: { takes: TakeCard[] }) {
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

export function RatingsRows({ ratings, failed, placeId }: { ratings: RatingsCard | null; failed: boolean; placeId?: string }) {
  const t = ratings?.tonightly;
  const o = ratings?.outside ?? null;
  const link = ratingsLink(ratings);
  return (
    <>
      <div className="c-ratings" style={{ marginTop: "0.75rem" }}>
        <div className="c-rating">
          <Text variant="caption" color="muted" as="p">Friends</Text>
          <Text variant="label" as="p">{ratings?.friends ? `${stars(ratings.friends.rating)} from ${ratings.friends.count}` : placeId ? <FriendsRatingValue placeId={placeId} /> : "Sign in to see friends' ratings"}</Text>
        </div>
        <div className="c-rating">
          <Text variant="caption" color="muted" as="p">Plansy</Text>
          <Text variant="label" as="p">
            {failed || !t ? "Can't load right now" : t.state === "rated" && t.rating !== null ? `${stars(t.rating)} from ${t.count} takes` : t.count ? t.label : "No takes yet"}
          </Text>
        </div>
        {o ? (
          <div className="c-rating" data-source="outside">
            <Text variant="caption" color="muted" as="p">{o.label}</Text>
            <Text variant="label" as="p">{outsideValue(o)}</Text>
            {outsideDetail(o) ? <Text variant="caption" color="muted" as="p">{outsideDetail(o)}</Text> : null}
          </div>
        ) : null}
      </div>
      {link ? (
        <div className="c-mini-actions" style={{ marginTop: 6 }}>
          <ButtonLink href={link.url} variant="ghost" size="sm" icon="link" external>{link.text}</ButtonLink>
        </div>
      ) : null}
      {ratings?.removedForRules ? (
        <Text variant="caption" color="muted" as="p" style={{ marginTop: 6 }}>We removed {ratings.removedForRules} takes here for breaking our rules.</Text>
      ) : null}
    </>
  );
}
