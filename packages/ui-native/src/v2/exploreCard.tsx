// The one Explore card (UI plan 2.2, row pui03): a place, an event or a thing to do, drawn the same way.
// Photo, title and verified seal, one meta line, up to 2 reasons, a social or rating line, at most one tag,
// the actions, and a "More" menu with Why this and Not for me (with Undo).
// Built from v2 kit parts and the v2 theme only. packages/ui-web has the same part with the same props
// (onClick there, onPress here). The block between the two "rules" markers is the same text in both kits.
import { useEffect, useRef, useState } from "react";
import { AppState, View } from "react-native";
import { MAX_CARD_REASONS, shownReasons, type ExploreReason } from "../explore/model";
import { AvatarStack, Icon, Photo, Skeleton, Tag, Text, type IconName } from "./base";
import { Pressable } from "./press";
import type { Person } from "./feed";
import { GroupedList, Sheet } from "./structure";
import { tokens } from "./tokens";
import { useTheme } from "./theme";

/* ---- rules: the same text in both kits (start) ---- */

export type ExploreCardKind = "place" | "event" | "thing";
export type ExploreCardWarning = "sold-out" | "cancelled" | "not-rechecked" | "hours-stale";
/** The buzz label in the shape ranking.buzzText() gives: the pill's words and the sentence a screen reader says. */
export type ExploreCardBuzz = { pill: string; spoken: string };
/**
 * The line under the reasons: faces and a line ("Wanjiru went"), a line about nobody ("Hosted by the venue"),
 * or one rating from one source. Faces are about the viewer's friends, so that form is always personal:
 * `personal` is not read. Put only words that name no person in `publicText`; it shows on a shared card.
 */
export type ExploreCardSocial =
  | { people: Person[]; text: string; personal?: boolean }
  | { publicText: string }
  | { rating: number; source: string; count: number };
/** The one tag a card draws. `spoken` is what a screen reader says for it. */
export type ExploreCardTag = { kind: "warning" | "unconfirmed" | "buzz" | "new"; text: string; spoken: string };

const WARNING_WORDS: Record<ExploreCardWarning, string> = {
  "sold-out": "Sold out",
  cancelled: "Cancelled",
  "not-rechecked": "Not re-checked yet",
  "hours-stale": "Hours may be out of date",
};

/**
 * The ONE tag to draw, or null. First that applies wins: a warning, then Unconfirmed, then the buzz pill,
 * then New this week. A warning this build has no words for is still a warning: the card was flagged.
 */
export function cardTag(props: { warning?: ExploreCardWarning; unconfirmed?: boolean; buzz?: ExploreCardBuzz | null; isNew?: boolean }): ExploreCardTag | null {
  const { warning, unconfirmed, buzz, isNew } = props;
  if (warning) {
    const text = Object.hasOwn(WARNING_WORDS, warning) ? WARNING_WORDS[warning] : "Check before you go";
    return { kind: "warning", text, spoken: text };
  }
  if (unconfirmed) return { kind: "unconfirmed", text: "Unconfirmed", spoken: "Unconfirmed" };
  const pill = buzz && typeof buzz.pill === "string" ? buzz.pill.trim() : "";
  if (pill) return { kind: "buzz", text: pill, spoken: typeof buzz?.spoken === "string" && buzz.spoken.trim() ? buzz.spoken.trim() : pill };
  if (isNew) return { kind: "new", text: "New this week", spoken: "New this week" };
  return null;
}

type Audience = { shared?: boolean; personalised?: boolean; locationOn?: boolean };

/** Personal lines show only to the person, with personalisation on. Left out counts as shared and as off. */
const mayShowPersonal = (a: Audience) => a.shared === false && a.personalised === true;

/**
 * The reasons the card may draw, at most MAX_CARD_REASONS. The rule is shownReasons() in explore/model.ts:
 * it fails closed, a sensitive reason is never drawn, and the card adds only the empty-text filter and the limit.
 */
export function cardReasons(reasons: readonly ExploreReason[] | undefined, opts: Audience = {}): ExploreReason[] {
  const given = (reasons ?? []).filter((r) => !!r && typeof r.text === "string" && r.text.trim() !== "");
  return shownReasons(given, { shared: opts.shared, personalised: opts.personalised, locationOn: opts.locationOn }).slice(0, MAX_CARD_REASONS);
}

