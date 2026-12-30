import { Children, useCallback, useEffect, useState, type ReactNode } from "react";
import { Image, ScrollView, View, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import { useHaptics } from "./haptics";
import { useReducedMotion } from "./playParts";
import { Pressable } from "./press";
import { SheetFrame } from "./sheetFrame";
import { tokens } from "./tokens";
import { elevation, useTheme } from "./theme";
import { Button, GlassButton, Icon, Skeleton, Text, type IconName } from "./base";

/* ---------------- tab bar: the five tabs of decision 41, floating glass ---------------- */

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

export type TabBarProps = {
  active: TabKey;
  onChange?: (key: TabKey) => void;
  /** Tabs with something new (a small dot, as on Plans in the prototype). */
  dots?: TabKey[];
  /** The Me tab shows the person's photo; without one it shows the person icon. */
  mePhoto?: string | null;
  bottomInset?: number;
};

export function TabBar({ active, onChange, dots = [], mePhoto, bottomInset = 0 }: TabBarProps) {
  const theme = useTheme();
  const c = theme.colors;
  const play = useHaptics();
  return (
    // v3: a flat glass bar across the bottom with a hairline on top (prototype v3 .tb), not a floating pill.
    <View role="tablist" aria-label="Main"
      style={{ paddingBottom: Math.max(bottomInset, 25), paddingTop: 7, paddingHorizontal: 6, flexDirection: "row", alignItems: "flex-start", justifyContent: "space-around", backgroundColor: c["bar-glass"], borderTopWidth: 0.5, borderTopColor: c.hair }}>
      {TABS.map((t) => {
        const on = t.key === active;
        const dot = dots.includes(t.key) && !on;
        return (
          <Tab key={t.key} tab={t} on={on} dot={dot} mePhoto={mePhoto}
            onPress={() => {
              if (!on) play("selection");
              onChange?.(t.key);
            }} />
        );
      })}
    </View>
  );
}

/**
 * One tab (prototype v3): the selected tab takes the primary text colour and a filled icon; the others are muted.
 * No pill behind it. Press feedback is the kit press (scale 0.97, opacity 0.85; Reduce Motion keeps only the opacity).
 */
function Tab({ tab: t, on, dot, mePhoto, onPress }: { tab: TabItem; on: boolean; dot: boolean; mePhoto?: string | null; onPress: () => void }) {
  const c = useTheme().colors;
  const col = on ? c["primary-text"] : c["text-muted"];
  return (
    <Pressable role="tab" aria-selected={on} aria-label={dot ? `${t.label}, new` : t.label}
      onPress={onPress} style={{ flex: 1, maxWidth: 76, height: 48 }}>
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 3 }}>
        {t.key === "me" && mePhoto ? (
          <Image aria-hidden source={{ uri: mePhoto }} style={{ width: 26, height: 26, borderRadius: 13, borderWidth: on ? 2 : 0, borderColor: c.primary }} />
        ) : (
          <Icon name={t.icon} size={25} color={col} fill={on} />
        )}
        {dot ? <View aria-hidden style={{ position: "absolute", top: 0, left: "58%", width: 8, height: 8, borderRadius: 4, backgroundColor: c.primary, borderWidth: 2, borderColor: c.surface }} /> : null}
        {/* Five names share the width: past 1.2 times they would run into each other. */}
        <Text variant="caption" color="inherit" maxScale={1.2} style={{ color: col, fontSize: 12, lineHeight: 14, fontWeight: "600" }}>{t.label}</Text>
      </View>
    </Pressable>
  );
}

/* ---------------- large title header: collapses to a compact bar on scroll ---------------- */

/** Scroll distance after which the large title has gone and the compact title shows (prototype: 52pt). */
export const LARGE_TITLE_COLLAPSE_AT = 52;

/** Wire to a ScrollView's onScroll (scrollEventThrottle 16) and pass `collapsed` to the header. */
export function useCollapsingTitle(threshold = LARGE_TITLE_COLLAPSE_AT) {
  const [collapsed, setCollapsed] = useState(false);
  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = e.nativeEvent.contentOffset.y > threshold;
    setCollapsed((was) => (was === next ? was : next));
  }, [threshold]);
  return { collapsed, onScroll };
}

