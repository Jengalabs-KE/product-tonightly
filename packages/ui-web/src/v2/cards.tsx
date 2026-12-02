import type { ReactNode } from "react";
import { Avatar, AvatarStack, Button, Icon, Photo, Skeleton, Tag, Text } from "./base";
import type { Person, PlanSummary } from "./feed";

const Busy = ({ children, label = "Loading", style }: { children: ReactNode; label?: string; style?: React.CSSProperties }) => (
  <div role="progressbar" aria-label={label} aria-busy="true" style={{ display: "grid", gap: 8, flex: "none", ...style }}>{children}</div>
);

/* ---------------- the one photo card, for places and events ---------------- */

export type PhotoCardProps = {
  title: string;
  meta: string;
  photo?: string | null;
  width?: number;
  ratio?: number;
  /** At most one tag (a Tag, or a slot). */
  tag?: ReactNode;
  overlay?: boolean;
  loading?: boolean;
  onClick?: () => void;
};

export function PhotoCard({ title, meta, photo, width = 156, ratio = 5 / 4, tag, overlay, loading, onClick }: PhotoCardProps) {
  const height = Math.round(width * ratio);
  if (loading) {
    return (
      <Busy style={{ width }}>
        <Skeleton width={width} height={height} radius={16} />
        <Skeleton width={Math.round(width * 0.75)} height={14} radius={7} />
        <Skeleton width={Math.round(width * 0.5)} height={12} radius={6} />
      </Busy>
    );
  }
  const onPhoto = overlay && !!photo;
  return (
    <button type="button" className="pcard" style={{ width }} aria-label={`${title}. ${meta}`} onClick={onClick}>
      <Photo uri={photo} width={width} height={height} scrim={onPhoto}>
        {tag ? <div className="tl">{tag}</div> : null}
        {onPhoto ? (
          <div className="ov">
            <Text variant="headline" color="on-photo" lines={2}>{title}</Text>
            <Text variant="footnote" color="on-photo-2" lines={1}>{meta}</Text>
          </div>
        ) : null}
      </Photo>
      {onPhoto ? null : (
        <>
          <Text variant="headline" lines={1} className="nm">{title}</Text>
          <Text variant="footnote" color="muted" lines={1} className="mt">{meta}</Text>
        </>
      )}
    </button>
  );
}

export type PlaceCardProps = Omit<PhotoCardProps, "tag"> & { tag?: string; tagKind?: "neutral" | "live" | "new" | "glass" };
export function PlaceCard({ tag, tagKind = "glass", ...rest }: PlaceCardProps) {
  return <PhotoCard {...rest} tag={tag ? <Tag kind={tagKind}>{tag}</Tag> : undefined} />;
}

export type EventCardProps = Omit<PhotoCardProps, "tag"> & { date?: string };
export function EventCard({ date, width = 200, ...rest }: EventCardProps) {
  return <PhotoCard {...rest} width={width} tag={date ? <Tag kind="glass">{date}</Tag> : undefined} />;
}

/* ---------------- trending: tall card, buzz slot on the photo, source line under ---------------- */

export type TrendingCardProps = {
  title: string;
  meta: string;
  photo?: string | null;
  /** The buzz label as a slot (the buzz component is built on its own). */
  buzz?: ReactNode;
  why?: string;
  width?: number;
  loading?: boolean;
  onClick?: () => void;
};

