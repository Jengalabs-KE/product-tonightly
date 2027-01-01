import { isMadeUpVenueName, MADE_UP_VENUE } from "@tonightly/contracts";
import { memo, type ReactElement, type ReactNode } from "react";
import { Share, View, type StyleProp, type ViewStyle } from "react-native";
import { Credential, Icon, IconButton, Photo, PressMenu, Pressable, ProofLine, Stars, Surface, Tag, Text, TrustMark, TAP, radius, space, tokens, trustText, useTheme, type PressMenuItem } from "@/src/ui";
import { listCountText, matchText, newInReason, type HubItem } from "../hub/cards";
import { notForMe, useNotForMe } from "../hub/notForMe";
import { shortDate } from "../hub/time";
import type { BadgeSpec, Checked } from "../hub/words";
import { useOffline } from "@/src/shell/OfflineBanner";
import { CardPhoto, useCardPhoto } from "./CardPhoto";

/** The width of a card in a row (the kit's Tonight shelf: 156 to 168). */
export const TILE_WIDTH = 168;
/** Events and collections are wider (the kit's EventCard: 200). */
export const EVENT_TILE_WIDTH = 200;

const loud = (b: BadgeSpec) => b.tone === "warning" || b.tone === "error";

/**
 * Warnings first, and every warning shown: a hidden "Peanut allergy: not confirmed" would read as
 * confirmed safe. Only calm badges ("New", "18+, bring ID", "Offer") are capped, with a "+N" for the rest.
 */
export function visibleBadges(list: BadgeSpec[], calmMax: number): { shown: BadgeSpec[]; more: number } {
  const warnings = list.filter(loud);
  const calm = list.filter((b) => !loud(b));
  return { shown: [...warnings, ...calm.slice(0, calmMax)], more: Math.max(0, calm.length - calmMax) };
}

/**
 * One tag at most goes on the photo (kit rule): the first short, calm badge ("New", "18+, bring ID", "Offer").
 * Everything else, and every warning (allergy, hours, status), goes under the title, in full.
 */
export function splitBadges(list: BadgeSpec[]): { art: BadgeSpec[]; below: BadgeSpec[] } {
  const art: BadgeSpec[] = [];
  const below: BadgeSpec[] = [];
  for (const b of list) {
    const calm = !loud(b) && b.text.length <= 13;
    if (calm && art.length < 1) art.push(b);
    else below.push(b);
  }
  return { art, below };
}

/** One flag as a line: a warning in the warning colour with its icon, a calm one in muted text. */
function Flag({ b }: { b: BadgeSpec }) {
  const colour = b.tone === "error" ? "error" : b.tone === "warning" ? "warning" : b.tone === "success" ? "success" : "text-muted";
  const c = useTheme().colors;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space[1] }}>
      {b.icon || loud(b) ? <Icon name={(b.icon as never) ?? (b.tone === "error" ? "warning-circle" : "warning")} size={14} fill color={c[colour]} /> : null}
      <Text variant="footnote" color={colour} weight={loud(b) ? 600 : 400} style={{ flexShrink: 1 }}>{b.text}</Text>
    </View>
  );
}

function Flags({ list, max = 3, lead }: { list: BadgeSpec[]; max?: number; lead?: ReactNode }) {
  const { shown, more } = visibleBadges(list, max);
  if (!shown.length && !lead) return null;
  return (
    <View style={{ gap: space[1] }}>
      {lead}
      {shown.map((b) => <Flag key={b.text} b={b} />)}
      {more ? <Text variant="footnote" color="text-muted">{`+${more} more`}</Text> : null}
    </View>
  );
}

/** The small line every card has (docs/product/11): when it was checked, then where it came from. */
export function CardProof({ checked, source }: { checked: Checked; source: string }) {
  return <ProofLine text={checked.text} stale={checked.stale} neutral={checked.neutral} source={source} />;
}

function EndsFlag({ item }: { item: HubItem }) {
  if (item.kind !== "deal" || !item.until) return null;
  return <Flag b={{ text: `Ends ${shortDate(item.until)}`, tone: "dusk", icon: "clock" as never }} />;
}