/** The social line that may be drawn: a rating of 1 to 5 from at least one person, a friends line under the same rule as personal reasons. */
function shownSocial(social: ExploreCardSocial | undefined, opts: Audience): ExploreCardSocial | null {
  if (!social) return null;
  if ("people" in social) {
    if (typeof social.text !== "string" || social.text.trim() === "") return null;
    return mayShowPersonal(opts) ? social : null;
  }
  if ("publicText" in social) return typeof social.publicText === "string" && social.publicText.trim() !== "" ? social : null;
  const rated = Number.isFinite(social.rating) && social.rating >= 1 && social.rating <= 5 && Number.isFinite(social.count) && social.count >= 1;
  const ok = rated && typeof social.source === "string" && social.source.trim() !== "";
  return ok ? social : null;
}

/** Counts are rounded down and never zero: 58, 860, 1.2k. */
function countText(n: number): string {
  if (!Number.isFinite(n) || n < 1) return "";
  if (n < 1000) return String(Math.floor(n));
  if (n < 1_000_000) return `${Math.floor(n / 100) / 10}k`;
  return `${Math.floor(n / 100_000) / 10}m`;
}

function socialSpoken(social: ExploreCardSocial | null): string {
  if (!social) return "";
  if ("rating" in social) {
    const count = countText(social.count);
    return `Rated ${social.rating.toFixed(1)} out of 5 on ${social.source.trim()}${count ? `, ${count} ${count === "1" ? "rating" : "ratings"}` : ""}`;
  }
  return "publicText" in social ? social.publicText : social.text;
}

const sentence = (s: string) => {
  const t = s.replace(/\s*·\s*/g, ", ").trim();
  return t === "" || /[.!?]$/.test(t) ? t : `${t}.`;
};

/** What a screen reader says for the card: full sentences, in reading order. */
function cardLabel(p: { title: string; verified?: boolean; meta: string; reasons: readonly ExploreReason[]; social: ExploreCardSocial | null; tag: ExploreCardTag | null }): string {
  return [p.title, p.verified ? "Verified" : "", p.meta, ...p.reasons.map((r) => r.text), socialSpoken(p.social), p.tag?.spoken ?? ""]
    .map(sentence)
    .filter(Boolean)
    .join(" ");
}

type CardAction = { key: string; label: string; icon: IconName; run: () => void; on?: boolean };
type ActionProps = { kind: ExploreCardKind; warning?: ExploreCardWarning; onBook?: () => void; onTickets?: () => void; onDirections?: () => void; onPlanThis?: () => void; onSave?: () => void; saved?: boolean };

/**
 * Each kind has its own first action, then Plan this and Save. An action with no callback is not drawn,
 * and a sold out or cancelled card offers nothing to book or buy.
 */
function cardActions(p: ActionProps): CardAction[] {
  const list: CardAction[] = [];
  const closed = p.warning === "sold-out" || p.warning === "cancelled";
  if (p.kind === "place" && p.onBook && !closed) list.push({ key: "book", label: "Book", icon: "calendar-check", run: p.onBook });
  if (p.kind === "event" && p.onTickets && !closed) list.push({ key: "tickets", label: "Get tickets", icon: "ticket", run: p.onTickets });
  if (p.kind === "thing" && p.onDirections) list.push({ key: "directions", label: "Directions", icon: "navigation-arrow", run: p.onDirections });
  if (p.onPlanThis) list.push({ key: "plan", label: "Plan this", icon: "users-three", run: p.onPlanThis });
  if (p.onSave) list.push({ key: "save", label: "Save", icon: "bookmark-simple", run: p.onSave, on: !!p.saved });
  return list;
}

/** How long "Hidden. Undo" stays before the app is told. */
const UNDO_MS = 5000;

type NotForMeBox = { timer: ReturnType<typeof setTimeout> | null; told: boolean; onNotForMe?: () => void; onUndo?: () => void };

/** Ends a running Undo wait now and tells the app. False when no wait was running. */
function tellNow(b: NotForMeBox): boolean {
  if (b.timer === null) return false;
  clearTimeout(b.timer);
  b.timer = null;
  b.told = true;
  b.onNotForMe?.();
  return true;
}

