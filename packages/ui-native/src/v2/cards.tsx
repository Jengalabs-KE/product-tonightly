import type { ReactNode } from "react";
import { View } from "react-native";
import { tokens } from "./tokens";
import { useTheme } from "./theme";
import { Avatar, AvatarStack, Button, Icon, Photo, Skeleton, Tag, Text } from "./base";
import { Pressable } from "./press";
import type { Person, PlanSummary } from "./feed";

/* ---------------- the one photo card, for places and events ---------------- */

export type PhotoCardProps = {
  title: string;
  /** One meta line: "Cocktails · Westlands · 12 min". */
  meta: string;
  photo?: string | null;
  width?: number;
  /** Height divided by width (prototype: 5/4 for places, 1 for "New this week"). */
  ratio?: number;
  /** At most one tag on a card (a Tag, or a slot such as a buzz label). */
  tag?: ReactNode;
  /** Name and meta on the photo, over the scrim, instead of under it. */
  overlay?: boolean;
  loading?: boolean;
  onPress?: () => void;
};

export function PhotoCard({ title, meta, photo, width = 156, ratio = 5 / 4, tag, overlay, loading, onPress }: PhotoCardProps) {
  const height = Math.round(width * ratio);
  if (loading) {
    return (
      <View role="progressbar" aria-label="Loading" aria-busy style={{ width, gap: 8 }}>
        <Skeleton width={width} height={height} radius={tokens.radius.lg} />
        <Skeleton width={Math.round(width * 0.75)} height={14} radius={7} />
        <Skeleton width={Math.round(width * 0.5)} height={12} radius={6} />
      </View>
    );
  }
  const onPhoto = overlay && !!photo;
  return (
    <Pressable role="button" aria-label={`${title}. ${meta}`} onPress={onPress} style={{ width }}>
      <Photo uri={photo} width={width} height={height} scrim={onPhoto}>
        {tag ? <View style={{ position: "absolute", top: 12, left: 12 }}>{tag}</View> : null}
        {onPhoto ? (
          <View style={{ position: "absolute", left: 16, right: 16, bottom: 14 }}>
            <Text variant="headline" color="on-photo" lines={2}>{title}</Text>
            <Text variant="footnote" color="on-photo-2" lines={1}>{meta}</Text>
          </View>
        ) : null}
      </Photo>
      {onPhoto ? null : (
        <>
          <Text variant="headline" lines={1} style={{ marginTop: 8 }}>{title}</Text>
          <Text variant="footnote" color="text-muted" lines={1} style={{ marginTop: 1 }}>{meta}</Text>
        </>
      )}
    </Pressable>
  );
}

/** A place: the photo card with the place's one tag (Live, New, ...). */
export type PlaceCardProps = Omit<PhotoCardProps, "tag"> & { tag?: string; tagKind?: "neutral" | "live" | "new" | "glass" };
export function PlaceCard({ tag, tagKind = "glass", ...rest }: PlaceCardProps) {
  return <PhotoCard {...rest} tag={tag ? <Tag kind={tagKind}>{tag}</Tag> : undefined} />;
}

/** An event: the photo card with its date as the tag ("Sat 6 Dec"). */
export type EventCardProps = Omit<PhotoCardProps, "tag"> & { date?: string };
export function EventCard({ date, width = 200, ...rest }: EventCardProps) {
  return <PhotoCard {...rest} width={width} tag={date ? <Tag kind="glass">{date}</Tag> : undefined} />;
}

/* ---------------- trending: tall card, buzz label on the photo, source line under it ---------------- */

export type TrendingCardProps = {
  title: string;
  meta: string;
  photo?: string | null;
  /**
   * The buzz label, as a slot. The label and the "Why it's buzzing" sheet are their own component
   * (built elsewhere); this card only places it on the photo. Leave out when there is not enough talk.
   */
  buzz?: ReactNode;
  /** Where the talk comes from, one line: "Instagram 41 posts · 38 saves on Plansy". */
  why?: string;
  width?: number;
  loading?: boolean;
  onPress?: () => void;
};

export function TrendingCard({ title, meta, photo, buzz, why, width = 248, loading, onPress }: TrendingCardProps) {
  const theme = useTheme();
  const height = Math.round(width * (300 / 248));
  if (loading) {
    return (
      <View role="progressbar" aria-label="Loading" aria-busy style={{ width, gap: 8 }}>
        <Skeleton width={width} height={height} radius={tokens.radius.lg} />
        <Skeleton width={Math.round(width * 0.8)} height={12} radius={6} />
      </View>
    );
  }
  return (
    <View style={{ width }}>
      <Pressable role="button" aria-label={`${title}. ${meta}`} onPress={onPress}>
        <Photo uri={photo} width={width} height={height} scrim={!!photo} quiet>
          <View style={{ position: "absolute", left: 16, right: 16, bottom: 14 }}>
            <Text variant="headline" color={photo ? "on-photo" : "text"} lines={2}>{title}</Text>
            <Text variant="footnote" color={photo ? "on-photo-2" : "text-muted"} lines={1}>{meta}</Text>
          </View>
        </Photo>
      </Pressable>
      {/* The slot sits outside the card's button so a tap on the label can open its own sheet. */}
      {buzz ? <View style={{ position: "absolute", top: 12, left: 12 }}>{buzz}</View> : null}
      {why ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 8 }}>
          <Icon name="info" size={13} color={theme.colors["text-muted"]} />
          <Text variant="footnote" color="text-muted" lines={1} style={{ flex: 1 }}>{why}</Text>
        </View>
      ) : null}
    </View>
  );
}

