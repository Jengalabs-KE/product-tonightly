// The one Explore card (UI plan 2.2, row pui03): a place, an event or a thing to do, drawn the same way.
// Photo, title and verified seal, one meta line, up to 2 reasons, a social or rating line, at most one tag,
// the actions, and a "More" menu with Why this and Not for me (with Undo).
// Built from v2 kit parts and the v2 theme only. packages/ui-web has the same part with the same props
// (onClick there, onPress here). The block between the two "rules" markers is the same text in both kits.
import { useEffect, useRef, useState } from "react";
import { Image, Pressable, View } from "react-native";
import { MAX_CARD_REASONS, shownReasons, type ExploreReason } from "../explore/model";
import { AvatarStack, Icon, Photo, Skeleton, Tag, Text, type IconName } from "./base";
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
 * The line under the reasons: faces and a line ("Wanjiru went"), or one rating from one source.
 * Faces are about the viewer's friends, so that form counts as personal unless `personal` is false.
 */
export type ExploreCardSocial =
  | { people: Person[]; text: string; personal?: boolean }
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
 * then New this week. A card with a warning never shows buzz, even a warning this build has no words for.
 */
export function cardTag(props: { warning?: ExploreCardWarning; unconfirmed?: boolean; buzz?: ExploreCardBuzz | null; isNew?: boolean }): ExploreCardTag | null {
  const { warning, unconfirmed, buzz, isNew } = props;
  if (warning && Object.hasOwn(WARNING_WORDS, warning)) {
    const text = WARNING_WORDS[warning];
    return { kind: "warning", text, spoken: text };
  }
  if (unconfirmed) return { kind: "unconfirmed", text: "Unconfirmed", spoken: "Unconfirmed" };
  const pill = !warning && buzz && typeof buzz.pill === "string" ? buzz.pill.trim() : "";
  if (pill) return { kind: "buzz", text: pill, spoken: typeof buzz?.spoken === "string" && buzz.spoken.trim() ? buzz.spoken.trim() : pill };
  if (isNew) return { kind: "new", text: "New this week", spoken: "New this week" };
  return null;
}

type Audience = { shared?: boolean; personalised?: boolean };

/** Personal lines show only to the person, with personalisation on. Left out counts as shared and as off. */
const mayShowPersonal = (a: Audience) => a.shared === false && a.personalised === true;

const PERSONAL_CODE = /^(taste|friends|distance)\./;

/** Personal by flag, by code, or because there is no code to judge it by. */
function isPersonalReason(r: ExploreReason): boolean {
  const code = typeof r.code === "string" ? r.code.trim().toLowerCase() : "";
  return !!r.personal || !code || PERSONAL_CODE.test(code);
}

/**
 * The reasons the card may draw, at most MAX_CARD_REASONS. It fails closed: a reason about taste, friends or
 * distance, or one with no code, is personal even without the flag, and personal reasons show only when the
 * screen is not shared and personalisation is on. A sensitive reason is never drawn.
 * (This check belongs in explore/model.ts once the Explore parts fix lands there.)
 */
export function cardReasons(reasons: readonly ExploreReason[] | undefined, opts: Audience = {}): ExploreReason[] {
  const personalOk = mayShowPersonal(opts);
  const marked = (reasons ?? [])
    .filter((r) => !!r && typeof r.text === "string" && r.text.trim() !== "")
    .map((r) => (isPersonalReason(r) ? { ...r, personal: true } : r));
  return shownReasons(marked, { shared: !personalOk, personalised: personalOk }).slice(0, MAX_CARD_REASONS);
}

