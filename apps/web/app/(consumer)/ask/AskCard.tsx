"use client";
// One card of Tilly's answer, each fact once (F11): the name, the facts, why it fits, any warning, and where it is from.
// The source is not optional here: a card without one never reaches this component (model.ts).
import Link from "next/link";
import { Badge, Text } from "@tonightly/ui-web";
import { ButtonLink } from "@/src/consumer/components/links";
import { SaveButton } from "@/src/consumer/components/PlaceActions";
import type { CardView } from "./model";
import "./ask.css";

/** `pick`: Tilly's first choice. Its "Plan this" is the one filled button of the answer. */
export function AskCard({ card, pick }: { card: CardView; pick?: boolean }) {
  const { proof } = card;
  return (
    <article className="tn-card c-ask-card" data-card={card.id} data-origin={card.ours ? "ours" : "web"}>
      <Text variant="title-3" as="h3">{card.detailHref ? <Link href={card.detailHref} prefetch={false} className="c-ask-name">{card.title}</Link> : card.title}</Text>
      {card.meta ? <Text variant="caption" color="muted" as="p">{card.meta}</Text> : null}
      {card.why ? <Text variant="body" color="text-2" as="p">{card.why}</Text> : null}
      {card.unsure || card.cautions.length ? (
        <span className="c-wrap-row" style={{ gap: 6 }}>
          {card.unsure ? <Badge tone="warning" icon="warning">Unconfirmed</Badge> : null}
          {card.cautions.map((c) => <Badge key={c} tone="warning" icon="warning" className="tn-badge-wrap">{c}</Badge>)}
        </span>
      ) : null}
      <div data-testid="card-sources" className="c-ask-source">
        {proof.href ? <a href={proof.href} target="_blank" rel="noopener noreferrer nofollow">{proof.text}<span className="tn-sr"> (opens in a new tab)</span></a> : <span>{proof.text}</span>}
      </div>
      <div className="c-card-actions">
        {card.planHref ? <ButtonLink href={card.planHref} variant={pick ? undefined : "secondary"} size="sm" icon="users-three">Plan this</ButtonLink> : null}
        {card.ticketsHref ? <ButtonLink href={card.ticketsHref} variant="ghost" size="sm" icon="ticket" external>Get tickets</ButtonLink> : null}
        {card.messageHref ? <ButtonLink href={card.messageHref} variant="ghost" size="sm" icon="whatsapp-logo" external>Message the venue</ButtonLink> : null}
        {card.save ? <SaveButton target={card.save} name={card.title} size="sm" /> : null}
        {card.directionsHref ? <ButtonLink href={card.directionsHref} variant="ghost" size="sm" icon="navigation-arrow" external>Directions</ButtonLink> : null}
      </div>
    </article>
  );
}
