import {
  Badge, Card, CredentialMark, Freshness, Icon, IconButton, Illustration, PlaceCard, Stars, Text, TrustLabel, trustText, useTheme, type ArtKind,
} from "@tonightly/ui-native";
import { memo, type ReactNode } from "react";
import { Pressable, View, type DimensionValue } from "react-native";
import type { BadgeSpec, Checked } from "../hub/words";
import type { HubItem } from "../hub/cards";
import { shortDate } from "../hub/time";

const loud = (b: BadgeSpec) => b.tone === "warning" || b.tone === "error";

/**
 * Warnings first, and every warning shown: a hidden "Peanut allergy: not confirmed" would read as
 * confirmed safe. Only calm badges ("New", "18+", "Offer") are capped, with a "+N" for the rest.
 */
export function visibleBadges(list: BadgeSpec[], calmMax: number): { shown: BadgeSpec[]; more: number } {
  const warnings = list.filter(loud);
  const calm = list.filter((b) => !loud(b));
  return { shown: [...warnings, ...calm.slice(0, calmMax)], more: Math.max(0, calm.length - calmMax) };
}

function Badges({ list, max = 3, lead }: { list: BadgeSpec[]; max?: number; lead?: ReactNode }) {
  const { shown, more } = visibleBadges(list, max);
  if (!shown.length && !lead) return null;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 4 }}>
      {lead}
      {shown.map((b) => <Badge key={b.text} tone={b.tone} icon={b.icon}>{b.text}</Badge>)}
      {more ? <Badge tone="promo">{`+${more} more`}</Badge> : null}
    </View>
  );
}

/**
 * Over the art only short, calm badges ("New", "18+", "Offer"), at most two, so nothing is cut off.
 * Warnings (allergy, hours, status) always go under the title, in full.
 */
export function splitBadges(list: BadgeSpec[]): { art: BadgeSpec[]; below: BadgeSpec[] } {
  const art: BadgeSpec[] = [];
  const below: BadgeSpec[] = [];
  for (const b of list) {
    const calm = b.tone !== "warning" && b.tone !== "error" && b.text.length <= 12;
    if (calm && art.length < 2) art.push(b);
    else below.push(b);
  }
  return { art, below };
}

/**
 * The small line every card has (docs/product/11): when it was checked, then where it came from. It
 * stays one line when it fits and wraps rather than cut the source short.
 */
export function ProofLine({ checked, source }: { checked: Checked; source: string }) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 4 }}>
      {checked.neutral ? <Text variant="caption" color="muted">{checked.text}</Text> : <Freshness stale={checked.stale}>{checked.text}</Freshness>}
      <Text variant="caption" color="muted">{`· ${source}`}</Text>
    </View>
  );
}

function EndsBadge({ item }: { item: HubItem }) {
  if (item.kind !== "deal" || !item.until) return null;
  return <Badge tone="dusk" icon="clock">{`Ends ${shortDate(item.until)}`}</Badge>;
}

/** Everything a card says, in one sentence for screen readers. */
export function spokenCard(item: HubItem): string {
  const proof = `${item.checked.text}${item.checked.stale ? ", may be out of date" : ""}. Source: ${item.source}`;
  const flags = item.badges.map((b) => b.text).join(". ");
  switch (item.kind) {
    case "place":
      return [item.name, item.meta, item.travel, item.openNow === true ? "Open now" : item.openNow === false ? "Closed now" : null, item.rating ? `${item.rating} out of 5 on Plansy` : null, item.why, flags, item.noLiveInfo ? "No live space info yet" : null, item.claimed ? "Claimed by the venue" : null, proof].filter(Boolean).join(". ");
    case "event":
      return [item.title, item.when, item.where, item.price, trustText(item.label), flags, proof].filter(Boolean).join(". ");
    case "deal":
      return [item.title, item.meta, flags, proof].filter(Boolean).join(". ");
    case "list":
      return [item.title, item.count !== null ? `${item.count} places` : null, proof].filter(Boolean).join(". ");
    default:
      return [`${item.author} ${item.kind === "visit" ? "went to" : "wrote a Take on"} ${item.target}`, item.overall ? `${item.overall} out of 5` : null, item.text, item.verified ? "Verified visit" : null, proof].filter(Boolean).join(". ");
  }
}

