/**
 * One Take as a card (prototype "Seen feed" first card): who, where and when, the verification
 * badge, stars and the details line, the words, photos, reactions and the comment count. Built from
 * the UI kit's Card, Avatar, Badge, Stars and Chip.
 */
import { Avatar, Badge, Card, Chip, Icon, Illustration, Stars, Text, useTheme, type ArtKind, type IconName } from "@tonightly/ui-native";
import type { ReactNode } from "react";
import { Image, Pressable, View } from "react-native";
import type { ReactionKind, Take } from "../me/data/types";
import { ago, nameOf, variantFor } from "../me/ui";
import { useLowData } from "../settings/lowData";
import { photoUrl } from "./photos";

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

export function TakeBlock({ take, where, art, onOpen, onAuthor, onReact, showReactions = true, mutual = false, testID }: {
  take: Take;
  /** The place or event name, when the card is not already on its page. */
  where?: string | null;
  art?: ArtKind | null;
  onOpen?: () => void;
  onAuthor?: () => void;
  onReact?: (kind: ReactionKind, on: boolean) => void;
  showReactions?: boolean;
  /** The viewer and the author follow each other: the three friends-only reactions show. */
  mutual?: boolean;
  testID?: string;
}) {
  const c = useTheme().colors;
  const who = take.formerUser ? "Former user" : take.mine && !take.author?.firstName ? "You" : nameOf(take.author);
  const context = [where, ago(take.createdAt), take.editedAt ? "edited" : null].filter(Boolean).join(" · ");
  const crit = criteriaLine(take);
  const lowData = useLowData();
  // Low-data mode: no photos in lists (the illustration stands in); a Take's own page still shows them.
  const photos = lowData && onOpen ? [] : take.photos.map((p) => ({ id: p.id, url: photoUrl(p.path) })).filter((p) => p.url);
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
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingTop: 14, paddingBottom: 10 }}>
        {onAuthor && take.author ? (
          <Pressable onPress={onAuthor} aria-label={`Open ${who}'s profile`} role="link">
            <Avatar name={who} size={38} decorative />
          </Pressable>
        ) : <Avatar name={who} size={38} decorative />}
        <View style={{ flex: 1 }}>
          <Text variant="label" heading>{take.mine ? "You" : who} <Text variant="label" color="muted" weight={500} heading={false}>wrote a Take</Text></Text>
          <Text variant="caption" color="muted" truncate>{context}</Text>
        </View>
      </View>
      <Body onOpen={onOpen} testID={`take-open-${take.id}`}>
        {photos.length ? (
          <View style={{ flexDirection: "row", gap: 2 }}>
            {photos.slice(0, 3).map((p) => <Image key={p.id} source={{ uri: p.url! }} style={{ flex: 1, height: 150 }} accessibilityLabel="Photo from the Take" />)}
          </View>
        ) : art ? <Illustration kind={art} variant={variantFor(take.id)} style={{ height: 130 }} /> : null}
        <View style={{ paddingHorizontal: 14, paddingTop: 12, paddingBottom: showReactions ? 4 : 14 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Stars value={take.overall} />
              <Text variant="caption" weight={700}>{take.overall}</Text>
            </View>
            {badge ? <Badge tone="success" icon="seal-check" iconWeight="fill">{badge}</Badge> : null}
          </View>
          {crit ? <Text variant="caption" color="muted" style={{ marginTop: 6 }}>{crit}</Text> : null}
          {take.isSafetyReport ? <View style={{ marginTop: 8 }}><Badge tone="warning" icon="warning">Safety report</Badge></View> : null}
          {take.status !== "live" ? (
            <View style={{ marginTop: 8 }}><Badge tone="error" icon="eyes">{take.status === "removed" ? "Removed: only you see this" : "Hidden while we check it"}</Badge></View>
          ) : null}
          {take.text ? <Text variant="body" style={{ marginTop: 8 }} lines={onOpen ? 5 : undefined}>{take.text}</Text> : null}
          {take.tags.length + take.customTags.length ? (
            <Text variant="caption" color="muted" style={{ marginTop: 6 }}>{[...take.tags, ...take.customTags].map((t) => t.replace(/-/g, " ")).join(" · ")}</Text>
          ) : null}
        </View>
      </Body>
      {showReactions ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, paddingHorizontal: 14, paddingTop: 8, paddingBottom: 14, alignItems: "center" }} role="group" aria-label="React to this Take">
          {reactions.map((r) => {
            const n = take.reactions.counts[r.kind] ?? 0;
            const on = take.reactions.mine.includes(r.kind);
            return (
              <Chip key={r.kind} size="sm" icon={r.icon} selectedLook="soft" selected={on}
                onPress={onReact && !take.mine && (!r.mutual || mutual || on) ? () => onReact(r.kind, !on) : undefined}>
                {n ? `${r.label} · ${n}` : r.label}
              </Chip>
            );
          })}
          {!take.commentsOff ? (
            <Pressable onPress={onOpen} disabled={!onOpen} role="link" aria-label={`${take.commentCount} comments`} style={{ flexDirection: "row", alignItems: "center", gap: 4, minHeight: 32, paddingHorizontal: 4 }}>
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
  return <Pressable role="link" accessibilityHint="Opens the Take and its comments" onPress={onOpen} testID={testID}>{children}</Pressable>;
}
