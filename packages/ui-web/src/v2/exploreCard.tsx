// The one Explore card (UI plan 2.2, row pui03): a place, an event or a thing to do, drawn the same way.
// Photo, title and verified seal, one meta line, up to 2 reasons, a social or rating line, at most one tag,
// the actions, and a "More" menu with Why this and Not for me (with Undo).
// Built from v2 kit parts only; its styles are the .xc- block at the end of v2.css. packages/ui-native has
// the same part with the same props (onPress there, onClick here). The block between the two "rules"
// markers is the same text in both kits.
import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from "react";
import { MAX_CARD_REASONS, shownReasons, type ExploreReason } from "../explore/model";
import { AvatarStack, Icon, Skeleton, Tag, Text, type IconName } from "./base";
import type { Person } from "./feed";
import { GroupedList, Sheet } from "./structure";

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
  onClick?: () => void;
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
  /** Draws the menu open and in place instead of over the page (stories and tests). */
  menuInline?: boolean;
};

const ICON = 22;
/** A touch held this long opens the menu, as a long press does on the phone. */
const LONG_PRESS_MS = 500;
/** After a long press ends, the "fired" mark waits this long for the click that follows, then clears. */
const FIRED_CLEAR_MS = 400;

/** True once this photo address has failed to load, so the card can fall back to the "No photo yet" tile. */
function usePhotoFailed(uri: string | null | undefined) {
  const ref = useRef<HTMLElement>(null);
  const [failed, setFailed] = useState<string | null>(null);
  useEffect(() => {
    const img = uri ? ref.current?.querySelector<HTMLImageElement>(".xc-pho > img") : null;
    if (!uri || !img) return;
    let live = true;
    const fail = () => {
      if (live) setFailed(uri);
    };
    img.addEventListener("error", fail);
    // A photo that broke before this ran (a page drawn on the server) has no error event left to hear.
    if (img.complete && img.naturalWidth === 0) queueMicrotask(fail);
    return () => {
      live = false;
      img.removeEventListener("error", fail);
    };
  }, [uri]);
  return { ref, failed: !!uri && failed === uri };
}

