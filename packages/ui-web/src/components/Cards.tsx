import type { ReactNode } from "react";
import { cx } from "../lib/util";
import type { ArtKind } from "../art/svg";
import { Illustration } from "./Art";
import { Avatar, AvatarStack, type Person } from "./Avatar";
import { Badge, Freshness, TrustLabel } from "./Badge";
import { Button } from "./Button";
import { Icon } from "./Icon";
import { Text } from "./Text";

/**
 * The card's title, as a link or button when `href` or `onPress` is given. Its ::after stretches over the whole card,
 * so the card is one big tap target while badges, freshness and source links stay readable (and links stay links).
 */
function Title({ onPress, href, children }: { onPress?: () => void; href?: string; children: ReactNode }) {
  if (href) return <a className="tn-stretch" href={href}>{children}</a>;
  if (onPress) return <button type="button" className="tn-stretch" onClick={onPress}>{children}</button>;
  return <>{children}</>;
}

export type PlaceCardProps = {
  name: string;
  /** One meta line: "Rooftop grill · Westlands · KSh 1,800". */
  meta: string;
  art: ArtKind;
  artVariant?: number;
  /** Overlay badges, top-left. */
  badges?: ReactNode;
  /** Why it fits the group (design principle 1). */
  why?: string;
  footer?: ReactNode;
  width?: number | string;
  onPress?: () => void;
  href?: string;
};

export function PlaceCard({ name, meta, art, artVariant, badges, why, footer, width = 200, onPress, href }: PlaceCardProps) {
  return (
    <article className="tn-card" style={{ width, position: "relative" }}>
      <Illustration kind={art} variant={artVariant} style={{ height: 120 }} topLeft={badges} />
        <div className="tn-card-body">
          <Text variant="label" as="h3" truncate style={{ fontSize: "0.9375rem" }}><Title onPress={onPress} href={href}>{name}</Title></Text>
          <Text variant="caption" color="muted" truncate as="p" style={{ marginTop: 2 }}>{meta}</Text>
          {why ? (
            <p className="tn-reason tn-c-success" style={{ marginTop: 6, marginBottom: 0 }}>
              <Icon name="check-circle" weight="fill" size={15} />
              <span className="tn-c-text">{why}</span>
            </p>
          ) : null}
          {footer ? <div style={{ marginTop: 8 }}>{footer}</div> : null}
        </div>
    </article>
  );
}

export type EventCardProps = {
  /** The day and the time, over the name: "Tonight · 9pm". */
  when: string;
  name: string;
  where: string;
  /** What to know before you go, under the place: a line of its own, never cut. */
  note?: ReactNode;
  /** Left out when there is nothing to buy: sold out or called off. */
  price?: string;
  art: ArtKind;
  artVariant?: number;
  badges?: ReactNode;
  /** "Checked 3h ago". */
  checked?: string;
  stale?: boolean;
  saved?: boolean;
  onSave?: () => void;
  width?: number | string;
  onPress?: () => void;
  href?: string;
};

export function EventCard({ when, name, where, note, price, art, artVariant, badges, checked, stale, saved, onSave, width = 240, onPress, href }: EventCardProps) {
  return (
    <article className="tn-card" style={{ width, position: "relative" }}>
      <Illustration kind={art} variant={artVariant} style={{ height: 136 }} topLeft={badges} />
        <div className="tn-card-body">
          <Text variant="overline" color="text-2" as="p" style={{ marginBottom: 4 }}>{when}</Text>
          <Text variant="title-3" as="h3" truncate><Title onPress={onPress} href={href}>{name}</Title></Text>
          <Text variant="caption" color="muted" as="p" truncate style={{ marginTop: 2 }}>{where}</Text>
          {note ? <div style={{ marginTop: 6 }}>{note}</div> : null}
          <div className="tn-row" style={{ justifyContent: "space-between", marginTop: 10 }}>
            {price ? <Text variant="label">{price}</Text> : null}
            {checked ? <Freshness stale={stale}>{checked}</Freshness> : null}
          </div>
        </div>
      {onSave ? (
        <button type="button" className="tn-ibtn tn-ibtn-glass" style={{ position: "absolute", right: 10, top: 10, width: 34, height: 34, zIndex: 3 }}
          aria-label={saved ? `Saved ${name}` : `Save ${name}`} aria-pressed={saved} onClick={onSave}>
          <Icon name="heart" weight={saved ? "fill" : "regular"} size={17} />
        </button>
      ) : null}
    </article>
  );
}

