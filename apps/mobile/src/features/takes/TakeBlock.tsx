/**
 * One Take as a card (prototype "Seen feed" first card): who, where and when, the verification
 * badge, stars and the details line, the words, photos, reactions and the comment count. Built from
 * the UI kit's Card, Avatar, Badge, Stars and Chip. Its first photo grows into the same photo on the Take's page.
 */
import { Avatar, Badge, Card, Chip, Icon, type IconName, space, Stars, TAP, Text, useTheme } from "../me/kit";
import type { ReactNode } from "react";
import { View } from "react-native";
import { Photo, Pressable, SharedPhoto } from "@/src/ui";
import { tapTake } from "../me/data/tapped";
import type { ReactionKind, Take } from "../me/data/types";
import { ago, nameOf } from "../me/ui";
import { useLowData } from "../settings/lowData";
import { photoSrc } from "./photos";

export { photoUrl } from "./photos";

/** The badge words per verification level (docs/product/06 G8), in the app's own name. */
export const BADGE: Record<string, string | null> = { v0: null, v1: "Visited", v2: "Booked with Plansy", v3: "Verified receipt" };

export const REACTIONS: Array<{ kind: ReactionKind; label: string; icon: IconName; mutual: boolean }> = [
  { kind: "yummy", label: "Yummy", icon: "fork-knife", mutual: false },
  { kind: "helpful", label: "Helpful", icon: "thumbs-up", mutual: false },
  { kind: "found_it", label: "Thanks to you, I found this", icon: "magnifying-glass", mutual: false },
  { kind: "want_to_go", label: "I want to go", icon: "bookmark-simple", mutual: true },
  { kind: "happy_you_went", label: "Happy you went", icon: "heart", mutual: true },
  { kind: "love_your_writing", label: "Love your writing", icon: "pencil-simple-line", mutual: true },
];

/** "Food 5 · Vibe 4.5" from the details given. */
export function criteriaLine(t: Take, labels?: Map<string, string>): string | null {
  const parts = Object.entries(t.criteria).map(([k, v]) => `${labels?.get(k) ?? k[0]!.toUpperCase() + k.slice(1)} ${v}`);
  return parts.length ? parts.slice(0, 4).join(" · ") : null;
}