export function ExploreCard(props: ExploreCardProps) {
  const { kind, title, verified, photo, meta, reasons, shared, personalised, locationOn, social, loading, onClick, onWhy, onNotForMe, onUndo, onShare, onReport, hidden, menuInline } = props;
  const [menuOpen, setMenuOpen] = useState(false);
  const notForMe = useNotForMe(props.itemId ?? `${kind}\n${title}`, onNotForMe, onUndo);
  const collapsed = !!hidden || notForMe.state !== "shown";
  // A closed or reloaded tab and a full-page link out do not unmount the card. Listens only while Undo is offered.
  useEffect(() => {
    if (notForMe.state !== "undo") return;
    const leave = () => notForMe.flush();
    window.addEventListener("pagehide", leave);
    return () => window.removeEventListener("pagehide", leave);
  }, [notForMe.state]);
  const { ref, failed: photoFailed } = usePhotoFailed(loading || collapsed ? null : photo);
  const moreRef = useRef<HTMLButtonElement>(null);
  const undoRef = useRef<HTMLButtonElement>(null);
  /** Where keyboard focus goes after the next draw: back to More when the menu closes, to Undo when the card hides. */
  const focusNext = useRef<"more" | "undo" | null>(null);
  const press = useRef<{ timer: ReturnType<typeof setTimeout> | null; clear: ReturnType<typeof setTimeout> | null; fired: boolean }>({ timer: null, clear: null, fired: false });
  useEffect(() => {
    const want = focusNext.current;
    if (!want) return;
    focusNext.current = null;
    (want === "more" ? moreRef.current : undoRef.current)?.focus();
  });
  const goneRef = useRef<HTMLDivElement>(null);
  /** True while Undo has keyboard focus; a blur from the button being removed does not count. */
  const undoHadFocus = useRef(false);
  const toldState = notForMe.state === "told";
  useEffect(() => {
    // The Undo button leaves when its time ends. Only if Undo itself had focus does it move to the "Hidden." row;
    // it never scrolls the page. Focus anywhere else stays where it is.
    const el = goneRef.current;
    const hadFocus = undoHadFocus.current;
    undoHadFocus.current = false;
    if (toldState && el && hadFocus && (!document.activeElement || document.activeElement === document.body)) {
      el.tabIndex = -1;
      el.focus({ preventScroll: true });
    }
  }, [toldState]);
  useEffect(() => {
    const p = press.current;
    return () => {
      if (p.timer !== null) clearTimeout(p.timer);
      if (p.clear !== null) clearTimeout(p.clear);
    };
  }, []);

  if (loading) {
    return (
      <div className="xc-card" data-kind={kind} role="progressbar" aria-label="Loading" aria-busy="true">
        <span className="skel xc-skel" aria-hidden />
        <span className="xc-skel-l xc-skel-t"><Skeleton width="55%" height={14} /></span>
        <span className="xc-skel-l"><Skeleton width="85%" height={12} /></span>
        <span className="xc-skel-l"><Skeleton width="70%" height={12} /></span>
        <span className="xc-skel-a" />
      </div>
    );
  }

  if (collapsed) {
    const undo = () => {
      focusNext.current = "more";
      notForMe.undo();
    };
    return (
      <div ref={goneRef} className="xc-card xc-gone" data-kind={kind} role="status">
        <Text variant="body" color="2">Hidden.</Text>
        {notForMe.state !== "told" ? (
          <button ref={undoRef} type="button" className="xc-undo t-label" aria-label={`Undo, show ${title} again`} onClick={undo} onFocus={() => { undoHadFocus.current = true; }} onBlur={(e) => { if (e.currentTarget.isConnected) undoHadFocus.current = false; }}>Undo</button>
        ) : null}
      </div>
    );
  }

  const audience = { shared, personalised, locationOn };
  const tag = cardTag(props);
  const shown = cardReasons(reasons, audience);
  const line = shownSocial(social, audience);
  const label = cardLabel({ title, verified, meta, reasons: shown, social: line, tag });
  const actions = cardActions(props);
  const closeMenu = () => {
    focusNext.current = "more";
    setMenuOpen(false);
  };
  const run = (fn: () => void) => () => {
    closeMenu();
    fn();
  };
  const hide = () => {
    setMenuOpen(false);
    focusNext.current = "undo";
    notForMe.hide();
  };
  const rows: Array<{ key: string; label: string; icon: IconName; run: () => void }> = [];
  if (onWhy) rows.push({ key: "why", label: "Why this?", icon: "info", run: run(onWhy) });
  if (onNotForMe) rows.push({ key: "hide", label: "Not for me", icon: "x", run: hide });
  if (onShare) rows.push({ key: "share", label: "Share", icon: "export", run: run(onShare) });
  if (onReport) rows.push({ key: "report", label: "Report a problem", icon: "flag-banner", run: run(onReport) });
  const hasMenu = rows.length > 0;
  const count = line && "rating" in line ? countText(line.count) : "";

  const endPress = () => {
    const p = press.current;
    if (p.timer !== null) clearTimeout(p.timer);
    p.timer = null;
    // The click that ends a long press follows at once. If none comes (the finger slid off the card), the mark
    // must not swallow the next real click, so it clears itself shortly after.
    if (p.fired && p.clear === null) {
      p.clear = setTimeout(() => {
        p.clear = null;
        p.fired = false;
      }, FIRED_CLEAR_MS);
    }
  };
  const startPress = (e: PointerEvent) => {
    if (!hasMenu || e.pointerType === "mouse") return;
    endPress();
    if (press.current.clear !== null) clearTimeout(press.current.clear);
    press.current.clear = null;
    press.current.fired = false;
    press.current.timer = setTimeout(() => {
      press.current.timer = null;
      press.current.fired = true;
      setMenuOpen(true);
    }, LONG_PRESS_MS);
  };
  const onMainClick = () => {
    // The click that ends a long press opened the menu; it does not also open the card.
    if (press.current.fired) {
      press.current.fired = false;
      if (press.current.clear !== null) clearTimeout(press.current.clear);
      press.current.clear = null;
      return;
    }
    onClick?.();
  };
  const onContextMenu = (e: MouseEvent) => {
    if (!hasMenu) return;
    e.preventDefault();
    endPress();
    setMenuOpen(true);
  };

  // The body sits inside a button, which may hold phrasing content only: spans, never the kit's Photo (a div).
  // The classes are the kit's, so it looks the same.
  const body = (
    <>
      <span className="pho xc-pho" style={{ display: "block", width: "100%", height: "auto" }}>
        {photo && !photoFailed ? <img src={photo} alt="" loading="lazy" decoding="async" /> : (
          <span className="np"><Icon name="image" size={28} /><span className="t-footnote">No photo yet</span></span>
        )}
        {tag ? <span className="xc-tag" data-tag={tag.kind}><Tag kind="glass" icon={tag.kind === "buzz" ? "trend-up" : undefined}>{tag.text}</Tag></span> : null}
      </span>
      <span className="xc-title">
        <Text variant="headline" lines={1}>{title}</Text>
        {verified ? <span className="xc-seal"><Icon name="seal-check" size={16} fill /></span> : null}
      </span>
      {/* clamp-2 by class, not by `lines`: that would set display: block on a span and undo the clamp. */}
      <Text variant="body" color="2" className="clamp-2 xc-line">{meta}</Text>
      {shown.length ? <Text variant="body" className="clamp-2 xc-line xc-reasons">{shown.map((r) => r.text).join(" · ")}</Text> : null}
      {line ? (
        <span className="xc-social t-footnote">
          {"rating" in line ? (
            <>
              <span className="xc-star"><Icon name="star" size={13} fill /></span>
              <span className="tnum ell"><b>{line.rating.toFixed(1)}</b> {line.source.trim()}{count ? ` (${count})` : ""}</span>
            </>
          ) : "publicText" in line ? (
            <span className="ell">{line.publicText}</span>
          ) : (
            <>
              {Array.isArray(line.people) && line.people.length ? <AvatarStack people={line.people} size={20} max={3} ring="var(--bg)" /> : null}
              <span className="ell">{line.text}</span>
            </>
          )}
        </span>
      ) : null}
    </>
  );

  return (
    <article ref={ref} className="xc-card" data-kind={kind} aria-label={title}>
      {onClick ? (
        <button type="button" className="xc-main" aria-label={label} onClick={onMainClick} onContextMenu={onContextMenu}
          onPointerDown={startPress} onPointerUp={endPress} onPointerLeave={endPress} onPointerCancel={endPress}>
          {body}
        </button>
      ) : (
        <div className="xc-main" role="group" aria-label={label} onContextMenu={onContextMenu}
          onPointerDown={startPress} onPointerUp={endPress} onPointerLeave={endPress} onPointerCancel={endPress}>{body}</div>
      )}
      {actions.length || hasMenu ? (
        <div className="xc-acts">
          {actions.map((a) => (
            <button key={a.key} type="button" className="xc-act" aria-label={a.label} title={a.label} aria-pressed={a.on} onClick={a.run}>
              <Icon name={a.icon} size={ICON} fill={a.on} />
            </button>
          ))}
          <span className="xc-sp" />
          {hasMenu ? (
            <button ref={moreRef} type="button" className="xc-act" aria-label="More" title="More" aria-haspopup="dialog" aria-expanded={menuOpen || !!menuInline} onClick={() => setMenuOpen(true)}>
              <Icon name="dots-three" size={ICON} />
            </button>
          ) : null}
        </div>
      ) : null}
      {hasMenu ? (
        <Sheet open={menuOpen || !!menuInline} title={title} onClose={closeMenu} grouped inline={menuInline}>
          <GroupedList inset={16}>
            {rows.map((r) => (
              <button key={r.key} type="button" className="li xc-row" onClick={r.run}>
                <span className="xc-ico"><Icon name={r.icon} size={ICON} /></span>
                <Text variant="body-lg">{r.label}</Text>
              </button>
            ))}
          </GroupedList>
        </Sheet>
      ) : null}
    </article>
  );
}
