// The Today rows (plan/17 F7, T22, T24). One call to the API gives the rows in order; every card's
// match score and reason come from the one suggestion engine. A row with no data shows its own
// empty line, never an invented number. Draws what the API sent and nothing else.
import { buildTodayStates, failedRowTitle, isMadeUpVenueName, MADE_UP_VENUE, type ResponseOf, type TodayTrendsState } from "@tonightly/contracts";
import { Badge, EventCard, Notice, PlaceCard, Text } from "@tonightly/ui-web";
import Link from "next/link";
import { flagWords } from "@/app/(consumer)/search/model";
import { placeChecked } from "./cards";
import { artFor, artVariant, eventHref, freshness, joinMeta, kindLabel, money, placeHref, whenLabel } from "../lib/format";
import { ButtonLink, ChipLink } from "./links";
import { Section } from "./Section";

export type TodayData = ResponseOf<"getToday">;
type Card = TodayData["rows"][number]["cards"][number];

/**
 * The engine's reason, only when the engine ranked the card. No percentage (U33): the score runs from
 * 0 to 1 and was printed as one, so a good pick read "0% match".
 */
export function matchLine(c: Pick<Card, "match">): string | undefined {
  if (!c.match) return undefined;
  return c.match.reason || undefined;
}

/** "Sold out", "Hours not checked yet", then when we last checked. Said on every card, never dropped. */
export function careLine(c: Pick<Card, "kind" | "flags" | "checkedAt">, now: Date): string {
  const check = c.kind === "place" ? placeChecked({ lastVerified: c.checkedAt ?? null, lastSeen: null }, now).text : freshness(c.checkedAt, "event", now).text;
  return [...new Set([...c.flags.map(flagWords), check])].join(" · ");
}

function TodayCardView({ c, now }: { c: Card; now: Date }) {
  const why = matchLine(c);
  const facts = (
    <>
      <Text variant="caption" color="muted" as="p">{careLine(c, now)}</Text>
      {c.facts.length ? <Text variant="caption" color="muted" as="p">{c.facts.join(" · ")}</Text> : null}
    </>
  );
  if (c.kind === "event") {
    return (
      <div className="c-today-card">
        <EventCard
          when={c.startsAt ? whenLabel(c.startsAt, now) : "Time not listed"}
          name={c.name}
          where={c.area ?? kindLabel(c.category, null)}
          price={c.priceFromKes === 0 ? "Free entry" : c.priceFromKes !== null ? `From ${money(c.priceFromKes * 100, "KES")}` : "Price not listed"}
          art={artFor(c.category, null)}
          artVariant={artVariant(c.id)}
          href={eventHref({ id: c.id, title: c.name })}
          badges={why ? <Badge tone="glow" icon="sparkle" iconWeight="fill">{why}</Badge> : null}
        />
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
        badges={isMadeUpVenueName(c.name) ? <Badge tone="new">{MADE_UP_VENUE}</Badge> : null}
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

export function TodayRows({ data, now, base = "/", areaId, areaName }: { data: TodayData; now: Date; base?: string; areaId?: string; areaName?: string | null }) {
  const area = areaId ? `&area=${areaId}` : "";
  const here = `${base}?chip=${data.chip}${area}`;
  const states = buildTodayStates({ data, now, areaName: areaId ? areaName : null });
  const { trends, quiet } = states;
  return (
    <>
      <nav className="c-hero-chips" aria-label="When" style={{ marginTop: "1.5rem" }}>
        {data.chips.map((ch) => (
          <ChipLink key={ch.key} href={`${base}?chip=${ch.key}${area}`} selected={ch.key === data.chip} size="sm" prefetch={false}>{ch.label}</ChipLink>
        ))}
      </nav>
      {states.errorBanner ? (
        <div data-state="today-error" style={{ marginTop: "1rem" }}>
          <Notice tone="error">{states.errorBanner} <Link href={here}>Try again</Link></Notice>
        </div>
      ) : null}
      {data.advisories.map((a) => <Notice key={a.id} tone="warning">{a.message}</Notice>)}
      {data.rows.map((row) => {
        if (trends.state === "paused" && trends.rowKey === row.key) {
          return (
            <Section key={row.key} id={`today-${row.key}`} title={row.title}>
              <div className="tn-card" data-state="today-paused" style={{ padding: "1rem" }}>
                <Text variant="title-3" as="h3">{trends.title}</Text>
                <Text variant="body" color="text-2" as="p">{trends.body}</Text>
                <div style={{ marginTop: "0.75rem" }}><ButtonLink href="/explore" size="sm" prefetch={false}>{trends.action}</ButtonLink></div>
              </div>
            </Section>
          );
        }
        if (!states.rows.includes(row)) return null;
        return (
          <Section key={row.key} id={`today-${row.key}`} title={row.title}>
            <TrendLine trends={trends} rowKey={row.key} />
            {row.failed ? (
              <Notice tone="warning"><strong>{failedRowTitle(row)}</strong> We can&apos;t load this row right now. <Link href={here}>Try again</Link>.</Notice>
            ) : row.cards.length ? (
              <div className="c-scroller">{row.cards.map((c) => <TodayCardView key={`${c.kind}-${c.id}`} c={c} now={now} />)}</div>
            ) : (
              <p className="c-muted">{row.empty}</p>
            )}
          </Section>
        );
      })}
      {quiet ? (
        <div className="tn-card" data-state="today-empty" style={{ marginTop: "2rem", padding: "1rem" }}>
          <Text variant="title-3" as="h2">{quiet.title}</Text>
          <Text variant="body" color="text-2" as="p">{quiet.body}</Text>
          <div style={{ marginTop: "0.75rem" }}>
            <ButtonLink href={`${base}?chip=${data.chip}`} size="sm" prefetch={false}>{quiet.action}</ButtonLink>
          </div>
        </div>
      ) : null}
    </>
  );
}

/** Shown while the rows load (the page streams it) and when the whole call fails. */
export function TodayLoading() {
  return <p className="c-muted" role="status" aria-live="polite" style={{ marginTop: "2rem" }}>Loading tonight&apos;s picks…</p>;
}
export function TodayError({ retry = "/" }: { retry?: string }) {
  return (
    <div style={{ marginTop: "2rem" }}>
      <Notice tone="warning">We can&apos;t reach our listings right now. <Link href={retry}>Try again</Link> in a moment.</Notice>
    </div>
  );
}
