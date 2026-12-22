import { Children, useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { useSheetMotion, WhileOpen } from "../lib/sheetMotion";
import { Button, GlassButton, Icon, Skeleton, Text, type IconName } from "./base";

/* ---------------- tab bar: decision 41's five tabs ---------------- */

export type TabKey = "today" | "explore" | "plans" | "activity" | "me";
export type TabItem = { key: TabKey; label: string; icon: IconName };

/** Decision 41 (2 Dec): Today · Explore · Plans · Activity · Me, in this order. */
export const TABS: readonly TabItem[] = [
  { key: "today", label: "Today", icon: "house" },
  { key: "explore", label: "Explore", icon: "compass" },
  { key: "plans", label: "Plans", icon: "users-three" },
  { key: "activity", label: "Activity", icon: "bell" },
  { key: "me", label: "Me", icon: "user-circle" },
];

export type TabBarProps = { active: TabKey; onChange?: (key: TabKey) => void; dots?: TabKey[]; mePhoto?: string | null };

/** Bottom tab bar (phone-width web). Arrow keys move between tabs. */
export function TabBar({ active, onChange, dots = [], mePhoto }: TabBarProps) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const onKey = (e: KeyboardEvent, i: number) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = (i + step + TABS.length) % TABS.length;
    refs.current[next]?.focus();
    onChange?.(TABS[next]!.key);
  };
  return (
    <nav className="tabbar" role="tablist" aria-label="Main">
      {TABS.map((t, i) => {
        const on = t.key === active;
        const dot = dots.includes(t.key) && !on;
        return (
          <button key={t.key} ref={(el) => { refs.current[i] = el; }} type="button" role="tab" className="tab" aria-selected={on} tabIndex={on ? 0 : -1}
            aria-label={dot ? `${t.label}, new` : t.label} onClick={() => onChange?.(t.key)} onKeyDown={(e) => onKey(e, i)}>
            {t.key === "me" && mePhoto ? <img className="tav" src={mePhoto} alt="" /> : <Icon name={t.icon} size={24} fill={on} />}
            {dot ? <span className="tdot" aria-hidden /> : null}
            <span aria-hidden>{t.label}</span>
          </button>
        );
      })}
    </nav>
  );
}

/* ---------------- large title header ---------------- */

export const LARGE_TITLE_COLLAPSE_AT = 52;

/** True once the window (or the given element) has scrolled past the large title. */
export function useCollapsingTitle(threshold = LARGE_TITLE_COLLAPSE_AT, target?: HTMLElement | null) {
  const [collapsed, setCollapsed] = useState(false);
  const read = useCallback(() => {
    const y = target ? target.scrollTop : typeof window === "undefined" ? 0 : window.scrollY;
    setCollapsed(y > threshold);
  }, [threshold, target]);
  useEffect(() => {
    const el: HTMLElement | Window | undefined = target ?? (typeof window === "undefined" ? undefined : window);
    el?.addEventListener("scroll", read, { passive: true });
    return () => el?.removeEventListener("scroll", read);
  }, [read, target]);
  return collapsed;
}

export type LargeTitleHeaderProps = {
  title: string;
  subtitle?: string;
  onSubtitleClick?: () => void;
  right?: ReactNode;
  collapsed?: boolean;
  loading?: boolean;
  /** "all": bar and large title; "bar": the sticky bar only; "title": the large title only. */
  part?: "all" | "bar" | "title";
};

export function LargeTitleHeader({ title, subtitle, onSubtitleClick, right, collapsed, loading, part = "all" }: LargeTitleHeaderProps) {
  return (
    <header>
      {part !== "title" ? (
        <div className={collapsed ? "navbar collapsed" : "navbar"}>
          <span className="sp" />
          {collapsed ? <Text variant="headline" as="div" lines={1} className="ttl">{title}</Text> : null}
          {right}
        </div>
      ) : null}
      {collapsed || part === "bar" ? null : (
        <div className="ltb">
          <Text variant="large-title" as="h1">{title}</Text>
          {loading ? (
            <div role="progressbar" aria-label="Finding your area" aria-busy="true" style={{ marginTop: 6 }}><Skeleton width={120} height={14} radius={7} /></div>
          ) : subtitle ? (
            <button type="button" className="subt t-body" aria-label={`Area: ${subtitle}. Change`} onClick={onSubtitleClick}>
              <Icon name="navigation-arrow" size={15} /><b>{subtitle}</b><Icon name="caret-down" size={13} />
            </button>
          ) : null}
        </div>
      )}
    </header>
  );
}