/** Low-data mode: a small tinted tile with an icon instead of an illustration. */
function ArtTile({ art, variant, size, lowData }: { art: ArtKind; variant: number; size: number; lowData?: boolean }) {
  const c = useTheme().colors;
  if (lowData) {
    const icon = art === "music" ? "music-notes" : art === "cafe" ? "fork-knife" : art === "expo" ? "buildings" : art === "comedy" ? "ticket" : "storefront";
    return (
      <View aria-hidden style={{ width: size, height: size, borderRadius: 14, backgroundColor: c["primary-soft"], alignItems: "center", justifyContent: "center" }}>
        <Icon name={icon} size={22} color={c["primary-text"]} />
      </View>
    );
  }
  return <Illustration kind={art} variant={variant} style={{ width: size, height: size, borderRadius: 14 }} />;
}

function title(item: HubItem): string {
  switch (item.kind) {
    case "place": return item.name;
    case "event": return item.title;
    case "deal": return item.title;
    case "list": return item.title;
    default: return `${item.author} on ${item.target}`;
  }
}

function metaLine(item: HubItem): string {
  switch (item.kind) {
    case "place": return [item.meta, item.travel].filter(Boolean).join(" · ");
    case "event": return `${item.where} · ${item.price}`;
    case "deal": return item.meta;
    case "list": return [item.count !== null ? `${item.count} places` : null, item.curated ? "Plansy collection" : null].filter(Boolean).join(" · ");
    default: return item.text ?? "";
  }
}

/** "Open now" or "Closed now" when the feed knows (Right Now promises it). */
function OpenLine({ item }: { item: HubItem }) {
  if (item.kind !== "place" || item.openNow === null) return null;
  return <Text variant="caption" weight={700} color={item.openNow ? "success" : "muted"}>{item.openNow ? "Open now" : "Closed now"}</Text>;
}

function Why({ text }: { text: string | null }) {
  const c = useTheme().colors;
  if (!text) return null;
  // An opening date is a fact, not a reason it fits: a clock, not a green tick.
  const date = text.startsWith("Opens ");
  return (
    <View style={{ flexDirection: "row", gap: 6, alignItems: "flex-start" }}>
      <Icon name={date ? "clock" : "check-circle"} weight={date ? "regular" : "fill"} size={15} color={date ? c["text-2"] : c.success} />
      <Text variant="caption" weight={500} style={{ flex: 1 }}>{text}</Text>
    </View>
  );
}

export type CardProps = {
  item: HubItem;
  onPress: () => void;
  saved?: boolean;
  onSave?: () => void;
  lowData?: boolean;
  /** Under the card, outside its button (Right Now's note, Opening soon's "Notify me"). */
  extra?: ReactNode;
  testID?: string;
};

