// The Today rows (plan/17 F7, T22, T24). One call to the API gives the rows in order; every card's
// reason comes from the one suggestion engine. Each row keeps to the chosen day, an event shows once, and a
// row with nothing in it is not drawn. Draws what the API sent and nothing else.
import { buildTodayStates, isMadeUpVenueName, type TodayTrendsState } from "@tonightly/contracts";
import { Badge, EventCard, Notice, PlaceCard, Skeleton, Text } from "@tonightly/ui-web";
import Link from "next/link";
import type { ReactNode } from "react";
import { flagWords } from "@/app/(consumer)/search/model";
import { noPrice, oneTag, placeChecked } from "./cards";
import { artFor, artVariant, eventHref, freshness, joinMeta, kindLabel, money, placeHref, whenLabel } from "../lib/format";
import { failedLine, forTheDay, leftOut, quietWords, reasonLeft, type TodayCardData as Card, type TodayData } from "../lib/today";
import { ButtonLink, ChipLink } from "./links";
import { LoadError } from "./LoadError";
import { Section } from "./Section";

export type { TodayData };

/** "Hours not checked yet", then when we last checked. Every warning the tag does not say itself, never dropped. */
export function careLine(c: Pick<Card, "kind" | "flags" | "checkedAt">, now: Date): string {
  const check = c.kind === "place" ? placeChecked({ lastVerified: c.checkedAt ?? null, lastSeen: null }, now).text : freshness(c.checkedAt, "event", now).text;
  return [...new Set([...oneTag(c.flags).rest.map(flagWords), check])].join(" · ");
}

function TodayCardView({ c, now }: { c: Card; now: Date }) {
  const why = reasonLeft(c);
  const { tag } = oneTag([...c.flags, c.kind === "place" && isMadeUpVenueName(c.name) && "made_up"]);
  // A made-up venue is always named as one, also when a warning has the tag.
  const madeUp = c.kind === "place" && isMadeUpVenueName(c.name) && oneTag(c.flags).tag ? oneTag(["made_up"]).tag : null;
  const facts = (
    <>
      <Text variant="caption" color="muted" as="p">{careLine(c, now)}</Text>
      {c.facts.length ? <Text variant="caption" color="muted" as="p">{c.facts.join(" · ")}</Text> : null}
      {madeUp}
    </>
  );
  if (c.kind === "event") {
    return (
      <div className="c-today-card">
        <EventCard
          when={c.startsAt ? whenLabel(c.startsAt, now) : "Time not listed"}
          name={c.name}
          where={c.area ?? kindLabel(c.category, null)}
          price={noPrice(c.flags) ? undefined : c.priceFromKes === 0 ? "Free entry" : c.priceFromKes !== null ? `From ${money(c.priceFromKes * 100, "KES")}` : "Price not listed"}
          art={artFor(c.category, null)}
          artVariant={artVariant(c.id)}
          href={eventHref({ id: c.id, title: c.name })}
          badges={tag}
          width="auto"
        />
        {why ? <Text variant="caption" color="muted" as="p">{why}</Text> : null}
        {facts}
      </div>
    );
  }
  return (
    <div className="c-today-card">
      <PlaceCard
        name={c.name}
        meta={joinMeta([kindLabel(c.category, null), c.area, c.priceFromKes !== null ? `${money(c.priceFromKes * 100, "KES")} a head` : null])}
        art={artFor(c.category, null)}
        artVariant={artVariant(c.id)}
        href={placeHref({ id: c.id, name: c.name })}
        why={why}
        badges={tag}
        width="auto"
      />
      {facts}
    </div>
  );
}

/** The hour the trend counts are from and where they come from; amber when old (PF21 `today-stale`). */
function TrendLine({ trends, rowKey }: { trends: TodayTrendsState; rowKey: TodayData["rows"][number]["key"] }) {
  if (trends.state !== "fresh" && trends.state !== "stale") return null;
  const full = trends.rowKey === rowKey;
  if (!full && !(trends.state === "stale" && trends.tagRowKeys.includes(rowKey))) return null;
  return (
    <div data-state={trends.state === "stale" ? "today-stale" : undefined} style={{ marginBottom: "0.75rem" }}>
      {trends.state === "stale" ? <Badge tone="warning" icon="clock">{trends.tag}</Badge> : null}
      {full ? <Text variant="caption" color={trends.state === "stale" ? "warning" : "muted"} as="p">{trends.line}</Text> : null}
    </div>
  );
}

