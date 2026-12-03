"use client";
// One Explore card: what it is, when, the price, how sure we are, at most two reasons, and its source.
// "Why this?" opens the sheet with every reason that may be shown, each source and "Not for me".
// It runs in the browser because the kit's why line and sheet take callbacks.
import { useState } from "react";
import { Badge, ExploreSourceLine, Text, TrustLabel, WhyLine, WhySheet } from "@tonightly/ui-web";
import { PERSONALISED, SHARED, cardAnchor, type CardView } from "./model";

export type ExploreCardProps = {
  card: CardView;
  /** In the map view: say when a card has no spot on the map. */
  mapView?: boolean;
  /** Start with the why sheet open. */
  defaultWhyOpen?: boolean;
};

export function ExploreCard({ card, mapView, defaultWhyOpen = false }: ExploreCardProps) {
  const [whyOpen, setWhyOpen] = useState(defaultWhyOpen);
  const [hidden, setHidden] = useState(false);
  const first = card.sources[0];
  const more = card.sources.length - 1;

  if (hidden) {
    return (
      <li data-card-hidden={card.id} className="tn-card tn-card-flat" style={{ padding: "0.75rem 1rem", display: "flex", gap: "0.75rem", alignItems: "center", justifyContent: "space-between" }}>
        <Text variant="caption" color="muted" as="p">Hidden: {card.title}</Text>
        <button type="button" className="tn-btn tn-btn-ghost tn-btn-xs" onClick={() => setHidden(false)}>Undo</button>
      </li>
    );
  }

  return (
    <li id={cardAnchor(card.id)} data-card={card.id} data-kind={card.kind} style={{ minWidth: 0 }}>
      <article className="tn-card" style={{ padding: "0.875rem 1rem", display: "flex", flexDirection: "column", gap: "0.375rem", height: "100%" }}>
        <Text variant="overline" color="muted" as="p">{card.kindWord}{card.timeLine ? ` · ${card.timeLine}` : ""}</Text>
        <Text variant="title-3" as="h3">{card.title}</Text>
        {card.subtitle ? <Text variant="body" color="text-2" as="p">{card.subtitle}</Text> : null}
        {card.meta || card.price ? <Text variant="caption" color="muted" as="p">{[card.meta, card.price].filter(Boolean).join(" · ")}</Text> : null}
        <span className="c-wrap-row" style={{ gap: 6 }}>
          <TrustLabel kind={card.trust} />
          {card.flags.map((f) => <Badge key={f} tone="warning" icon="warning">{f}</Badge>)}
          {card.buzz ? <Badge tone="glow">{card.buzz}</Badge> : null}
          {mapView && (card.lat === null || card.lng === null) ? <Badge tone="white">Not on the map</Badge> : null}
        </span>
        <WhyLine reasons={card.reasons} onWhy={() => setWhyOpen(true)} shared={SHARED} personalised={PERSONALISED} />
        {first ? (
          <div data-testid="card-source">
            <ExploreSourceLine source={first.name} checked={first.checked} href={first.href} />
            {more > 0 ? <Text variant="caption" color="muted" as="p">and {more} more {more === 1 ? "source" : "sources"} in Why this?</Text> : null}
          </div>
        ) : null}
        {card.booking ? (
          <div className="c-card-actions">
            <a className="tn-btn tn-btn-secondary tn-btn-xs" href={card.booking.href} target="_blank" rel="noopener noreferrer">
              {card.booking.label}<span className="tn-sr"> for {card.title} (opens in a new tab)</span>
            </a>
          </div>
        ) : null}
      </article>
      <WhySheet
        open={whyOpen} onClose={() => setWhyOpen(false)} reasons={card.reasons} sources={card.sources}
        onNotForMe={() => setHidden(true)} personalised={PERSONALISED} shared={SHARED}
        onPersonalisedChange={() => undefined}
      />
    </li>
  );
}