export type LargeTitleHeaderProps = {
  title: string;
  /** The line under the title, e.g. the area ("Westlands"). Tap opens the area picker. */
  subtitle?: string;
  onSubtitlePress?: () => void;
  /** Glass buttons or the Me photo on the right. */
  right?: ReactNode;
  collapsed?: boolean;
  /** Shows a placeholder line where the subtitle goes (location still loading). */
  loading?: boolean;
  topInset?: number;
  /**
   * "all": bar and large title (a screen that does not scroll). On a scrolling screen, float
   * part="bar" over the scroll view and put part="title" at the top of the scroll content.
   */
  part?: "all" | "bar" | "title";
};

export function LargeTitleHeader({ title, subtitle, onSubtitlePress, right, collapsed, loading, topInset = 0, part = "all" }: LargeTitleHeaderProps) {
  const theme = useTheme();
  const c = theme.colors;
  return (
    // Once collapsed the colour is here, so it also covers the strip behind the phone's clock.
    <View style={{ paddingTop: topInset, backgroundColor: collapsed ? c["bar-glass"] : undefined }}>
      {part !== "title" ? <View style={{ height: 52, flexDirection: "row", alignItems: "center", paddingHorizontal: tokens.space.gutter, backgroundColor: "transparent", borderBottomWidth: collapsed ? 0.5 : 0, borderBottomColor: c.hair }}>
        <View style={{ flex: 1 }} />
        {collapsed ? <Text variant="headline" lines={1} heading style={{ position: "absolute", left: 84, right: 84, textAlign: "center" }}>{title}</Text> : null}
        {right}
      </View> : null}
      {collapsed || part === "bar" ? null : (
        <View style={{ paddingHorizontal: tokens.space.gutter, paddingTop: 4 }}>
          <Text variant="large-title">{title}</Text>
          {loading ? (
            <View role="progressbar" aria-label="Finding your area" aria-busy style={{ marginTop: 6 }}><Skeleton width={120} height={14} radius={7} /></View>
          ) : subtitle ? (
            <Pressable role="button" aria-label={`Area: ${subtitle}. Change`} onPress={onSubtitlePress} style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 2, minHeight: 24, alignSelf: "flex-start" }}>
              <Icon name="navigation-arrow" size={15} color={c["text-muted"]} />
              <Text variant="body" weight={600}>{subtitle}</Text>
              <Icon name="caret-down" size={13} color={c["text-muted"]} />
            </Pressable>
          ) : null}
        </View>
      )}
    </View>
  );
}

/**
 * "Ask Plansy" field (system search style). Both tap targets meet the 44 by 44 rule with their own
 * boxes: the field and the text button are 44 high, the mic is a 44 by 44 box (a touch margin does
 * nothing on web). The mic box replaces the right padding, so the mic icon sits where it did.
 * The line stays on one line and shortens with "…" on a narrow phone.
 */
export function SearchField({ placeholder = "Ask Plansy", onPress, onMic }: { placeholder?: string; onPress?: () => void; onMic?: () => void }) {
  const theme = useTheme();
  const c = theme.colors;
  return (
    <View style={{ height: 44, borderRadius: tokens.radius.pill, backgroundColor: c.fill, flexDirection: "row", alignItems: "center", paddingLeft: 12, paddingRight: onMic ? 0 : 12 }}>
      <Pressable role="button" aria-label={placeholder} onPress={onPress} style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44 }}>
        <Icon name="magnifying-glass" size={18} color={c["text-muted"]} />
        <Text variant="body-lg" color="text-2" lines={1} style={{ flexShrink: 1 }}>{placeholder}</Text>
      </Pressable>
      {onMic ? (
        <Pressable role="button" aria-label="Ask by voice" onPress={onMic} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
          <Icon name="microphone" size={18} color={c["text-muted"]} />
        </Pressable>
      ) : null}
    </View>
  );
}

/* ---------------- sheet: form sheet with grabber and two detents ---------------- */

export type SheetProps = {
  open: boolean;
  title: string;
  onClose: () => void;
  /** medium: about half the screen; large: nearly full height. */
  detent?: "medium" | "large";
  /** Grouped background (inset lists sit on it), as the booking and new-plan sheets. */
  grouped?: boolean;
  loading?: boolean;
  /** Shown when there are no children. */
  emptyText?: string;
  children?: ReactNode;
  /** Render in place instead of in a Modal (gallery, tests). */
  inline?: boolean;
  /** No haptic of its own when it opens (what opened it has already given one). */
  quiet?: boolean;
};