export function TakeBlock({ take, where, onOpen, onAuthor, onReact, showReactions = true, mutual = false, menu, testID }: {
  take: Take;
  /** The place or event name, when the card is not already on its page. */
  where?: string | null;
  /** The brand illustration this card once showed. Cards now show the Take's own photos or nothing. */
  art?: string | null;
  onOpen?: () => void;
  onAuthor?: () => void;
  onReact?: (kind: ReactionKind, on: boolean) => void;
  showReactions?: boolean;
  /** The viewer and the author follow each other: the three friends-only reactions show. */
  mutual?: boolean;
  /** A control at the end of the author row, such as your own Take's "…" menu. */
  menu?: ReactNode;
  testID?: string;
}) {
  const c = useTheme().colors;
  const who = take.formerUser ? "Former user" : take.mine && !take.author?.firstName ? "You" : nameOf(take.author);
  const context = [where, ago(take.createdAt), take.editedAt ? "edited" : null].filter(Boolean).join(" · ");
  const crit = criteriaLine(take);
  const lowData = useLowData();
  // Low-data mode: no photos in lists (the illustration stands in); a Take's own page still shows them.
  const photos = lowData && onOpen ? [] : take.photos.map((p) => ({ id: p.id, url: photoSrc(p) })).filter((p) => p.url);
  const badge = BADGE[take.verification.level] ?? null;
  // On a card in a list: the two everyday reactions, "I want to go" for friends, and any already used.
  // On the Take's own page (no onOpen): every reaction this viewer may use.
  const compact = !!onOpen;
  const reactions = REACTIONS.filter((r) => {
    const used = (take.reactions.counts[r.kind] ?? 0) > 0 || take.reactions.mine.includes(r.kind);
    if (r.mutual && !mutual) return used;
    if (!compact) return true;
    return used || r.kind === "yummy" || r.kind === "helpful" || r.kind === "want_to_go";
  });
  return (
    <View testID={testID}>
    <Card>
      {/* The author link sits outside the body, so screen readers reach both. */}
      <View style={{ flexDirection: "row", alignItems: "center", gap: space[3], paddingHorizontal: space[4], paddingTop: space[4], paddingBottom: space[3] }}>
        {onAuthor && take.author ? (
          <Pressable onPress={onAuthor} aria-label={`Open ${who}'s profile`} role="link" feedback="dim" style={{ minHeight: TAP, justifyContent: "center" }}>
            <Avatar name={who} size={space[10]} decorative />
          </Pressable>
        ) : <Avatar name={who} size={space[10]} decorative />}
        <View style={{ flex: 1 }}>
          <Text variant="label" heading>{take.mine ? "You" : who} <Text variant="label" color="muted" weight={400} heading={false}>wrote a Take</Text></Text>
          <Text variant="caption" color="muted" truncate>{context}</Text>
        </View>
        {menu}
      </View>
      <Body onOpen={onOpen ? () => { tapTake(take); onOpen(); } : undefined} testID={`take-open-${take.id}`}>
        {photos.length ? (
          <View style={{ flexDirection: "row", gap: space[1] }}>
            {photos.slice(0, 3).map((p, i) => {
              const picture = <View accessible role="img" aria-label="Photo from the Take"><Photo uri={p.url!} height={150} radius={0} /></View>;
              return i === 0
                ? <SharedPhoto key={p.id} kind="thing" id={`take-${take.id}`} style={{ flex: 1 }}>{picture}</SharedPhoto>
                : <View key={p.id} style={{ flex: 1 }}>{picture}</View>;
            })}
          </View>
        ) : null}
        <View style={{ paddingHorizontal: space[4], paddingTop: space[3], paddingBottom: showReactions ? 4 : 14 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: space[2] }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: space[2] }}>
              <Stars value={take.overall} />
              <Text variant="label">{take.overall}</Text>
            </View>
            {badge ? <Badge tone="success" icon="seal-check" iconWeight="fill">{badge}</Badge> : null}
          </View>
          {crit ? <Text variant="caption" color="muted" style={{ marginTop: space[2] }}>{crit}</Text> : null}
          {take.isSafetyReport ? <View style={{ marginTop: space[2] }}><Badge tone="warning" icon="warning">Safety report</Badge></View> : null}
          {take.status !== "live" ? (
            <View style={{ marginTop: space[2] }}><Badge tone="error" icon="eyes">{take.status === "removed" ? "Removed: only you see this" : "Hidden while we check it"}</Badge></View>
          ) : null}
          {take.text ? <Text variant="body" style={{ marginTop: space[2] }} lines={onOpen ? 5 : undefined}>{take.text}</Text> : null}
          {take.dishes?.length ? <Text variant="caption" style={{ marginTop: space[2] }}>{`Had: ${take.dishes.join(" · ")}`}</Text> : null}
          {take.tags.length + take.customTags.length ? (
            <Text variant="caption" color="muted" style={{ marginTop: space[2] }}>{[...take.tags, ...take.customTags].map((t) => t.replace(/-/g, " ")).join(" · ")}</Text>
          ) : null}
        </View>
      </Body>
      {showReactions ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2], paddingHorizontal: space[4], paddingTop: space[2], paddingBottom: space[4], alignItems: "center" }} role="group" aria-label="React to this Take">
          {reactions.map((r) => {
            const n = take.reactions.counts[r.kind] ?? 0;
            const on = take.reactions.mine.includes(r.kind);
            return (
              <Chip key={r.kind} size="sm" icon={r.icon} selectedLook="soft" selected={on} haptic="light"
                onPress={onReact && !take.mine && (!r.mutual || mutual || on) ? () => onReact(r.kind, !on) : undefined}>
                {n ? `${r.label} · ${n}` : r.label}
              </Chip>
            );
          })}
          {!take.commentsOff ? (
            <Pressable onPress={onOpen ? () => { tapTake(take); onOpen(); } : undefined} disabled={!onOpen} feedback="dim" role="link" aria-label={`${take.commentCount} comments`} style={{ flexDirection: "row", alignItems: "center", gap: space[1], minHeight: TAP, paddingHorizontal: space[1] }}>
              <Icon name="list-bullets" size={16} color={c["text-muted"]} />
              <Text variant="caption" color="muted">{take.commentCount === 1 ? "1 comment" : `${take.commentCount} comments`}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </Card>
    </View>
  );
}

/**
 * The Take's body. In a list it opens the Take; without a label of its own, so a screen reader reads
 * everything inside (stars, badge, status, words, tags). On the Take's own page it is plain text.
 */
function Body({ onOpen, children, testID }: { onOpen?: () => void; children: ReactNode; testID: string }) {
  if (!onOpen) return <View>{children}</View>;
  return <Pressable role="link" feedback="dim" accessibilityHint="Opens the Take and its comments" onPress={onOpen} testID={testID}>{children}</Pressable>;
}
