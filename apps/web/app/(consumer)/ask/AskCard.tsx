"use client";
// One card of Tilly's answer: what it is, when, the price, how sure we are, why it fits, and every source.
// The sources are not optional here: a card without one never reaches this component (model.ts).
import { Badge, ExploreSourceLine, Text, TrustLabel } from "@tonightly/ui-web";
import { ButtonLink } from "@/src/consumer/components/links";
import { SaveButton } from "@/src/consumer/components/PlaceActions";
import type { CardView } from "./model";
import "./ask.css";

export function AskCard({ card }: { card: CardView }) {
  return (
    <article className="tn-card" data-card={card.id} data-origin={card.ours ? "ours" : "web"} style={{ padding: "0.875rem 1rem", display: "flex", flexDirection: "column", gap: "0.375rem", height: "100%" }}>
      <Text variant="overline" color="muted" as="p">{card.kindLine}{card.when ? ` · ${card.when}` : ""}</Text>
      <Text variant="title-3" as="h3">{card.title}</Text>
      {card.meta || card.price ? <Text variant="caption" color="muted" as="p">{[card.meta, card.price].filter(Boolean).join(" · ")}</Text> : null}
      <span className="c-wrap-row" style={{ gap: 6 }}>
        <TrustLabel kind={card.trust} />
        {card.cautions.map((c) => <Badge key={c} tone="warning" icon="warning" className="tn-badge-wrap">{c}</Badge>)}
      </span>
      <Text variant="caption" color="muted" as="p">{card.checked ?? "Not checked"}</Text>
      {card.why ?<Text variant="body" color="text-2" as="p">{card.why}</Text> : null}
      <div data-testid="card-sources" className="c-ask-sources" style={{ display: "flex", flexDirection: "column", gap: "0.125rem" }}>
        {card.sources.map((s, i) => <ExploreSourceLine key={`${s.name}-${i}`} source={s.name} checked={s.checked} href={s.href} />)}
      </div>
      <div className="c-card-actions">
        {card.planHref ? <ButtonLink href={card.planHref} variant="secondary" size="xs" icon="users-three">Plan this</ButtonLink> : null}
        {card.ticketsHref ? <ButtonLink href={card.ticketsHref} variant="ghost" size="xs" icon="ticket" external>Get tickets</ButtonLink> : null}
        {card.detailHref ? <ButtonLink href={card.detailHref} variant="ghost" size="xs" icon="fork-knife" prefetch={false}>{card.detailLabel}</ButtonLink> : null}
        {card.messageHref ? <ButtonLink href={card.messageHref} variant="ghost" size="xs" icon="whatsapp-logo" external>Message the venue</ButtonLink> : null}
        {card.save ? <SaveButton target={card.save} name={card.title} size="xs" /> : null}
        {card.directionsHref ? <ButtonLink href={card.directionsHref} variant="ghost" size="xs" icon="navigation-arrow" external>Directions</ButtonLink> : null}
      </div>
    </article>
  );
}