/**
 * A bottom sheet that follows the finger. Drag it by its top bar (or anywhere, when the content fits). A medium sheet
 * with more to read pulls up to nearly full height. Reduce Motion: it fades.
 */
export function Sheet({ open, title, onClose, detent = "medium", grouped, loading, emptyText = "Nothing here yet.", children, inline, quiet }: SheetProps) {
  const theme = useTheme();
  const c = theme.colors;
  const play = useHaptics();
  const reduced = useReducedMotion();
  useEffect(() => { if (open && !quiet) play("light"); }, [open, quiet, play]);
  const hasContent = Children.count(children) > 0;
  const bg = grouped && theme.name === "light" ? c.bg : c.sheet;
  const look = { backgroundColor: bg, borderTopLeftRadius: tokens.radius.xl, borderTopRightRadius: tokens.radius.xl, paddingBottom: 24, ...elevation(theme, "lg") };
  const header = (
    <>
      <View aria-hidden style={{ width: 36, height: 5, borderRadius: 3, backgroundColor: c["fill-2"], alignSelf: "center", marginTop: 6 }} />
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: tokens.space.gutter, paddingTop: 8, paddingBottom: 4 }}>
        <View style={{ width: 36 }} />
        <Text variant="headline" heading style={{ flex: 1, textAlign: "center" }}>{title}</Text>
        <GlassButton icon="x" label="Close" size={36} onPress={onClose} />
      </View>
    </>
  );
  const still = loading ? <LoadingState label={`Loading ${title}`} /> : hasContent ? undefined : <EmptyState title={emptyText} compact />;
  if (inline) {
    if (!open) return null;
    return (
      <View style={{ justifyContent: "flex-end", backgroundColor: c.dim, minHeight: 360, borderRadius: tokens.radius.xl, overflow: "hidden" }}>
        <Pressable feedback="none" style={{ flex: 1, minHeight: 40 }} onPress={onClose} aria-label="Close" role="button" />
        <View role="dialog" aria-modal aria-label={title} style={[look, { maxHeight: detent === "large" ? "94%" : "55%", minHeight: 280 }]}>
          {header}
          {still ?? <ScrollView bounces={false}>{children}</ScrollView>}
        </View>
      </View>
    );
  }
  return (
    <SheetFrame open={open} title={title} onClose={onClose} size={detent} reduced={reduced} dim={c.dim} look={look} header={header} still={still}>
      {children}
    </SheetFrame>
  );
}

/* ---------------- section header with See all ---------------- */

export function SectionHeader({ title, onSeeAll, seeAllLabel = "See all", subtitle }: { title: string; onSeeAll?: () => void; seeAllLabel?: string; subtitle?: string }) {
  return (
    <View style={{ marginTop: tokens.space.section, marginBottom: 12, paddingHorizontal: tokens.space.gutter }}>
      <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 12 }}>
        <Text variant="title-2" style={{ flexShrink: 1 }}>{title}</Text>
        {onSeeAll ? (
          <Pressable role="link" aria-label={`${seeAllLabel}: ${title}`} onPress={onSeeAll} hitSlop={10}>
            <Text variant="body-lg" color="primary-text">{seeAllLabel}</Text>
          </Pressable>
        ) : null}
      </View>
      {subtitle ? <Text variant="footnote" color="text-muted" style={{ marginTop: 6 }}>{subtitle}</Text> : null}
    </View>
  );
}

/* ---------------- empty and loading ---------------- */