/* ---------------- Take: a friend's review as a full card ---------------- */

export type TakeCardProps = {
  author: Person;
  place: string;
  /** "2h · with 3 friends". */
  when: string;
  /** Small label on the right, e.g. "Visit" for a verified visit. */
  kind?: string;
  photo?: string | null;
  /** 0 to 5 in halves. */
  rating?: number;
  /** "Drinks 5 · Vibe 5 · Value 4". */
  criteria?: string;
  text?: string;
  reactions?: { yummy?: number; helpful?: number };
  onPress?: () => void;
  onWantToGo?: () => void;
  loading?: boolean;
};

function Stars({ value }: { value: number }) {
  const theme = useTheme();
  const full = Math.floor(value);
  const half = value - full >= 0.5;
  return (
    <View accessible role="img" aria-label={`${value} out of 5 stars`} style={{ flexDirection: "row", gap: 2 }}>
      {Array.from({ length: full }, (_, i) => <Icon key={i} name="star" size={15} fill color={theme.colors.primary} />)}
      {half ? <Icon name="star-half" size={15} fill color={theme.colors.primary} /> : null}
    </View>
  );
}

export function TakeCard({ author, place, when, kind, photo, rating, criteria, text, reactions, onPress, onWantToGo, loading }: TakeCardProps) {
  const theme = useTheme();
  const c = theme.colors;
  const box = { backgroundColor: c.card, borderRadius: tokens.radius.lg, padding: 14, marginHorizontal: tokens.space.gutter };
  if (loading) {
    return (
      <View role="progressbar" aria-label="Loading" aria-busy style={[box, { gap: 10 }]}>
        <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}><Skeleton width={36} height={36} radius={18} /><Skeleton width={160} height={14} radius={7} /></View>
        <Skeleton height={200} />
        <Skeleton width="80%" height={14} radius={7} />
      </View>
    );
  }
  return (
    <View style={box}>
      <Pressable role="button" onPress={onPress}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Avatar person={author} size={36} />
          <View style={{ flex: 1 }}>
            <Text variant="headline" lines={1}>{author.name} <Text variant="headline" color="text-muted" weight={400}>at {place}</Text></Text>
            <Text variant="footnote" color="text-muted">{when}</Text>
          </View>
          {kind ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
              <Icon name="seal-check" size={13} fill color={c["primary-text"]} />
              <Text variant="footnote" color="text-muted">{kind}</Text>
            </View>
          ) : null}
        </View>
        {photo ? <Photo uri={photo} height={200} radius={tokens.radius.md} style={{ marginTop: 12 }} /> : null}
        {rating !== undefined || criteria ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 10 }}>
            {rating !== undefined ? <Stars value={rating} /> : null}
            {criteria ? <Text variant="footnote" color="text-muted">{criteria}</Text> : null}
          </View>
        ) : null}
        {text ? <Text variant="body" style={{ marginTop: 6 }}>{text}</Text> : null}
      </Pressable>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 20, marginTop: 10 }}>
        {reactions?.yummy ? <View style={{ flexDirection: "row", gap: 4, alignItems: "center" }}><Icon name="fork-knife" size={14} color={c["text-2"]} /><Text variant="footnote" color="text-2">Yummy {reactions.yummy}</Text></View> : null}
        {reactions?.helpful ? <View style={{ flexDirection: "row", gap: 4, alignItems: "center" }}><Icon name="thumbs-up" size={14} color={c["text-2"]} /><Text variant="footnote" color="text-2">Helpful {reactions.helpful}</Text></View> : null}
        {onWantToGo ? (
          <Pressable role="button" aria-label={`Want to go to ${place}`} onPress={onWantToGo} haptic="light" hitSlop={10} style={{ flexDirection: "row", gap: 4, alignItems: "center" }}>
            <Icon name="bookmark-simple" size={14} color={c["primary-text"]} />
            <Text variant="footnote" color="primary-text" weight={600}>Want to go</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

/* ---------------- plan card: the live plan as a photo poster ---------------- */

export type PlanCardProps = {
  /** null: no live plan, so the card asks to start one ("Nothing planned. Yet."). */
  plan: PlanSummary | null;
  /** The one filled button: "Pick your spot". */
  action?: string;
  onAction?: () => void;
  onPress?: () => void;
  onStart?: () => void;
  height?: number;
  loading?: boolean;
};

export function PlanCard({ plan, action, onAction, onPress, onStart, height = 420, loading }: PlanCardProps) {
  const theme = useTheme();
  const c = theme.colors;
  const wrap = { marginHorizontal: tokens.space.gutter };
  if (loading) {
    return <View role="progressbar" aria-label="Loading your plan" aria-busy style={wrap}><Skeleton height={height} radius={tokens.radius.xl} /></View>;
  }
  if (!plan) {
    return (
      <View style={[wrap, { backgroundColor: c.surface, borderRadius: tokens.radius.xl }]}>
        <EmptyPlan onStart={onStart} />
      </View>
    );
  }
  const hasPhoto = !!plan.photo;
  const fg = hasPhoto ? "on-photo" : "text";
  const fg2 = hasPhoto ? "on-photo-2" : "text-muted";
  return (
    <View style={wrap}>
      {/* `height` is the least: with large letters the card grows, so its own name is never cut. */}
      <Photo uri={plan.photo} height="auto" radius={tokens.radius.xl} scrim quiet style={{ minHeight: height, justifyContent: "flex-end" }}>
        <View style={{ padding: 16 }}>
          <Pressable role="button" aria-label={`${plan.title}. ${plan.context}. ${plan.count}`} onPress={onPress}>
            <Text variant="footnote" color={fg2}>{plan.context}</Text>
            <Text variant="title-1" color={fg} style={{ marginTop: 2 }}>{plan.title}</Text>
            {plan.status ? <Text variant="body" color={fg2}>{plan.status}</Text> : null}
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 12 }}>
              <AvatarStack people={plan.people} size={28} ring="transparent" />
              <Text variant="body" color={fg} weight={600}>{plan.count}</Text>
            </View>
          </Pressable>
          {action ? <View style={{ marginTop: 16 }}><Button full haptic="medium" onPress={onAction}>{action}</Button></View> : null}
        </View>
      </Photo>
    </View>
  );
}