export function SearchField({ placeholder = "Ask Plansy", onClick, onMic }: { placeholder?: string; onClick?: () => void; onMic?: () => void }) {
  return (
    <div className="search">
      <button type="button" className="q t-body-lg" aria-label={placeholder} onClick={onClick}><Icon name="magnifying-glass" size={18} />{placeholder}</button>
      {onMic ? <button type="button" aria-label="Ask by voice" onClick={onMic}><Icon name="microphone" size={18} /></button> : null}
    </div>
  );
}

/* ---------------- sheet ---------------- */

export type SheetProps = {
  open: boolean;
  title: string;
  onClose: () => void;
  detent?: "medium" | "large";
  grouped?: boolean;
  loading?: boolean;
  emptyText?: string;
  children?: ReactNode;
  /** Render in the flow instead of fixed over the page (gallery, tests). */
  inline?: boolean;
};

/** Form sheet with grabber: Esc and the dimmed area close it; focus moves in and goes back on close.
 *  It comes up on a spring, follows a finger on its grab bar or title, and moves away on close (lib/sheetMotion.tsx). */
export function Sheet({ open, title, onClose, detent = "medium", grouped, loading, emptyText = "Nothing here yet.", children, inline }: SheetProps) {
  const { wrap, sheet: ref, present, leaving, handlers } = useSheetMotion({ open, inline, onClose });
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    if (!open) return;
    const before = typeof document === "undefined" ? null : (document.activeElement as HTMLElement | null);
    ref.current?.focus();
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") onCloseRef.current();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      before?.focus?.();
    };
  }, [open, ref]);
  if (!present) return null;
  const hasContent = Children.count(children) > 0;
  return (
    <div ref={wrap} inert={leaving || undefined} className={inline ? "sheet-wrap inline" : "sheet-wrap"}>
      <button type="button" className="scrim-btn" aria-label="Close" tabIndex={-1} onClick={onClose} />
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} className={["sheet", detent, grouped ? "grouped" : ""].filter(Boolean).join(" ")} {...handlers}>
        <WhileOpen open={open}>
        <div className="grab" aria-hidden />
        <div className="sheet-h">
          <span style={{ width: 36 }} />
          <Text variant="headline" as="h2" className="ttl">{title}</Text>
          <GlassButton icon="x" label="Close" small onClick={onClose} />
        </div>
        {loading ? <LoadingState label={`Loading ${title}`} /> : hasContent ? <div className="body">{children}</div> : <EmptyState title={emptyText} compact />}
        </WhileOpen>
      </div>
    </div>
  );
}

/* ---------------- section header, empty, loading ---------------- */

export function SectionHeader({ title, onSeeAll, seeAllLabel = "See all", subtitle }: { title: string; onSeeAll?: () => void; seeAllLabel?: string; subtitle?: string }) {
  return (
    <div className="shelf-h">
      <div className="row">
        <Text variant="title-2" as="h2">{title}</Text>
        {onSeeAll ? <button type="button" className="see t-body-lg" aria-label={`${seeAllLabel}: ${title}`} onClick={onSeeAll}>{seeAllLabel}</button> : null}
      </div>
      {subtitle ? <Text variant="footnote" color="muted" as="p" className="sub">{subtitle}</Text> : null}
    </div>
  );
}