/** Everything a card says, in one sentence for screen readers. */
export function spokenCard(item: HubItem, offline = false): string {
  const proof = `${item.checked.text}${item.checked.stale ? ", may be out of date" : ""}${item.source ? `. Source: ${item.source}` : ""}`;
  const flags = item.badges.map((b) => b.text).join(". ");
  switch (item.kind) {
    case "place":
      return [item.name, item.meta, item.travel, offline ? null : openWords(item), item.rating ? `${item.rating} out of 5 on Plansy` : null, reasonOf(item) ?? item.why, flags, item.noLiveInfo ? "No live space info yet" : null, item.claimed ? "Claimed by the venue" : null, proof].filter(Boolean).join(". ");
    case "event":
      return [item.title, item.when, item.where, item.price, reasonOf(item), item.label === "found" ? null : trustText(item.label), flags, proof].filter(Boolean).join(". ");
    case "deal":
      return [item.title, item.meta, flags, proof].filter(Boolean).join(". ");
    case "list":
      return [item.title, listCountText(item), proof].filter(Boolean).join(". ");
    default:
      return [`${item.author} ${item.kind === "visit" ? "went to" : "wrote a Take on"} ${item.target}`, item.overall ? `${item.overall} out of 5` : null, item.text, item.verified ? "Verified visit" : null, proof].filter(Boolean).join(". ");
  }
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
    case "list": return [listCountText(item), item.curated ? "Plansy collection" : null].filter(Boolean).join(" · ");
    default: return item.text ?? "";
  }
}

/** Why the engine chose it, less what the card's own lines say already. */
function reasonOf(item: Extract<HubItem, { kind: "place" | "event" }>): string | null {
  return newInReason(matchText(item.match), item.kind === "event" ? [item.when, item.where, item.price] : [item.meta, item.travel]);
}

/** The verified or unconfirmed word on an event. "Found" says nothing a person can use, so it is left out (F8). */
function EventTrust({ item }: { item: Extract<HubItem, { kind: "event" }> }) {
  if (item.label === "found") return null;
  return <TrustMark kind={item.label} />;
}

/** The open word on a place card. Hours nobody checked in the last 7 days never say "Open now". */
export function openWords(item: Extract<HubItem, { kind: "place" }>): string | null {
  if (item.openNow === null) return null;
  if (item.hoursStale) return item.openNow ? "Usually open now" : "Hours may have changed";
  return item.openNow ? "Open now" : "Closed now";
}

/** The open word, when the feed knows. Nothing while offline: a saved card can't know what is open now. */
function OpenLine({ item }: { item: HubItem }) {
  const offline = useOffline();
  if (offline || item.kind !== "place" || item.openNow === null) return null;
  return <Text variant="footnote" weight={600} color={item.openNow && !item.hoursStale ? "success" : "text-muted"}>{openWords(item)}</Text>;
}

function Why({ text }: { text: string | null }) {
  const c = useTheme().colors;
  if (!text) return null;
  // An opening date is a fact, not a reason it fits: a clock, not a green tick.
  const date = text.startsWith("Opens ");
  return (
    <View style={{ flexDirection: "row", gap: space[1], alignItems: "flex-start" }}>
      <Icon name={date ? ("clock" as never) : ("check-circle" as never)} fill={!date} size={15} color={date ? c["text-2"] : c.success} />
      <Text variant="footnote" weight={600} style={{ flex: 1 }}>{text}</Text>
    </View>
  );
}

/**
 * Why this card is suggested: the engine's reason, and its score when switched on, on one line (T23). A place with no reason
 * from the engine keeps the feed's own words ("New this week"); with neither, nothing is drawn.
 */