export function TrendingCard({ title, meta, photo, buzz, why, width = 248, loading, onClick }: TrendingCardProps) {
  const height = Math.round(width * (300 / 248));
  if (loading) {
    return (
      <Busy style={{ width }}>
        <Skeleton width={width} height={height} radius={16} />
        <Skeleton width={Math.round(width * 0.8)} height={12} radius={6} />
      </Busy>
    );
  }
  return (
    <div className="trend" style={{ width }}>
      <button type="button" className="pcard" style={{ width }} aria-label={`${title}. ${meta}`} onClick={onClick}>
        <Photo uri={photo} width={width} height={height} scrim={!!photo} quiet>
          <div className="ov">
            <Text variant="headline" color={photo ? "on-photo" : "text"} lines={2}>{title}</Text>
            <Text variant="footnote" color={photo ? "on-photo-2" : "muted"} lines={1}>{meta}</Text>
          </div>
        </Photo>
      </button>
      {/* Outside the card's button, so the label can be its own button (it opens "Why it's buzzing"). */}
      {buzz ? <div className="buzz">{buzz}</div> : null}
      {why ? <div className="why c-muted"><Icon name="info" size={13} /><Text variant="footnote" color="muted" lines={1}>{why}</Text></div> : null}
    </div>
  );
}

/* ---------------- Take ---------------- */

export type TakeCardProps = {
  author: Person;
  place: string;
  when: string;
  kind?: string;
  photo?: string | null;
  rating?: number;
  criteria?: string;
  text?: string;
  reactions?: { yummy?: number; helpful?: number };
  onClick?: () => void;
  onWantToGo?: () => void;
  loading?: boolean;
};

function Stars({ value }: { value: number }) {
  const full = Math.floor(value);
  const half = value - full >= 0.5;
  return (
    <span className="stars" role="img" aria-label={`${value} out of 5 stars`}>
      {Array.from({ length: full }, (_, i) => <Icon key={i} name="star" size={15} fill />)}
      {half ? <Icon name="star-half" size={15} fill /> : null}
    </span>
  );
}

export function TakeCard({ author, place, when, kind, photo, rating, criteria, text, reactions, onClick, onWantToGo, loading }: TakeCardProps) {
  if (loading) {
    return (
      <div className="fcard"><Busy>
        <div style={{ display: "flex", gap: 12, alignItems: "center" }}><Skeleton width={36} height={36} radius={18} /><Skeleton width={160} height={14} radius={7} /></div>
        <Skeleton height={200} />
        <Skeleton width="80%" height={14} radius={7} />
      </Busy></div>
    );
  }
  return (
    <article className="fcard" aria-label={`${author.name} at ${place}`}>
      <button type="button" style={{ width: "100%" }} aria-label={`${author.name} at ${place}. ${when}`} onClick={onClick}>
        <div className="head">
          <Avatar person={author} size={36} />
          <div className="grow">
            <Text variant="headline" as="div" lines={1}>{author.name} <span className="c-muted w-400">at {place}</span></Text>
            <Text variant="footnote" color="muted" as="div">{when}</Text>
          </div>
          {kind ? <span className="t-footnote c-muted"><span className="c-primary"><Icon name="seal-check" size={13} fill /></span> {kind}</span> : null}
        </div>
        {photo ? <Photo uri={photo} height={200} radius={12} style={{ marginTop: 12 }} /> : null}
        {rating !== undefined || criteria ? (
          <div className="rate">{rating !== undefined ? <Stars value={rating} /> : null}{criteria ? <Text variant="footnote" color="muted">{criteria}</Text> : null}</div>
        ) : null}
        {text ? <Text variant="body" as="p" style={{ marginTop: 6 }}>{text}</Text> : null}
      </button>
      <div className="acts">
        {reactions?.yummy ? <span className="t-footnote"><Icon name="fork-knife" size={14} /> Yummy {reactions.yummy}</span> : null}
        {reactions?.helpful ? <span className="t-footnote"><Icon name="thumbs-up" size={14} /> Helpful {reactions.helpful}</span> : null}
        {onWantToGo ? <button type="button" className="want t-footnote" aria-label={`Want to go to ${place}`} onClick={onWantToGo}><Icon name="bookmark-simple" size={14} /> Want to go</button> : null}
      </div>
    </article>
  );
}

/* ---------------- plan card ---------------- */

export type PlanCardProps = {
  plan: PlanSummary | null;
  action?: string;
  onAction?: () => void;
  onClick?: () => void;
  onStart?: () => void;
  height?: number;
  loading?: boolean;
};