/** A wide card for carousels (Tonight strip, Explore rows). */
export const ItemTile = memo(function ItemTile({ item, onPress, saved, onSave, lowData, width = 250 }: CardProps & { width?: number }) {
  if (lowData) return <CompactTile item={item} onPress={onPress} width={width} saved={saved} onSave={onSave} />;
  const { art, below } = splitBadges(item.badges);
  if (item.kind === "place" || item.kind === "deal") {
    return (
      <View style={{ width }}>
        <PlaceCard
          width={width}
          name={title(item)}
          meta={metaLine(item)}
          art={item.art}
          artVariant={item.artVariant}
          badges={<Badges list={art} max={2} />}
          why={item.kind === "place" ? item.why ?? undefined : undefined}
          onPress={onPress}
          footer={
            <View style={{ gap: 6 }}>
              <EndsBadge item={item} />
              <Badges list={below} max={4} />
              <OpenLine item={item} />
              {item.kind === "place" && item.claimed ? <CredentialMark>Claimed by the venue</CredentialMark> : null}
              <ProofLine checked={item.checked} source={item.source} />
            </View>
          }
        />
        {onSave ? <SaveButton saved={!!saved} name={title(item)} onPress={onSave} /> : null}
      </View>
    );
  }
  if (item.kind === "event") {
    return (
      <Card width={width}>
        <Pressable role="button" aria-label={spokenCard(item)} onPress={onPress}>
          <Illustration kind={item.art} variant={item.artVariant} style={{ height: 128 }} topLeft={<Badges list={art} max={2} />} />
          <View style={{ paddingHorizontal: 14, paddingTop: 12, paddingBottom: 4, gap: 2 }}>
            <Text variant="overline" color="accent">{item.when}</Text>
            <Text variant="title-3" truncate>{item.title}</Text>
            <Text variant="caption" color="muted" truncate>{item.where}</Text>
            <Text variant="label" style={{ marginTop: 6 }}>{item.price}</Text>
          </View>
        </Pressable>
        <View style={{ paddingHorizontal: 14, paddingBottom: 14, paddingTop: 6, gap: 6 }}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 4 }}>
            <TrustLabel kind={item.label} />
            {below.map((b) => <Badge key={b.text} tone={b.tone} icon={b.icon}>{b.text}</Badge>)}
          </View>
          <ProofLine checked={item.checked} source={item.source} />
        </View>
        {onSave ? <SaveButton saved={!!saved} name={item.title} onPress={onSave} /> : null}
      </Card>
    );
  }
  if (item.kind === "list") {
    return (
      <Card width={width}>
        <Pressable role="button" aria-label={spokenCard(item)} onPress={onPress}>
          <Illustration kind={item.art} variant={item.artVariant} style={{ height: 110 }} />
          <View style={{ padding: 14, gap: 4 }}>
            <Text variant="title-3" truncate>{item.title}</Text>
            <Text variant="caption" color="muted">{metaLine(item)}</Text>
            <ProofLine checked={item.checked} source={item.source} />
          </View>
        </Pressable>
      </Card>
    );
  }
  return <TakeTile item={item} onPress={onPress} width={width} />;
});

/** Low data: text first, a small icon tile, no illustration. */
function CompactTile({ item, onPress, width, saved, onSave }: { item: HubItem; onPress: () => void; width: number; saved?: boolean; onSave?: () => void }) {
  return (
    <Card width={width}>
      <Pressable role="button" aria-label={spokenCard(item)} onPress={onPress} style={{ padding: 12, gap: 6 }}>
        <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
          <ArtTile art={item.art} variant={item.artVariant} size={40} lowData />
          <View style={{ flex: 1 }}>
            {item.kind === "event" ? <Text variant="overline" color="accent" truncate>{item.when}</Text> : null}
            <Text variant="label" heading lines={2}>{title(item)}</Text>
          </View>
        </View>
        <Text variant="caption" color="muted" lines={2}>{metaLine(item)}</Text>
        <OpenLine item={item} />
        <Badges list={item.badges} max={2} lead={<>{item.kind === "event" ? <TrustLabel kind={item.label} /> : null}<EndsBadge item={item} /></>} />
        {item.kind === "place" && item.claimed ? <CredentialMark>Claimed by the venue</CredentialMark> : null}
        <ProofLine checked={item.checked} source={item.source} />
      </Pressable>
      {onSave ? <SaveButton saved={!!saved} name={title(item)} onPress={onSave} /> : null}
    </Card>
  );
}