export function Stars({ value, size = 16 }: { value: number; size?: number }) {
  return (
    <span className="tn-stars" role="img" aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Icon key={i} name="star" weight="fill" size={size} className={i <= Math.round(value) ? undefined : "tn-off"} />
      ))}
    </span>
  );
}

export type TakeCardProps = {
  author: string;
  /** "Lantern House · 2h ago · with 3 friends". */
  context: string;
  verifiedVisit?: boolean;
  rating: number;
  /** "Drinks 5 · Vibe 5 · Value 4". */
  criteria?: string;
  text: string;
  art?: ArtKind;
  artVariant?: number;
  reactions?: Array<{ label: string; count?: number; icon: "fork-knife" | "thumbs-up" | "bookmark-simple"; on?: boolean; onPress?: () => void }>;
};

/** A Take (review) in the Seen feed. */
export function TakeCard({ author, context, verifiedVisit, rating, criteria, text, art, artVariant, reactions }: TakeCardProps) {
  return (
    <article className="tn-card">
      <header className="tn-row" style={{ padding: "14px 14px 10px" }}>
        <Avatar name={author} size={38} decorative />
        <div className="tn-grow">
          <Text variant="label" as="h3">{author} <span className="tn-c-muted" style={{ fontWeight: 500 }}>wrote a take</span></Text>
          <Text variant="caption" color="muted" as="p">{context}</Text>
        </div>
        {verifiedVisit ? <TrustLabel kind="verified-visit" /> : null}
      </header>
      {art ? <Illustration kind={art} variant={artVariant} style={{ height: 170 }} /> : null}
      <div style={{ padding: "12px 14px 14px" }}>
        <div className="tn-row" style={{ justifyContent: "space-between" }}>
          <Stars value={rating} />
          {criteria ? <span className="tn-criteria">{criteria}</span> : null}
        </div>
        <Text variant="body" as="p" style={{ marginTop: 8 }}>{text}</Text>
        {reactions?.length ? (
          <div className="tn-chips" style={{ marginTop: 12 }} role="group" aria-label="React to this take">
            {reactions.map((r) => (
              <button key={r.label} type="button" className={cx("tn-chip tn-chip-sm", r.on && "tn-chip-soft")} aria-pressed={!!r.on} onClick={r.onPress}>
                <Icon name={r.icon} size={15} />
                {r.label}
                {r.count !== undefined ? ` · ${r.count}` : ""}
              </button>
            ))}
          </div>
        ) : null}
      </div>
    </article>
  );
}

export type PlanCardProps = {
  title: string;
  /** "Amani's crew". */
  crew: string;
  /** "Friday · 7:30 – 10pm". */
  when: string;
  /** Deadline badge (Glow): "Closes in 3h 12m". */
  deadline?: string;
  people: Person[];
  /** "3 of 5 voted". */
  status: string;
  actionLabel: string;
  onAction?: () => void;
};

/** Plan card: night gradient, deadline badge, voter faces, one action. */
export function PlanCard({ title, crew, when, deadline, people, status, actionLabel, onAction }: PlanCardProps) {
  return (
    <article className="tn-plan">
      <div className="tn-row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
        <div className="tn-grow">
          <Text variant="caption" color="inherit" as="p" className="tn-c-muted">{crew}</Text>
          <Text variant="title-2" color="inherit" as="h3">{title}</Text>
          <Text variant="caption" color="inherit" as="p" style={{ marginTop: 2 }}>{when}</Text>
        </div>
        {deadline ? <Badge tone="glow" icon="timer">{deadline}</Badge> : null}
      </div>
      <div className="tn-row" style={{ justifyContent: "space-between" }}>
        <span className="tn-row" style={{ gap: 8 }}>
          <span style={{ ["--surface" as string]: "#2A2140" }}><AvatarStack people={people} size={28} /></span>
          <Text variant="caption" color="inherit">{status}</Text>
        </span>
        <Button size="sm" variant="white" onClick={onAction}>{actionLabel}</Button>
      </div>
    </article>
  );
}