/** The social line that may be drawn: a rating always, a personal line under the same rule as personal reasons. */
function shownSocial(social: ExploreCardSocial | undefined, opts: Audience): ExploreCardSocial | null {
  if (!social) return null;
  if ("people" in social) {
    if (typeof social.text !== "string" || social.text.trim() === "") return null;
    return social.personal === false || mayShowPersonal(opts) ? social : null;
  }
  const ok = Number.isFinite(social.rating) && social.rating >= 0 && social.rating <= 5 && typeof social.source === "string" && social.source.trim() !== "";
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
  return social.text;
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
type ActionProps = { kind: ExploreCardKind; onBook?: () => void; onTickets?: () => void; onDirections?: () => void; onPlanThis?: () => void; onSave?: () => void; saved?: boolean };

/** Each kind has its own first action, then Plan this and Save. An action with no callback is not drawn. */
function cardActions(p: ActionProps): CardAction[] {
  const list: CardAction[] = [];
  if (p.kind === "place" && p.onBook) list.push({ key: "book", label: "Book", icon: "calendar-check", run: p.onBook });
  if (p.kind === "event" && p.onTickets) list.push({ key: "tickets", label: "Get tickets", icon: "ticket", run: p.onTickets });
  if (p.kind === "thing" && p.onDirections) list.push({ key: "directions", label: "Directions", icon: "navigation-arrow", run: p.onDirections });
  if (p.onPlanThis) list.push({ key: "plan", label: "Plan this", icon: "users-three", run: p.onPlanThis });
  if (p.onSave) list.push({ key: "save", label: "Save", icon: "bookmark-simple", run: p.onSave, on: !!p.saved });
  return list;
}

/** How long "Hidden. Undo" stays before the app is told. */
const UNDO_MS = 5000;

/**
 * Not for me: the card hides at once and the app is told only when the Undo time ends. Undo inside that
 * time brings the card back and the app never hears of it. If the card leaves the screen while the time
 * is still running, the choice stands and the app is told then.
 */
function useNotForMe(onNotForMe: (() => void) | undefined, onUndo: (() => void) | undefined) {
  const [state, setState] = useState<"shown" | "undo" | "told">("shown");
  const box = useRef<{ timer: ReturnType<typeof setTimeout> | null; onNotForMe?: () => void; onUndo?: () => void }>({ timer: null });
  useEffect(() => {
    box.current.onNotForMe = onNotForMe;
    box.current.onUndo = onUndo;
  });
  useEffect(() => {
    const b = box.current;
    return () => {
      if (b.timer === null) return;
      clearTimeout(b.timer);
      b.timer = null;
      b.onNotForMe?.();
    };
  }, []);
  const hide = () => {
    const b = box.current;
    if (b.timer !== null) return;
    setState("undo");
    b.timer = setTimeout(() => {
      b.timer = null;
      setState("told");
      b.onNotForMe?.();
    }, UNDO_MS);
  };
  const undo = () => {
    const b = box.current;
    if (b.timer !== null) clearTimeout(b.timer);
    b.timer = null;
    setState("shown");
    b.onUndo?.();
  };
  return { state, hide, undo };
}

/* ---- rules: the same text in both kits (end) ---- */

export type ExploreCardProps = {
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
      style={({ pressed }) => ({ width: HIT, height: HIT, borderRadius: tokens.radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? c.fill : "transparent" })}>
      <Icon name={icon} size={ICON} color={on ? c["primary-text"] : c["text-2"]} fill={on} />
    </Pressable>
  );
}

function MenuRow({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const c = useTheme().colors;
  return (
    <Pressable role="button" aria-label={label} onPress={onPress}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: tokens.space[3], minHeight: HIT, minWidth: HIT, paddingVertical: 11, paddingHorizontal: tokens.space[4], backgroundColor: pressed ? c.fill : "transparent" })}>
      <Icon name={icon} size={ICON} color={c["text-2"]} />
      <Text variant="body-lg">{label}</Text>
    </Pressable>
  );
}

/** True once this photo address has failed to load, so the card can fall back to the "No photo yet" tile. */
function usePhotoFailed(uri: string | null | undefined): boolean {
  const [failed, setFailed] = useState<string | null>(null);
  useEffect(() => {
    if (!uri) return;
    let live = true;
    const fail = () => {
      if (live) setFailed(uri);
    };
    Image.prefetch(uri).then((ok) => (ok === false ? fail() : undefined), fail);
    return () => {
      live = false;
    };
  }, [uri]);
  return !!uri && failed === uri;
}

export function ExploreCard(props: ExploreCardProps) {
  const { title, verified, photo, meta, reasons, shared, personalised, social, loading, onPress, onWhy, onNotForMe, onUndo, onShare, onReport, hidden, menuInline } = props;
  const c = useTheme().colors;
  const [menuOpen, setMenuOpen] = useState(false);
  const notForMe = useNotForMe(onNotForMe, onUndo);
  const photoFailed = usePhotoFailed(loading ? null : photo);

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

  const audience = { shared, personalised };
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
      <Photo uri={photoFailed ? null : photo} height={0} style={{ height: "auto", aspectRatio: PHOTO_RATIO }}>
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