function TakeTile({ item, onPress, width }: { item: Extract<HubItem, { kind: "take" | "visit" }>; onPress: () => void; width?: DimensionValue }) {
  return (
    <Card width={width}>
      <Pressable role="button" aria-label={spokenCard(item)} onPress={onPress} style={{ padding: 14, gap: 8 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
          <Text variant="label" heading truncate style={{ flex: 1 }}>{item.author}</Text>
          {item.verified ? <TrustLabel kind="verified-visit" /> : null}
        </View>
        <Text variant="caption" color="muted" truncate>{item.kind === "visit" ? `Went to ${item.target}` : `On ${item.target}`}</Text>
        {item.overall ? <Stars value={item.overall} /> : null}
        {item.text ? <Text variant="body" lines={3}>{item.text}</Text> : null}
        <Text variant="caption" color="muted" truncate>{`${item.checked.text} · ${item.source}`}</Text>
      </Pressable>
    </Card>
  );
}

function SaveButton({ saved, name, onPress }: { saved: boolean; name: string; onPress: () => void }) {
  return (
    <View style={{ position: "absolute", right: 10, top: 10 }}>
      <IconButton icon="heart" iconWeight={saved ? "fill" : "regular"} variant="glass" size={40} label={saved ? `Saved: ${name}. Tap to unsave` : `Save ${name}`} selected={saved} onPress={onPress} />
    </View>
  );
}

/** A full-width row for lists (feed screens, Right Now, search results). */
export const ItemRow = memo(function ItemRow({ item, onPress, saved, onSave, lowData, extra, testID }: CardProps) {
  const c = useTheme().colors;
  if (item.kind === "take" || item.kind === "visit") return <TakeTile item={item} onPress={onPress} />;
  const name = title(item);
  return (
    <Card flat>
      <View style={{ flexDirection: "row", gap: 12, padding: 12, alignItems: "flex-start" }}>
        <Pressable role="button" testID={testID} aria-label={spokenCard(item)} onPress={onPress}
          style={({ pressed }) => [{ flex: 1, flexDirection: "row", gap: 12 }, pressed && { opacity: 0.85 }]}>
          <ArtTile art={item.art} variant={item.artVariant} size={lowData ? 52 : 76} lowData={lowData} />
          <View style={{ flex: 1, gap: 3 }}>
            {item.kind === "event" ? <Text variant="overline" color="accent">{item.when}</Text> : null}
            <Text variant="label" heading lines={2} style={{ fontSize: 15 }}>{name}</Text>
            <Text variant="caption" color="muted" lines={2}>{metaLine(item)}</Text>
            {item.kind === "place" ? <Why text={item.why} /> : null}
            <OpenLine item={item} />
            {item.kind === "place" && item.rating ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                <Icon name="star" weight="fill" size={14} color={c["glow-text"]} />
                <Text variant="caption" weight={700}>{`${item.rating} on Plansy`}</Text>
              </View>
            ) : null}
            {item.badges.length || item.kind === "event" || item.kind === "deal" ? (
              <View style={{ marginTop: 4 }}>
                <Badges list={item.badges} max={3} lead={<>{item.kind === "event" ? <TrustLabel kind={item.label} /> : null}<EndsBadge item={item} /></>} />
              </View>
            ) : null}
            {item.kind === "place" && item.claimed ? <CredentialMark>Claimed by the venue</CredentialMark> : null}
          </View>
        </Pressable>
        {onSave ? (
          <IconButton icon="heart" iconWeight={saved ? "fill" : "regular"} size={40} label={saved ? `Saved: ${name}. Tap to unsave` : `Save ${name}`} selected={saved} onPress={onSave} />
        ) : null}
      </View>
      {/* The proof line runs the card's full width, so the source is never cut short. */}
      <View style={{ paddingHorizontal: 12, paddingBottom: 12, marginTop: -4, gap: 8 }}>
        <ProofLine checked={item.checked} source={item.source} />
        {extra}
      </View>
    </Card>
  );
});