export function PlanCard({ plan, action, onAction, onClick, onStart, height = 420, loading }: PlanCardProps) {
  if (loading) return <div className="plan"><Busy label="Loading your plan"><Skeleton height={height} radius={24} /></Busy></div>;
  if (!plan) {
    return (
      <div className="plan"><div className="plan-empty">
        <Text variant="title-2" as="h2">Nothing planned. Yet.</Text>
        <Text variant="body" color="muted" as="p">Pick a crew and a time. Tilly finds the place.</Text>
        {onStart ? <Button full onClick={onStart}>Start a plan</Button> : null}
      </div></div>
    );
  }
  const hasPhoto = !!plan.photo;
  return (
    <div className="plan">
      <Photo uri={plan.photo} height={height} radius={24} scrim quiet>
        <div className="ov" style={{ bottom: 16 }}>
          <button type="button" style={{ width: "100%" }} aria-label={`${plan.title}. ${plan.context}. ${plan.count}`} onClick={onClick}>
            <Text variant="footnote" color={hasPhoto ? "on-photo-2" : "muted"} as="div">{plan.context}</Text>
            <Text variant="title-1" color={hasPhoto ? "on-photo" : "text"} as="h2" style={{ marginTop: 2 }}>{plan.title}</Text>
            {plan.status ? <Text variant="body" color={hasPhoto ? "on-photo-2" : "muted"} as="div">{plan.status}</Text> : null}
            <span className="people">
              <AvatarStack people={plan.people} size={28} ring="transparent" />
              <Text variant="body" color={hasPhoto ? "on-photo" : "text"} weight={600}>{plan.count}</Text>
            </span>
          </button>
          {action ? <Button full onClick={onAction}>{action}</Button> : null}
        </div>
      </Photo>
    </div>
  );
}

/* ---------------- feed row ---------------- */

export type FeedRowProps = { person: Person; action: string; sub?: string; thumb?: string | null; onClick?: () => void; loading?: boolean };

export function FeedRow({ person, action, sub, thumb, onClick, loading }: FeedRowProps) {
  if (loading) {
    return (
      <div className="li" role="progressbar" aria-label="Loading" aria-busy="true">
        <Skeleton width={40} height={40} radius={20} />
        <div className="grow" style={{ display: "grid", gap: 6 }}><Skeleton width="70%" height={14} radius={7} /><Skeleton width="45%" height={12} radius={6} /></div>
      </div>
    );
  }
  return (
    <button type="button" className="li" aria-label={`${person.name} ${action}${sub ? `. ${sub}` : ""}`} onClick={onClick}>
      <Avatar person={person} size={40} />
      <span className="grow">
        <Text variant="body-lg" lines={2}><span className="w-600">{person.name}</span> {action}</Text>
        {sub ? <Text variant="footnote" color="muted" lines={1}>{sub}</Text> : null}
      </span>
      {thumb !== undefined ? <Photo uri={thumb} width={44} height={44} radius={12} quiet /> : null}
    </button>
  );
}

/* ---------------- collection tile ---------------- */

export type CollectionTileProps = { title: string; count: number; photo?: string | null; onClick?: () => void; loading?: boolean };

export function CollectionTile({ title, count, photo, onClick, loading }: CollectionTileProps) {
  if (loading) return <Busy><Skeleton height={110} radius={16} /></Busy>;
  const label = `${count} ${count === 1 ? "place" : "places"}`;
  return (
    <button type="button" className="tile" aria-label={`${title}, ${label}`} onClick={onClick}>
      <Photo uri={photo} height={110} scrim={!!photo} quiet>
        <div className="ov" style={{ bottom: 10, left: 12 }}>
          <Text variant="headline" color={photo ? "on-photo" : "text"} as="div">{title}</Text>
          <Text variant="footnote" color={photo ? "on-photo-2" : "muted"} as="div">{label}</Text>
        </div>
      </Photo>
    </button>
  );
}