function Suggested({ item }: { item: HubItem }) {
  if (item.kind !== "place" && item.kind !== "event") return null;
  const match = reasonOf(item);
  const why = item.kind === "place" ? item.why : null;
  // A match with no reason does not replace the feed's words: draw both.
  if (item.match?.reason) return <Why text={match} />;
  return (
    <>
      <Why text={match} />
      <Why text={why} />
    </>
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

function SaveButton({ saved, name, onPress, onPhoto }: { saved: boolean; name: string; onPress: () => void; onPhoto?: boolean }) {
  return <IconButton icon={"heart" as never} onPhoto={onPhoto} selected={saved} label={saved ? `Saved: ${name}. Tap to unsave` : `Save ${name}`} onPress={onPress} />;
}

const SOLD_OUT = "Sold out";

/** White words on solid ink: the same on every photo, light or dark (F22). */
export function DarkTag({ children }: { children: string }) {
  const c = useTheme().colors;
  return (
    <View style={{ alignSelf: "flex-start", paddingHorizontal: space[2], paddingVertical: 3, borderRadius: radius.sm, backgroundColor: tokens.color.neutral.ink }}>
      <Text variant="footnote" weight={600} color="inherit" style={{ color: c["on-photo"] }}>{children}</Text>
    </View>
  );
}

/**
 * The one tag a card carries on its photo: its first calm badge. An event's date is not one: it can be long enough to
 * run under the heart, so it is a line of its own above the name.
 */
function photoTag(item: HubItem): { tag: ReactNode; rest: BadgeSpec[] } {
  const { art, below } = splitBadges(item.badges);
  if (item.kind === "event") {
    // Sold out is the one word an event carries on its photo (F7), on a solid dark tag so it reads on any picture.
    const sold = item.badges.find((b) => b.text === SOLD_OUT);
    return { tag: sold ? <DarkTag>{SOLD_OUT}</DarkTag> : undefined, rest: item.badges.filter((b) => b !== sold) };
  }
  const first = art[0];
  return { tag: first ? <Tag kind={first.tone === "new" ? "new" : "glass"}>{first.text}</Tag> : undefined, rest: below };
}

/** The words that go out with a place or an event, as its own page says them. */
function shareWords(item: HubItem & { kind: "place" | "event" }): string {
  const web = process.env.EXPO_PUBLIC_WEB_URL;
  const link = web ? ` ${web.replace(/\/$/, "")}/${item.kind}s/${item.id}` : "";
  return `${item.kind === "place" ? item.name : `${item.title}, ${item.when}`} — found on Plansy${link}`;
}

/**
 * Holding a place or an event card opens its menu: save, share, not for me (M7-06). "Not for me" leaves "Hidden. Undo"
 * where the card was. Other kinds of card have no menu.
 */
function Held({ item, saved, onSave, style, children }: Pick<CardProps, "item" | "saved" | "onSave"> & { style?: StyleProp<ViewStyle>; children: ReactElement }) {
  const gone = useNotForMe(item.key);
  if (item.kind !== "place" && item.kind !== "event") return children;
  const name = title(item);
  if (gone) {
    return (
      <View role="status" style={[{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space[2], minHeight: TAP, paddingLeft: space[3] }, style]}>
        <Text variant="body" color="text-2">Hidden.</Text>
        <Pressable role="button" feedback="dim" aria-label={`Undo, show ${name} again`} onPress={() => notForMe.undo(item.key)}
          style={{ minHeight: TAP, minWidth: TAP, paddingHorizontal: space[3], alignItems: "center", justifyContent: "center" }}>
          <Text variant="label" color="primary-text">Undo</Text>
        </Pressable>
      </View>
    );
  }
  const items: PressMenuItem[] = [
    ...(onSave ? [{ key: "save", label: saved ? "Remove from saved" : "Save", icon: "heart" as const, onPress: onSave }] : []),
    { key: "share", label: "Share", icon: "export", onPress: () => void Share.share({ message: shareWords(item) }).catch(() => undefined) },
    { key: "hide", label: "Not for me", icon: "x", onPress: () => notForMe.hide(item.key) },
  ];
  return <PressMenu title={name} items={items}>{children}</PressMenu>;
}

/** pf24load: a long name is cut off at its end, where "(demo)" sits, so the card says it on its own line. */
function MadeUp({ name }: { name: string }) {
  return isMadeUpVenueName(name) ? <Text variant="footnote" color="text-2" weight={600}>{MADE_UP_VENUE}</Text> : null;
}

/** A card for a row (Tonight, Explore): the photo (or "No photo yet"), the name, one meta line, the flags and the proof line. */
export const ItemTile = memo(function ItemTile(p: CardProps & { width?: number }) {
  return <Held item={p.item} saved={p.saved} onSave={p.onSave} style={{ width: p.width ?? TILE_WIDTH }}><Tile {...p} /></Held>;
});

function Tile({ item, onPress, saved, onSave, lowData, width = TILE_WIDTH }: CardProps & { width?: number }) {
  const offline = useOffline();
  const photo = useCardPhoto(item.kind === "event" ? "event" : "place", item.kind === "place" || item.kind === "event" ? item.id : item.key);
  if (lowData) return <CompactTile item={item} onPress={onPress} width={width} saved={saved} onSave={onSave} />;
  if (item.kind === "take" || item.kind === "visit") return <TakeTile item={item} onPress={onPress} width={width} />;
  const { tag, rest } = photoTag(item);
  const name = title(item);
  return (
    <View style={{ width }}>
      <Pressable role="button" aria-label={spokenCard(item, offline)} onPress={onPress} onPressIn={photo.claim}>
        <CardPhoto photo={photo}>
          <Photo uri={null} width={width} height={width} radius={radius.lg}>
            {tag ? <View style={{ position: "absolute", top: space[3], left: space[3] }}>{tag}</View> : null}
          </Photo>
        </CardPhoto>
        {item.kind === "event" ? <Text variant="footnote" color="primary-text" weight={600} style={{ marginTop: space[2] }}>{item.when}</Text> : null}
        <Text variant="headline" lines={2} style={{ marginTop: item.kind === "event" ? space[1] : space[2] }}>{name}</Text>
        <MadeUp name={name} />
        <Text variant="footnote" color="text-muted" lines={2} style={{ marginTop: 1 }}>{metaLine(item)}</Text>
      </Pressable>
      <View style={{ gap: space[1], marginTop: space[1] }}>
        <Suggested item={item} />
        <EndsFlag item={item} />
        {item.kind === "event" ? <EventTrust item={item} /> : null}
        <Flags list={rest} max={4} />
        <OpenLine item={item} />
        {item.kind === "place" && item.claimed ? <Credential>Claimed by the venue</Credential> : null}
        <CardProof checked={item.checked} source={item.source} />
      </View>
      {onSave ? <View style={{ position: "absolute", right: space[2], top: space[2] }}><SaveButton onPhoto saved={!!saved} name={name} onPress={onSave} /></View> : null}
    </View>
  );
}

/** Low data: text first, no photo block. */
function CompactTile({ item, onPress, width, saved, onSave }: { item: HubItem; onPress: () => void; width: number; saved?: boolean; onSave?: () => void }) {
  const offline = useOffline();
  const name = title(item);
  return (
    <Surface style={{ width }}>
      <Pressable role="button" feedback="dim" aria-label={spokenCard(item, offline)} onPress={onPress} style={{ padding: space[3], gap: space[1], paddingRight: onSave ? space[16] : space[3] }}>
        {item.kind === "event" ? <Text variant="footnote" color="primary-text" weight={600} lines={1}>{item.when}</Text> : null}
        <Text variant="headline" lines={2}>{name}</Text>
        <MadeUp name={name} />
        <Text variant="footnote" color="text-muted" lines={2}>{metaLine(item)}</Text>
        <Suggested item={item} />
        <OpenLine item={item} />
        <Flags list={item.badges} max={2} lead={<>{item.kind === "event" ? <EventTrust item={item} /> : null}<EndsFlag item={item} /></>} />
        {item.kind === "place" && item.claimed ? <Credential>Claimed by the venue</Credential> : null}
        {item.kind === "take" || item.kind === "visit" ? null : <CardProof checked={item.checked} source={item.source} />}
      </Pressable>
      {onSave ? <View style={{ position: "absolute", right: space[2], top: space[2] }}><SaveButton saved={!!saved} name={name} onPress={onSave} /></View> : null}
    </Surface>
  );
}

function TakeTile({ item, onPress, width }: { item: Extract<HubItem, { kind: "take" | "visit" }>; onPress: () => void; width?: number }) {
  const offline = useOffline();
  return (
    <Surface style={{ width }}>
      <Pressable role="button" feedback="dim" aria-label={spokenCard(item, offline)} onPress={onPress} style={{ padding: space[3], gap: space[2] }}>
        <Text variant="headline" lines={1}>{item.author}</Text>
        <Text variant="footnote" color="text-muted" lines={1}>{item.kind === "visit" ? `Went to ${item.target}` : `On ${item.target}`}</Text>
        {item.verified ? <Credential>Verified visit</Credential> : null}
        {item.overall ? <Stars value={item.overall} /> : null}
        {item.text ? <Text variant="body" lines={3}>{item.text}</Text> : null}
        <Text variant="caption" color="text-muted" lines={1}>{[item.checked.text, item.source].filter(Boolean).join(" · ")}</Text>
      </Pressable>
    </Surface>
  );
}

/** A full-width row for lists (feed screens, Right Now, search results). */
export const ItemRow = memo(function ItemRow(p: CardProps) {
  return <Held item={p.item} saved={p.saved} onSave={p.onSave} style={{ marginHorizontal: space.gutter }}><Row {...p} /></Held>;
});

function Row({ item, onPress, saved, onSave, lowData, extra, testID }: CardProps) {
  const offline = useOffline();
  const c = useTheme().colors;
  const photo = useCardPhoto(item.kind === "event" ? "event" : "place", item.kind === "place" || item.kind === "event" ? item.id : item.key);
  if (item.kind === "take" || item.kind === "visit") return <View style={{ marginHorizontal: space.gutter }}><TakeTile item={item} onPress={onPress} /></View>;
  const name = title(item);
  const { tag, rest } = photoTag(item);
  return (
    <Surface style={{ marginHorizontal: space.gutter }}>
      <View style={{ flexDirection: "row", gap: space[3], padding: space[3], alignItems: "flex-start" }}>
        <Pressable role="button" feedback="dim" testID={testID} aria-label={spokenCard(item, offline)} onPress={onPress} onPressIn={photo.claim}
          style={{ flex: 1, flexDirection: "row", gap: space[3] }}>
          {lowData ? null : <CardPhoto photo={photo} style={{ alignSelf: "flex-start" }}><Photo uri={null} width={76} height={76} radius={radius.md} quiet /></CardPhoto>}
          <View style={{ flex: 1, gap: space[1] }}>
            {item.kind === "event" ? <Text variant="footnote" color="primary-text" weight={600}>{item.when}</Text> : null}
            <Text variant="headline" lines={2}>{name}</Text>
            <MadeUp name={name} />
            <Text variant="footnote" color="text-muted" lines={2}>{metaLine(item)}</Text>
            <Suggested item={item} />
            <OpenLine item={item} />
            {item.kind === "place" && item.rating ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: space[1] }}>
                <Icon name="star" fill size={14} color={c.text} />
                <Text variant="footnote" weight={600}>{`${item.rating} on Plansy`}</Text>
              </View>
            ) : null}
            {tag || rest.length || item.kind === "event" || item.kind === "deal" ? (
              <View style={{ marginTop: space[1], gap: space[1] }}>
                {item.kind === "event" ? null : tag}
                <Flags list={item.kind === "event" ? item.badges : rest} max={3} lead={<>{item.kind === "event" ? <EventTrust item={item} /> : null}<EndsFlag item={item} /></>} />
              </View>
            ) : null}
            {item.kind === "place" && item.claimed ? <Credential>Claimed by the venue</Credential> : null}
          </View>
        </Pressable>
        {onSave ? <SaveButton saved={!!saved} name={name} onPress={onSave} /> : null}
      </View>
      {/* The proof line runs the card's full width, so the source is never cut short. */}
      <View style={{ paddingHorizontal: space[3], paddingBottom: space[3], gap: space[2] }}>
        <CardProof checked={item.checked} source={item.source} />
        {extra}
      </View>
    </Surface>
  );
}