/** A 64 px quiet disc with one neutral glyph (a moon when none is given), a title, one line, one button. No art. */
export function EmptyState({ title, body, action, onAction, icon, compact }: { title: string; body?: string; action?: string; onAction?: () => void; icon?: IconName; compact?: boolean }) {
  const theme = useTheme();
  const c = theme.colors;
  return (
    <View style={{ alignItems: "center", paddingHorizontal: 32, paddingVertical: compact ? 20 : 40, gap: 8 }}>
      {!compact ? (
        // One neutral glyph on a quiet disc; no illustration (design fix spec, system rule 8).
        <View aria-hidden style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: c["surface-2"], alignItems: "center", justifyContent: "center", marginBottom: 8 }}>
          <Icon name={icon ?? "moon-stars"} size={28} color={c["text-muted"]} />
        </View>
      ) : icon ? <Icon name={icon} size={28} color={c["text-muted"]} /> : null}
      <Text variant={compact ? "headline" : "title-3"} heading style={{ textAlign: "center" }}>{title}</Text>
      {body ? <Text variant="body" color="text-2" style={{ textAlign: "center" }}>{body}</Text> : null}
      {action && onAction ? <View style={{ marginTop: 8 }}><Button onPress={onAction}>{action}</Button></View> : null}
    </View>
  );
}

/**
 * Loading in place: static skeleton rows sized like list content, with a spoken label. Never a spinner
 * (design fix spec, system rule 5). Screens that know their layout draw their own skeleton instead.
 */
export function LoadingState({ label = "Loading", rows = 3 }: { label?: string; rows?: number }) {
  return (
    <View role="progressbar" aria-label={label} aria-busy style={{ paddingHorizontal: tokens.space.gutter, paddingVertical: 16, gap: 16 }}>
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Skeleton width={44} height={44} radius={tokens.radius.md} />
          <View style={{ flex: 1, gap: 8 }}>
            <Skeleton width="70%" height={16} radius={4} />
            <Skeleton width="45%" height={12} radius={4} />
          </View>
        </View>
      ))}
    </View>
  );
}

/* ---------------- shelf: a section header over a horizontal row ---------------- */

export type ShelfProps = {
  title: string;
  subtitle?: string;
  onSeeAll?: () => void;
  loading?: boolean;
  /** Size of the skeleton cards while loading. */
  skeleton?: { width: number; height: number };
  /** Shown when there are no children; leave out to hide the whole shelf when empty. */
  emptyText?: string;
  /** "row": horizontal scroll (default); "stack": vertical content as given (cards, lists, grids). */
  layout?: "row" | "stack";
  testID?: string;
  children?: ReactNode;
};

export function Shelf({ title, subtitle, onSeeAll, loading, skeleton = { width: 156, height: 195 }, emptyText, layout = "row", testID, children }: ShelfProps) {
  const count = Children.toArray(children).length;
  if (!loading && count === 0 && !emptyText) return null;
  return (
    <View testID={testID} role="region" aria-label={title} aria-busy={loading || undefined}>
      <SectionHeader title={title} subtitle={subtitle} onSeeAll={loading || count === 0 ? undefined : onSeeAll} />
      {loading ? (
        <View aria-label={`Loading ${title}`} role="progressbar" style={{ flexDirection: "row", gap: 12, paddingHorizontal: tokens.space.gutter, overflow: "hidden" }}>
          {[0, 1, 2].map((i) => (
            <View key={i} style={{ gap: 8 }}>
              <Skeleton width={skeleton.width} height={skeleton.height} radius={tokens.radius.lg} />
              <Skeleton width={Math.round(skeleton.width * 0.7)} height={14} radius={7} />
            </View>
          ))}
        </View>
      ) : count === 0 ? (
        <Text variant="body" color="text-muted" style={{ paddingHorizontal: tokens.space.gutter }}>{emptyText}</Text>
      ) : layout === "row" ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingHorizontal: tokens.space.gutter }}>{children}</ScrollView>
      ) : (
        <View>{children}</View>
      )}
    </View>
  );
}

/* ---------------- inset grouped list and rows ---------------- */

export function GroupedList({ children, inset = 68 }: { children: ReactNode; inset?: number }) {
  const theme = useTheme();
  const rows = Children.toArray(children);
  return (
    <View role="list" style={{ marginHorizontal: tokens.space.gutter, backgroundColor: theme.colors["sheet-row"], borderRadius: tokens.radius.md, overflow: "hidden" }}>
      {rows.map((r, i) => (
        <View key={i} role="listitem">
          {i ? <View aria-hidden style={{ height: 0.5, marginLeft: inset, backgroundColor: theme.colors.hair }} /> : null}
          {r}
        </View>
      ))}
    </View>
  );
}