/**
 * Not for me: the card hides at once and the app is told only when the Undo time ends. Undo inside that
 * time brings the card back and the app never hears of it. If the card leaves the screen, or is given
 * another item, while the time is still running, the choice stands and the app is told then.
 * `item` names what the card is showing: the hidden state belongs to it, not to the mounted card.
 */
function useNotForMe(item: string, onNotForMe: (() => void) | undefined, onUndo: (() => void) | undefined) {
  const [at, setAt] = useState<{ item: string; phase: "shown" | "undo" | "told" }>({ item, phase: "shown" });
  const state = at.item === item ? at.phase : "shown";
  const box = useRef<NotForMeBox>({ timer: null, told: false });
  useEffect(() => {
    box.current.onNotForMe = onNotForMe;
    box.current.onUndo = onUndo;
  });
  // On an item change this clean-up runs before the effect above stores the new callbacks, so the old item's are told.
  useEffect(() => {
    const b = box.current;
    return () => {
      if (tellNow(b)) setAt({ item, phase: "told" });
      b.told = false;
    };
  }, [item]);
  const hide = () => {
    const b = box.current;
    if (b.timer !== null) return;
    b.told = false;
    setAt({ item, phase: "undo" });
    b.timer = setTimeout(() => {
      b.timer = null;
      b.told = true;
      setAt({ item, phase: "told" });
      b.onNotForMe?.();
    }, UNDO_MS);
  };
  const undo = () => {
    const b = box.current;
    // The time can end before Undo leaves the screen. The app has been told then, so there is nothing to undo.
    if (b.told) return;
    if (b.timer !== null) clearTimeout(b.timer);
    b.timer = null;
    setAt({ item, phase: "shown" });
    b.onUndo?.();
  };
  /** The page or the app is going away: the choice stands, so the app is told now. */
  const flush = () => {
    if (tellNow(box.current)) setAt({ item, phase: "told" });
  };
  return { state, hide, undo, flush };
}

/* ---- rules: the same text in both kits (end) ---- */

export type ExploreCardProps = {
  /** Names the place, event or thing shown. A screen that reuses a mounted card must pass it; left out, kind and title stand in. */
  itemId?: string;
  kind: ExploreCardKind;
  title: string;
  /** A small seal after the title. Never a tag. */
  verified?: boolean;
  /** Photo address, or null: the "No photo yet" tile (also when the photo fails to load). */
  photo?: string | null;
  /** One ready line: "Rooftop grill · Westlands · KSh 1,800 a head". */
  meta: string;
  /** The card draws at most two, and only those cardReasons() lets through. */
  reasons?: readonly ExploreReason[];
  /** A shared screen (a plan, a guest link, a vote). Left out counts as shared. */
  shared?: boolean;
  /** Personalisation is on for this person. Left out counts as off. */
  personalised?: boolean;
  /** Location is on for this person. Only the distance reason needs it. Left out counts as off. */
  locationOn?: boolean;
  social?: ExploreCardSocial;
  warning?: ExploreCardWarning;
  unconfirmed?: boolean;
  buzz?: ExploreCardBuzz | null;
  isNew?: boolean;
  /** A skeleton card of the same size. */
  loading?: boolean;
  onPress?: () => void;
  onBook?: () => void;
  onTickets?: () => void;
  onDirections?: () => void;
  onPlanThis?: () => void;
  onSave?: () => void;
  saved?: boolean;
  /** Menu rows. A row with no callback is not drawn. "Why this?" only calls onWhy. */
  onWhy?: () => void;
  /** Called once, when the 5 seconds of "Hidden. Undo" end without Undo. */
  onNotForMe?: () => void;
  onUndo?: () => void;
  onShare?: () => void;
  onReport?: () => void;
  /** Draws the collapsed "Hidden. Undo" row (stories, or a screen that keeps the hidden state itself). */
  hidden?: boolean;
  /** Draws the menu open and in place instead of over the screen (stories and tests). */
  menuInline?: boolean;
};

const PHOTO_RATIO = 4 / 3;
const HIT = tokens.space["cell-min"];
/** Lines up an icon button's glyph with the edge of the photo. */
const ICON = 22;
const EDGE = (HIT - ICON) / 2;

