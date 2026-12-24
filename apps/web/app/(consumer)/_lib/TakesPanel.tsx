// The Takes tab and the ratings rows on a place page, from the real Takes routes.
import { Badge, EmptyState, Notice, Text } from "@tonightly/ui-web";
import { pastDay } from "@/src/consumer/lib/format";
import { ButtonLink } from "@/src/consumer/components/links";
import { QuickReactions } from "./QuickReactions";
import { byline, checkedText, excerptsTitle, outsideDetail, outsideValue, ratingsLink, average, stars, takesCount, type DishCard, type OutsideCard, type RatingsCard, type TakeCard } from "./takes";

const VERIFIED: Record<TakeCard["verification"]["level"], string | null> = {
  v0: null,
  v1: "Checked in",
  v2: "Booked through Plansy",
  v3: "Receipt checked",
};

export function TakesPanel({ takes, failed, outside }: { takes: TakeCard[]; failed: boolean; outside?: OutsideCard | null }) {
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
        <EmptyState kind="quiet-feed" title="No takes yet." body="Been here? Takes are short reviews from people who went. Write one here or in the app." />
        {extra}
      </>
    );
  }
  return (
    <>
      <TakesList takes={takes} />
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
              <Text variant="caption" color="muted" as="span">{pastDay(t.createdAt)}{t.editedAt ? " · edited" : ""}</Text>
            </div>
            {t.text ? <Text variant="body" as="p" style={{ marginTop: 6, whiteSpace: "pre-line" }}>{t.text}</Text> : null}
            {t.dishes.length ? <Text variant="caption" as="p" style={{ marginTop: 4 }} data-testid="take-dishes">Had: {t.dishes.join(" · ")}</Text> : null}
            {t.tags.length ? <Text variant="caption" color="muted" as="p" style={{ marginTop: 4 }}>{t.tags.join(" · ")}</Text> : null}
            {t.reply ? (
              <div className="c-soft" style={{ marginTop: 8 }}>
                <Text variant="label" as="p">The venue replied</Text>
                <Text variant="body" color="text-2" as="p" style={{ whiteSpace: "pre-line" }}>{t.reply.body}</Text>
              </div>
            ) : null}
            <QuickReactions takeId={t.id} authorId={t.author?.id ?? null} counts={t.reactions} />
          </li>
        );
      })}
    </ul>
  );
}

export function RatingsRows({ ratings, failed }: { ratings: RatingsCard | null; failed: boolean }) {
  const t = ratings?.tonightly;
  const o = ratings?.outside ?? null;
  const link = ratingsLink(ratings);
  return (
    <>
      <div className="c-ratings" style={{ marginTop: "0.75rem" }}>
        <div className="c-rating">
          <Text variant="caption" color="muted" as="p">Friends</Text>
          <Text variant="label" as="p">{ratings?.friends ? `${average(ratings.friends.rating)} from ${ratings.friends.count}` : "See friends' ratings in the app"}</Text>
        </div>
        <div className="c-rating">
          <Text variant="caption" color="muted" as="p">Plansy</Text>
          <Text variant="label" as="p">
            {failed || !t ? "Can't load right now" : t.state === "rated" && t.rating !== null ? `${average(t.rating)} from ${t.count} takes` : t.count ? t.label : "No takes yet"}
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
        <Text variant="caption" color="muted" as="p" style={{ marginTop: 6 }}>We removed {ratings.removedForRules} {ratings.removedForRules === 1 ? "take" : "takes"} here for breaking our rules in the last 90 days.</Text>
      ) : null}
    </>
  );
}

/** T31 "Popular here": dishes and drinks tagged in Takes, most first. Hidden when there are none. */
export function PopularHere({ dishes }: { dishes: DishCard[] }) {
  if (!dishes.length) return null;
  return (
    <section aria-labelledby="popular-h" data-testid="popular-here">
      <Text variant="title-3" as="h2" id="popular-h">Popular here</Text>
      <Text variant="caption" color="muted" as="p">Dishes and drinks tagged in Takes</Text>
      <ul className="c-wrap-row" style={{ listStyle: "none", margin: "0.5rem 0 0", padding: 0 }}>
        {dishes.map((d) => (
          <li key={d.name} className="c-panel-flat" style={{ minWidth: 140 }}>
            <Text variant="label" as="p">{d.name}</Text>
            <Text variant="caption" color="muted" as="p">{takesCount(d.takes)}</Text>
          </li>
        ))}
      </ul>
    </section>
  );
}
