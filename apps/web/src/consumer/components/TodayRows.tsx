// The Today rows (plan/17 F7, T22, T24). One call to the API gives the rows in order; every card's
// match score and reason come from the one suggestion engine. A row with no data shows its own
// empty line, never an invented number. Draws what the API sent and nothing else.
import type { ResponseOf } from "@tonightly/contracts";
import { Badge, EventCard, Notice, PlaceCard, Text } from "@tonightly/ui-web";
import Link from "next/link";
import { flagWords } from "@/app/(consumer)/search/model";
import { placeChecked } from "./cards";
import { artFor, artVariant, eventHref, freshness, joinMeta, kindLabel, money, placeHref, whenLabel } from "../lib/format";
import { ChipLink } from "./links";
import { Section } from "./Section";

export type TodayData = ResponseOf<"getToday">;
type Card = TodayData["rows"][number]["cards"][number];

/** "92% match" and the engine's reason, only when the engine ranked the card. */
export function matchLine(c: Pick<Card, "match">): string | undefined {
  if (!c.match) return undefined;
  return `${Math.round(c.match.score)}% match · ${c.match.reason}`;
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
      />
      {facts}
    </div>
  );
}

export function TodayRows({ data, now, base = "/", areaId }: { data: TodayData; now: Date; base?: string; areaId?: string }) {
  const area = areaId ? `&area=${areaId}` : "";
  return (
    <>
      <nav className="c-hero-chips" aria-label="When" style={{ marginTop: "1.5rem" }}>
        {data.chips.map((ch) => (
          <ChipLink key={ch.key} href={`${base}?chip=${ch.key}${area}`} selected={ch.key === data.chip} size="sm" prefetch={false}>{ch.label}</ChipLink>
        ))}
      </nav>
      {data.advisories.map((a) => <Notice key={a.id} tone="warning">{a.message}</Notice>)}
      {data.rows.map((row) => (
        <Section key={row.key} id={`today-${row.key}`} title={row.title}>
          {row.failed ? (
            <Notice tone="warning">We can&apos;t load this row right now. <Link href={`${base}?chip=${data.chip}${area}`}>Try again</Link>.</Notice>
          ) : row.cards.length ? (
            <div className="c-scroller">{row.cards.map((c) => <TodayCardView key={`${c.kind}-${c.id}`} c={c} now={now} />)}</div>
          ) : (
            <p className="c-muted">{row.empty}</p>
          )}
        </Section>
      ))}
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