function EmptyPlan({ onStart }: { onStart?: () => void }) {
  return (
    <View style={{ padding: 20, gap: 6 }}>
      <Text variant="title-2">Nothing planned. Yet.</Text>
      <Text variant="body" color="text-muted">Pick a crew and a time. Tilly finds the place.</Text>
      {onStart ? <View style={{ marginTop: 10 }}><Button full onPress={onStart}>Start a plan</Button></View> : null}
    </View>
  );
}

/* ---------------- feed row: a friend's visit, save or "is going" ---------------- */

export type FeedRowProps = {
  person: Person;
  /** Action after the name: "went to Kiko's Kitchen". */
  action: string;
  sub?: string;
  thumb?: string | null;
  onPress?: () => void;
  loading?: boolean;
};

export function FeedRow({ person, action, sub, thumb, onPress, loading }: FeedRowProps) {
  if (loading) {
    return (
      <View role="progressbar" aria-label="Loading" aria-busy style={{ flexDirection: "row", gap: 12, alignItems: "center", padding: 12, paddingHorizontal: 16 }}>
        <Skeleton width={40} height={40} radius={20} />
        <View style={{ flex: 1, gap: 6 }}><Skeleton width="70%" height={14} radius={7} /><Skeleton width="45%" height={12} radius={6} /></View>
      </View>
    );
  }
  return (
    <Pressable role="button" aria-label={`${person.name} ${action}${sub ? `. ${sub}` : ""}`} onPress={onPress} feedback="row"
      style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: tokens.space["cell-min"], paddingVertical: 11, paddingHorizontal: 16 }}>
      <Avatar person={person} size={40} />
      <View style={{ flex: 1 }}>
        <Text variant="body-lg" lines={2}><Text variant="body-lg" weight={600}>{person.name}</Text> {action}</Text>
        {sub ? <Text variant="footnote" color="text-muted" lines={1}>{sub}</Text> : null}
      </View>
      {thumb !== undefined ? <Photo uri={thumb} width={44} height={44} radius={tokens.radius.md} quiet /> : null}
    </Pressable>
  );
}

/* ---------------- collection tile (2 x 2 grid on Today) ---------------- */

export type CollectionTileProps = { title: string; count: number; photo?: string | null; onPress?: () => void; loading?: boolean };

export function CollectionTile({ title, count, photo, onPress, loading }: CollectionTileProps) {
  if (loading) return <View role="progressbar" aria-label="Loading" aria-busy style={{ flex: 1 }}><Skeleton height={110} radius={tokens.radius.lg} /></View>;
  const label = `${count} ${count === 1 ? "place" : "places"}`;
  return (
    <Pressable role="button" aria-label={`${title}, ${label}`} onPress={onPress} style={{ flex: 1 }}>
      <Photo uri={photo} height={110} scrim={!!photo} quiet>
        <View style={{ position: "absolute", left: 12, bottom: 10 }}>
          <Text variant="headline" color={photo ? "on-photo" : "text"}>{title}</Text>
          <Text variant="footnote" color={photo ? "on-photo-2" : "text-muted"}>{label}</Text>
        </View>
      </Photo>
    </Pressable>
  );
}