export function TodayRows({ data: sent, now, base = "/", areaId, areaName, areaPick }: { data: TodayData; now: Date; base?: string; areaId?: string; areaName?: string | null; /** The button that opens the areas: it leads the row of days. */ areaPick?: ReactNode }) {
  const data = forTheDay(sent);
  const others = leftOut(sent, data);
  const area = areaId ? `&area=${areaId}` : "";
  const here = `${base}?chip=${data.chip}${area}`;
  const states = buildTodayStates({ data, now, areaName: areaId ? areaName : null });
  const { trends } = states;
  const failed = data.rows.some((r) => r.failed);
  // A row with nothing in it is not drawn, and one that did not load is named once, above.
  const rows = states.rows.filter((r) => r.cards.length > 0);
  const none = !rows.length && !failed && trends.state !== "paused";
  const quiet = none ? null : states.quiet;
  const empty = quietWords(data.chip, sent.rows.some((r) => r.cards.length > 0));
  const paused = (key: string) => trends.state === "paused" && trends.rowKey === key;
  // The first row drawn sits closer to the days above it.
  const first = data.rows.find((r) => paused(r.key) || rows.includes(r))?.key;
  return (
    <>
      <div className="c-pickrow" style={{ marginTop: "0.75rem" }}>
        {areaPick}
        <nav className="tn-chips tn-chips-scroll" aria-label="When">
          {data.chips.map((ch) => (
            <ChipLink key={ch.key} href={`${base}?chip=${ch.key}${area}`} selected={ch.key === data.chip} size="sm" prefetch={false}>{ch.label}</ChipLink>
          ))}
        </nav>
      </div>
      {states.errorBanner ? (
        <div data-state="today-error" style={{ marginTop: "1rem" }}>
          {rows.length ? <Notice tone="warning">{failedLine(data, states.errorBanner)} <Link className="c-inline-tap" href={here}>Try again</Link></Notice> : <LoadError what="Today" retry={here} />}
        </div>
      ) : null}
      {data.advisories.map((a) => <Notice key={a.id} tone="warning">{a.message}</Notice>)}
      {data.rows.map((row) => {
        if (trends.state === "paused" && paused(row.key)) {
          return (
            <Section key={row.key} id={`today-${row.key}`} title={row.title} first={row.key === first}>
              <div className="tn-card" data-state="today-paused" style={{ padding: "1rem" }}>
                <Text variant="title-3" as="h3">{trends.title}</Text>
                <Text variant="body" color="text-2" as="p">{trends.body}</Text>
                <div style={{ marginTop: "0.75rem" }}><ButtonLink href="/explore" variant="secondary" size="sm" prefetch={false}>{trends.action}</ButtonLink></div>
              </div>
            </Section>
          );
        }
        if (!rows.includes(row)) return null;
        return (
          <Section key={row.key} id={`today-${row.key}`} title={row.title} first={row.key === first}>
            <TrendLine trends={trends} rowKey={row.key} />
            <div className="c-scroller">{row.cards.map((c) => <TodayCardView key={`${c.kind}-${c.id}`} c={c} now={now} />)}</div>
          </Section>
        );
      })}
      {others.length ? (
        <div data-state="today-other-days" style={{ marginTop: "1rem" }}>
          <Text variant="caption" color="muted" as="p">
            At other times: {others.map((c) => [c.name, c.startsAt && whenLabel(c.startsAt, now).replace(" · ", ", "), ...c.flags.map(flagWords)].filter(Boolean).join(", ")).join(" · ")}. <Link className="c-inline-tap" href="/events?when=week" prefetch={false}>See the week&apos;s events</Link>
          </Text>
        </div>
      ) : null}
      {quiet ? (
        <div className="tn-card" data-state="today-empty" style={{ marginTop: "2rem", padding: "1rem" }}>
          <Text variant="title-3" as="h2">{quiet.title}</Text>
          <Text variant="body" color="text-2" as="p">{quiet.body}</Text>
          <div style={{ marginTop: "0.75rem" }}>
            <ButtonLink href={`${base}?chip=${data.chip}`} variant="secondary" size="sm" prefetch={false}>{quiet.action}</ButtonLink>
          </div>
        </div>
      ) : null}
      {none ? (
        <section className="tn-state" data-state="today-quiet" aria-label={empty.title}>
          <Text variant="title-3" as="h2">{empty.title}</Text>
          <Text variant="body" color="text-2">{empty.body}</Text>
          <div className="tn-state-actions">
            <ButtonLink href="/ask" variant="secondary" size="sm" prefetch={false}>{empty.action}</ButtonLink>
            {areaId ? <ButtonLink href={`${base}?chip=${data.chip}`} variant="ghost" size="sm" prefetch={false}>Show all of Nairobi</ButtonLink> : null}
          </div>
        </section>
      ) : null}
    </>
  );
}

/** The shape of the rows while they load: a title and the start of a row of cards, still, at the real sizes. */
export function TodayLoading() {
  return (
    <div role="progressbar" aria-label="Loading tonight's picks" aria-busy="true">
      {[0, 1].map((i) => (
        <div key={i} className={i ? "c-section" : "c-section c-section-first"} aria-hidden>
          <Skeleton width="40%" height={28} />
          <div className="c-scroller" style={{ marginTop: "0.75rem" }}>{[0, 1].map((n) => <Skeleton key={n} height={236} radius="var(--radius-lg)" />)}</div>
        </div>
      ))}
    </div>
  );
}
/** The whole call failed. */
export function TodayError({ retry = "/" }: { retry?: string }) {
  return <LoadError what="Today" retry={retry} />;
}