/** A 64 px quiet disc with one neutral glyph (a moon when none is given), a title, one line, one button. No art. */
export function EmptyState({ title, body, action, onAction, icon = "moon-stars", compact }: { title: string; body?: string; action?: string; onAction?: () => void; icon?: IconName; compact?: boolean }) {
  return (
    <div className={compact ? "empty compact" : "empty"}>
      {!compact ? <span className="disc" aria-hidden><Icon name={icon} size={28} /></span> : null}
      <Text variant={compact ? "headline" : "title-3"} as="h3">{title}</Text>
      {body ? <Text variant="body" color="2" as="p">{body}</Text> : null}
      {action && onAction ? <div style={{ marginTop: 8 }}><Button onClick={onAction}>{action}</Button></div> : null}
    </div>
  );
}

/** Static skeleton rows in the shape of a list (rule 3: no spinner for a page, nothing loops). */
export function LoadingState({ label = "Loading", rows = 3 }: { label?: string; rows?: number }) {
  return (
    <div className="loading-rows" role="progressbar" aria-label={label} aria-busy="true">
      {Array.from({ length: rows }, (_, i) => <RowSkeleton key={i} />)}
    </div>
  );
}

/** One list row on its way. Alone it says nothing to a screen reader: put it in LoadingState or PageSkeleton. */
export function RowSkeleton() {
  return (
    <div className="row">
      <Skeleton width={48} height={48} radius={12} />
      <div className="lines">
        <Skeleton width="70%" height={14} radius={7} />
        <Skeleton width="45%" height={12} radius={6} />
      </div>
    </div>
  );
}

/** One picture card on its way: the picture, a name and one line. */
export function CardSkeleton({ width = "100%", height = 160 }: { width?: number | string; height?: number }) {
  return (
    <div className="card-skel" aria-hidden style={{ width }}>
      <Skeleton height={height} radius={16} />
      <Skeleton width="60%" height={16} radius={8} />
      <Skeleton width="80%" height={12} radius={6} />
    </div>
  );
}

/** A whole page on its way: its title, one card and a few rows. Announced once as loading. */
export function PageSkeleton({ label = "Loading", rows = 3 }: { label?: string; rows?: number }) {
  return (
    <div className="loading-rows page-skel" role="progressbar" aria-label={label} aria-busy="true">
      <Skeleton width="50%" height={32} radius={8} />
      <CardSkeleton />
      {Array.from({ length: rows }, (_, i) => <RowSkeleton key={i} />)}
    </div>
  );
}

/* ---------------- shelf ---------------- */

export type ShelfProps = {
  title: string;
  subtitle?: string;
  onSeeAll?: () => void;
  loading?: boolean;
  skeleton?: { width: number; height: number };
  /** Shown when empty; leave out to hide the shelf when empty. */
  emptyText?: string;
  layout?: "row" | "stack";
  id?: string;
  children?: ReactNode;
};

export function Shelf({ title, subtitle, onSeeAll, loading, skeleton = { width: 156, height: 195 }, emptyText, layout = "row", id, children }: ShelfProps) {
  const count = Children.toArray(children).length;
  if (!loading && count === 0 && !emptyText) return null;
  return (
    <section aria-label={title} aria-busy={loading || undefined} data-section={id}>
      <SectionHeader title={title} subtitle={subtitle} onSeeAll={loading || count === 0 ? undefined : onSeeAll} />
      {loading ? (
        <div className="hs" role="progressbar" aria-label={`Loading ${title}`} aria-busy="true">
          {[0, 1, 2].map((i) => (
            <div key={i} style={{ display: "grid", gap: 8, flex: "none" }}>
              <Skeleton width={skeleton.width} height={skeleton.height} radius={16} />
              <Skeleton width={Math.round(skeleton.width * 0.7)} height={14} radius={7} />
            </div>
          ))}
        </div>
      ) : count === 0 ? (
        <Text variant="body" color="muted" as="p" className="shelf-empty">{emptyText}</Text>
      ) : layout === "row" ? (
        <div className="hs">{children}</div>
      ) : (
        <div>{children}</div>
      )}
    </section>
  );
}

/* ---------------- grouped list ---------------- */

export function GroupedList({ children, inset = 68 }: { children: ReactNode; inset?: number }) {
  return (
    <ul className="grp" style={{ ["--inset" as string]: `${inset}px` }}>
      {Children.toArray(children).map((r, i) => <li key={i}>{r}</li>)}
    </ul>
  );
}