function IconAction({ icon, label, onPress, on }: { icon: IconName; label: string; onPress: () => void; on?: boolean }) {
  const c = useTheme().colors;
  return (
    <Pressable role="button" aria-label={label} aria-selected={on} onPress={onPress}
      style={{ width: HIT, height: HIT, borderRadius: tokens.radius.pill, alignItems: "center", justifyContent: "center" }}>
      <Icon name={icon} size={ICON} color={on ? c["primary-text"] : c["text-2"]} fill={on} />
    </Pressable>
  );
}

function MenuRow({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const c = useTheme().colors;
  return (
    <Pressable role="button" aria-label={label} onPress={onPress} feedback="row"
      style={{ flexDirection: "row", alignItems: "center", gap: tokens.space[3], minHeight: HIT, minWidth: HIT, paddingVertical: 11, paddingHorizontal: tokens.space[4] }}>
      <Icon name={icon} size={ICON} color={c["text-2"]} />
      <Text variant="body-lg">{label}</Text>
    </Pressable>
  );
}

/** True once this photo could not be loaded, so the card shows "No photo yet". A new address starts again. */
function usePhotoFailed(uri: string | null | undefined) {
  const [failed, setFailed] = useState<string | null>(null);
  return [!!uri && failed === uri, () => { if (uri) setFailed(uri); }] as const;
}

export function ExploreCard(props: ExploreCardProps) {
  const { title, verified, photo, meta, reasons, shared, personalised, locationOn, social, loading, onPress, onWhy, onNotForMe, onUndo, onShare, onReport, hidden, menuInline } = props;
  const c = useTheme().colors;
  const [menuOpen, setMenuOpen] = useState(false);
  const notForMe = useNotForMe(props.itemId ?? `${props.kind}\n${title}`, onNotForMe, onUndo);
  const [photoFailed, onPhotoError] = usePhotoFailed(loading ? null : photo);
  // An app in the background may be killed without unmounting the card. Listens only while Undo is offered.
  useEffect(() => {
    if (notForMe.state !== "undo") return;
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "background") notForMe.flush();
    });
    return () => sub.remove();
  }, [notForMe.state]);

  if (loading) {
    return (
      <View testID="xc" role="progressbar" aria-label="Loading" aria-busy>
        <View aria-hidden style={{ aspectRatio: PHOTO_RATIO, borderRadius: tokens.radius.lg, backgroundColor: c.fill }} />
        <View style={{ height: 22, justifyContent: "center", marginTop: tokens.space[2] }}><Skeleton width="55%" height={14} /></View>
        <View style={{ height: 20, justifyContent: "center", marginTop: 2 }}><Skeleton width="85%" height={12} /></View>
        <View style={{ height: 20, justifyContent: "center", marginTop: 2 }}><Skeleton width="70%" height={12} /></View>
        <View style={{ height: HIT, marginTop: tokens.space[1] }} />
      </View>
    );
  }

  if (hidden || notForMe.state !== "shown") {
    return (
      <View testID="xc" role="status" aria-live="polite"
        style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: tokens.space[3], minHeight: HIT, paddingLeft: tokens.space[4], paddingRight: tokens.space[1], borderRadius: tokens.radius.md, backgroundColor: c.fill }}>
        <Text variant="body" color="text-2">Hidden.</Text>
        {notForMe.state !== "told" ? (
          <Pressable role="button" aria-label={`Undo, show ${title} again`} onPress={notForMe.undo}
            style={{ minHeight: HIT, minWidth: HIT, paddingHorizontal: tokens.space[3], alignItems: "center", justifyContent: "center" }}>
            <Text variant="label" color="primary-text">Undo</Text>
          </Pressable>
        ) : null}
      </View>
    );
  }

  const audience = { shared, personalised, locationOn };
  const tag = cardTag(props);
  const shown = cardReasons(reasons, audience);
  const line = shownSocial(social, audience);
  const label = cardLabel({ title, verified, meta, reasons: shown, social: line, tag });
  const actions = cardActions(props);
  const run = (fn: () => void) => () => {
    setMenuOpen(false);
    fn();
  };
  const rows: Array<{ key: string; label: string; icon: IconName; run: () => void }> = [];
  if (onWhy) rows.push({ key: "why", label: "Why this?", icon: "info", run: run(onWhy) });
  if (onNotForMe) rows.push({ key: "hide", label: "Not for me", icon: "x", run: run(notForMe.hide) });
  if (onShare) rows.push({ key: "share", label: "Share", icon: "export", run: run(onShare) });
  if (onReport) rows.push({ key: "report", label: "Report a problem", icon: "flag-banner", run: run(onReport) });
  const hasMenu = rows.length > 0;
  const count = line && "rating" in line ? countText(line.count) : "";

  const body = (
    <>
      <Photo uri={photoFailed ? null : photo} onError={onPhotoError} height={0} style={{ height: "auto", aspectRatio: PHOTO_RATIO }}>
        {tag ? (
          <View testID="xc-tag" style={{ position: "absolute", top: tokens.space[3], right: tokens.space[3], borderRadius: tokens.radius.pill, backgroundColor: c["photo-glass"] }}>
            <Tag kind="glass" icon={tag.kind === "buzz" ? "trend-up" : undefined}>{tag.text}</Tag>
          </View>
        ) : null}
      </Photo>
      <View style={{ flexDirection: "row", alignItems: "center", gap: tokens.space[1], marginTop: tokens.space[2] }}>
        <Text variant="headline" lines={1} style={{ flexShrink: 1 }}>{title}</Text>
        {verified ? <View testID="xc-seal"><Icon name="seal-check" size={16} fill color={c["primary-text"]} /></View> : null}
      </View>
      <Text variant="body" color="text-2" lines={2} style={{ marginTop: 2 }}>{meta}</Text>
      {shown.length ? (
        <View testID="xc-reasons" style={{ marginTop: 2 }}>
          <Text variant="body" lines={2}>{shown.map((r) => r.text).join(" · ")}</Text>
        </View>
      ) : null}
      {line ? (
        <View testID="xc-social" style={{ flexDirection: "row", alignItems: "center", gap: tokens.space[1], marginTop: tokens.space[1] }}>
          {"rating" in line ? (
            <>
              <Icon name="star" size={13} fill color={c.text} />
              <Text variant="footnote" color="text-muted" lines={1} style={{ flexShrink: 1, fontVariant: ["tabular-nums"] }}>
                <Text variant="footnote" weight={600}>{line.rating.toFixed(1)}</Text> {line.source.trim()}{count ? ` (${count})` : ""}
              </Text>
            </>
          ) : "publicText" in line ? (
            <Text variant="footnote" color="text-muted" lines={1} style={{ flexShrink: 1 }}>{line.publicText}</Text>
          ) : (
            <>
              {Array.isArray(line.people) && line.people.length ? <AvatarStack people={line.people} size={20} max={3} ring={c.bg} /> : null}
              <Text variant="footnote" color="text-muted" lines={1} style={{ flexShrink: 1 }}>{line.text}</Text>
            </>
          )}
        </View>
      ) : null}
    </>
  );

  return (
    <View testID="xc">
      {onPress ? (
        <Pressable role="button" aria-label={label} onPress={onPress} onLongPress={hasMenu ? () => setMenuOpen(true) : undefined} style={{ minHeight: HIT, minWidth: HIT }}>
          {body}
        </Pressable>
      ) : hasMenu ? (
        <Pressable role="group" aria-label={label} onLongPress={() => setMenuOpen(true)}>
          {body}
        </Pressable>
      ) : (
        <View accessible role="group" aria-label={label}>{body}</View>
      )}
      {actions.length || hasMenu ? (
        <View style={{ flexDirection: "row", alignItems: "center", marginTop: tokens.space[1], marginHorizontal: -EDGE }}>
          {actions.map((a) => <IconAction key={a.key} icon={a.icon} label={a.label} on={a.on} onPress={a.run} />)}
          <View style={{ flex: 1 }} />
          {hasMenu ? <IconAction icon="dots-three" label="More" onPress={() => setMenuOpen(true)} /> : null}
        </View>
      ) : null}
      {hasMenu ? (
        <Sheet open={menuOpen || !!menuInline} title={title} onClose={() => setMenuOpen(false)} grouped inline={menuInline}>
          <GroupedList inset={tokens.space[4]}>
            {rows.map((r) => <MenuRow key={r.key} icon={r.icon} label={r.label} onPress={r.run} />)}
          </GroupedList>
        </Sheet>
      ) : null}
    </View>
  );
}
