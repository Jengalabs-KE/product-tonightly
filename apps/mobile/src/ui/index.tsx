/**
 * The one import for screens: kit v2 (`@tonightly/ui-native/v2`) plus the few parts the kit does not have yet
 * (chip, segmented control, field, notice, switch, proof line, buttons with a test ID and a busy state).
 * Everything here draws from kit tokens and theme roles; nothing writes a colour, a type size or a radius of its own.
 * When kit v3 adds these, delete them here and the screens keep working (same names).
 */
import { useState, type ComponentType, type ReactNode } from "react";
import { ActivityIndicator, Linking, ScrollView, TextInput, useWindowDimensions, View, type StyleProp, type TextInputProps, type ViewStyle } from "react-native";
import { EMPTY_COPY, ERROR_COPY, PHOSPHOR, trustText, type EmptyKind, type ErrorKind, type TrustKind } from "@tonightly/ui-native";
import { EmptyState as KitEmptyState, ICONS, Pressable, Text, tokens, typeStyle, useTheme, type IconName as KitIconName } from "@tonightly/ui-native/v2";
import Animated, { interpolateColor, useAnimatedStyle } from "react-native-reanimated";
import { useThumb } from "./motion";

export * from "@tonightly/ui-native/v2";
export { Appear } from "./motion";
export { Settle, SETTLE_MS, TELLS_MS } from "./Settle";
export { useHeld } from "./useHeld";
export { LinesTargets, PagesTargets, Steady } from "./Steady";
export { SharedPhoto, type SharedKind } from "./sharedPhoto";

/** Gutter and the spacing scale, from the tokens. */
export const space = tokens.space;
export const radius = tokens.radius;
/** The smallest tap target (Apple HIG, WCAG 2.5.5). */
export const TAP = tokens.space["cell-min"];

/* ---------------- icons: the kit's set plus the few more the screens need ---------------- */

type PhosphorProps = { size?: number; weight?: "regular" | "fill" | "bold"; color?: string };
export type IconName = KitIconName | keyof typeof PHOSPHOR;

export function Icon({ name, size = 20, color, fill, label }: { name: IconName; size?: number; color?: string; fill?: boolean; label?: string }) {
  const theme = useTheme();
  const C = ((ICONS as Record<string, unknown>)[name] ?? (PHOSPHOR as Record<string, unknown>)[name]) as ComponentType<PhosphorProps> | undefined;
  if (!C) return null;
  const a11y = label ? ({ accessible: true, role: "img", "aria-label": label } as const) : ({ "aria-hidden": true } as const);
  return (
    <View pointerEvents="none" {...a11y}>
      <C size={size} weight={fill ? "fill" : "regular"} color={color ?? theme.colors.text} />
    </View>
  );
}

/* ---------------- buttons: filled, tinted, plain (kit rule), with a test ID and a busy state ---------------- */

export type BtnProps = {
  children: string;
  onPress?: () => void;
  kind?: "filled" | "tinted" | "plain";
  size?: "md" | "sm";
  icon?: IconName;
  full?: boolean;
  disabled?: boolean;
  loading?: boolean;
  /** Spoken name when it differs from the text. */
  label?: string;
  testID?: string;
  /** An on/off button (a Save heart): read as pressed, with the icon filled when on. */
  selected?: boolean;
};

export function Button({ children, onPress, kind = "filled", size = "md", icon, full, disabled, loading, label, testID, selected }: BtnProps) {
  const c = useTheme().colors;
  const off = disabled || loading;
  const bg = kind === "plain" ? "transparent" : kind === "tinted" ? c.secondary : c.primary;
  const fg = kind === "plain" ? c["primary-text"] : kind === "tinted" ? c["on-secondary"] : c["on-primary"];
  return (
    <Pressable
      role="button"
      testID={testID}
      aria-label={label ?? children}
      aria-disabled={off || undefined}
      aria-busy={loading || undefined}
      aria-pressed={selected}
      disabled={off}
      haptic={kind === "filled" ? "light" : undefined}
      onPress={onPress}
      style={{
        // A lowest height, not a fixed one: with large text the words wrap and the button grows.
        minHeight: kind === "plain" || size === "sm" ? TAP : 50, paddingVertical: 6, borderRadius: kind === "plain" || size === "sm" ? TAP / 2 : 25,
        paddingHorizontal: kind === "plain" ? space[2] : size === "sm" ? space[4] : 22,
        flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space[2], backgroundColor: bg,
        alignSelf: full ? "stretch" : "flex-start", opacity: off ? 0.4 : 1,
      }}
    >
      {loading ? <ActivityIndicator color={fg} /> : icon ? <Icon name={icon} size={size === "sm" ? 17 : 20} color={fg} fill={selected} /> : null}
      <Text variant={size === "sm" ? "label" : "headline"} color="inherit" style={{ color: fg, flexShrink: 1 }}>{children}</Text>
    </Pressable>
  );
}

/** A round glass icon button (nav bar, over a photo). 44 points. */
export function IconButton({ icon, label, onPress, onPhoto, selected, filled, testID, size = TAP }: { icon: IconName; label: string; onPress?: () => void; onPhoto?: boolean; selected?: boolean; /** The screen's one main action, in Cobalt. */ filled?: boolean; testID?: string; size?: number }) {
  const c = useTheme().colors;
  return (
    <Pressable role="button" testID={testID} aria-label={label} aria-pressed={selected} haptic={filled ? "light" : undefined} onPress={onPress}
      style={{ width: size, height: size, borderRadius: size / 2, alignItems: "center", justifyContent: "center", backgroundColor: filled ? c.primary : selected ? c["primary-soft"] : onPhoto ? c["photo-glass"] : c.glass, borderWidth: onPhoto || filled ? 0 : 0.5, borderColor: c["glass-edge"] }}>
      <Icon name={icon} size={21} fill={selected || filled} color={filled ? c["on-primary"] : selected ? c["primary-text"] : onPhoto ? c["on-photo"] : c.text} />
    </Pressable>
  );
}

/* ---------------- chips and segmented control: one selected look (the soft tint) ---------------- */

export function Chip({ children, onPress, icon, selected, tilly }: { children: ReactNode; onPress?: () => void; icon?: IconName; selected?: boolean; tilly?: boolean }) {
  const c = useTheme().colors;
  const bg = selected ? c["primary-soft"] : tilly ? c["accent-soft"] : c.fill;
  const fg = selected ? c["primary-text"] : tilly ? c["accent-text"] : c.text;
  return (
    <Pressable role="button" aria-pressed={selected} haptic="selection" onPress={onPress} style={{ minHeight: TAP, maxWidth: "100%", justifyContent: "center", alignSelf: "flex-start" }}>
      {/* A corner of 18, half of one line's height: a chip of several lines keeps its words in the colour. */}
      <View style={{ minHeight: 36, paddingVertical: 6, borderRadius: 18, paddingHorizontal: space[3], flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: bg }}>
        {icon ? <Icon name={icon} size={16} color={fg} fill={selected} /> : null}
        <Text variant="label" color="inherit" style={{ color: fg, flexShrink: 1 }}>{children as string}</Text>
      </View>
    </Pressable>
  );
}

/** Chips in a wrapping group, or one scrolling row that runs edge to edge. */
export function ChipRow({ children, scroll, label }: { children: ReactNode; scroll?: boolean; label?: string }) {
  if (scroll) {
    return <ScrollView horizontal showsHorizontalScrollIndicator={false} aria-label={label} contentContainerStyle={{ gap: space[2], paddingHorizontal: space.gutter }}>{children}</ScrollView>;
  }
  return <View role="group" aria-label={label} style={{ flexDirection: "row", flexWrap: "wrap", columnGap: space[2] }}>{children}</View>;
}

/** About how wide a word is, in letter heights: a little too much rather than too little. */
const wordWidth = (word: string): number => [...word].reduce((w, ch) => w + (/[iljtfrI1'’.,:;!|()-]/.test(ch) ? 0.36 : /[mwMW@%]/.test(ch) ? 0.88 : /[A-Z]/.test(ch) ? 0.7 : /\d/.test(ch) ? 0.64 : 0.57), 0);

/**
 * How many tabs stand side by side. All of them at normal text. With large text a word can need more than its share, and
 * a phone then breaks it in the middle: the tabs take two rows or more instead, never with one left alone on the last.
 */
export function tabColumns(labels: readonly string[], width: number, fontScale: number, letter: number): number {
  if (fontScale <= 1) return labels.length;
  const widest = Math.max(...labels.flatMap((l) => l.split(/\s+/)).map(wordWidth)) * letter * fontScale;
  let n = Math.max(1, Math.min(labels.length, Math.floor(width / widest)));
  while (n > 1 && labels.length % n === 1) n--;
  return n;
}

/**
 * How many picture tiles stand side by side: three, or fewer when the longest word of them all would not fit on one
 * and a phone would break it in the middle. `width` is the row's; `chrome` is what a tile's border and padding take.
 * The letters count a tenth wider than `wordWidth`: a tile's words run a little over it.
 */
export function tileColumns(labels: readonly string[], width: number, fontScale: number, chrome: number): number {
  const widest = Math.max(...labels.flatMap((l) => l.split(/\s+/)).map(wordWidth)) * 1.1 * tokens.typography.label.fontSize * fontScale;
  let n = 3;
  while (n > 1 && (width - tokens.space[2] * (n - 1)) / n - chrome < widest) n--;
  return n;
}

/** The white thumb slides under the choice; the words sit on top and do not move. In more than one row the choice is filled where it is. */
export function Segmented<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: ReadonlyArray<{ value: T; label: string }>; label: string }) {
  const c = useTheme().colors;
  const at = options.findIndex((o) => o.value === value);
  const { place, seen } = useThumb(at);
  const win = useWindowDimensions();
  const [wide, setWide] = useState(0);
  const columns = tabColumns(options.map((o) => o.label), (wide || win.width - space.gutter * 2) - 4, win.fontScale, tokens.typography.label.fontSize);
  const rows = columns < options.length;
  const thumb = useAnimatedStyle(() => ({ opacity: at < 0 ? 0 : seen.get(), transform: [{ translateX: `${Math.max(place.get(), 0) * 100}%` as const }] }), [at, place, seen]);
  return (
    <View role="tablist" aria-label={label} onLayout={(e) => setWide(e.nativeEvent.layout.width)} style={{ padding: 2, borderRadius: rows ? TAP / 2 + 2 : radius.pill, backgroundColor: c.fill }}>
      <View style={{ flexDirection: "row", flexWrap: rows ? "wrap" : "nowrap" }}>
        {rows ? null : <Animated.View aria-hidden pointerEvents="none" style={[{ position: "absolute", top: 0, bottom: 0, left: 0, width: `${100 / options.length}%`, borderRadius: radius.pill, backgroundColor: c.surface }, thumb]} />}
        {options.map((o) => {
          const on = o.value === value;
          return (
            <Pressable key={o.value} role="tab" aria-selected={on} aria-label={o.label} feedback="dim" haptic={on ? undefined : "selection"} onPress={() => onChange(o.value)}
              style={{ ...(rows ? { width: `${100 / columns}%` as const, backgroundColor: on ? c.surface : undefined } : { flex: 1 }), minHeight: TAP, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" }}>
              <Text variant="label" color="inherit" style={{ textAlign: "center", color: on ? c.text : c["text-2"] }}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/* ---------------- field ---------------- */

export type FieldProps = Omit<TextInputProps, "style"> & { label: string; hideLabel?: boolean; hint?: string; error?: string; icon?: IconName; trailing?: ReactNode };

export function Field({ label, hideLabel, hint, error, icon, trailing, onFocus, onBlur, multiline, ...rest }: FieldProps) {
  const theme = useTheme();
  const c = theme.colors;
  const [focus, setFocus] = useState(false);
  return (
    <View style={{ gap: space[1] }}>
      {hideLabel ? null : <Text variant="footnote" color="text-muted" weight={600}>{label}</Text>}
      <View style={{ minHeight: TAP, borderRadius: multiline ? radius.md : radius.pill, backgroundColor: c.fill, flexDirection: "row", alignItems: multiline ? "flex-start" : "center", gap: space[2], paddingHorizontal: space[3], borderWidth: 2, borderColor: error ? c.error : focus ? c.primary : "transparent" }}>
        {icon ? <Icon name={icon} size={18} color={c["text-muted"]} /> : null}
        <TextInput
          aria-label={label}
          accessibilityHint={error ?? hint}
          placeholderTextColor={c["text-2"]}
          allowFontScaling
          multiline={multiline}
          onFocus={(e) => { setFocus(true); onFocus?.(e); }}
          onBlur={(e) => { setFocus(false); onBlur?.(e); }}
          style={[typeStyle(theme, "body-lg"), { flex: 1, minWidth: 0, color: c.text, paddingVertical: space[2] + 2, outlineWidth: 0, outlineStyle: "solid" }]}
          {...rest}
        />
        {trailing}
      </View>
      {error ? (
        <View accessible role="alert" style={{ flexDirection: "row", gap: space[1], alignItems: "center" }}>
          <Icon name="warning-circle" size={14} fill color={c.error} />
          <Text variant="footnote" color="error" weight={600}>{error}</Text>
        </View>
      ) : hint ? <Text variant="footnote" color="text-muted">{hint}</Text> : null}
    </View>
  );
}

/* ---------------- notice and switch ---------------- */

export type NoticeTone = "warning" | "success" | "plain" | "error" | "info";
const NOTICE_ICON: Record<NoticeTone, IconName> = { warning: "warning", success: "check-circle", plain: "info", error: "warning-circle", info: "info" };

export function Notice({ tone = "plain", icon, children }: { tone?: NoticeTone; icon?: IconName; children: ReactNode }) {
  const c = useTheme().colors;
  const look = {
    warning: { bg: c.fill, ic: c.warning },
    success: { bg: c.fill, ic: c.success },
    error: { bg: c.fill, ic: c.error },
    info: { bg: c["primary-soft"], ic: c["primary-text"] },
    plain: { bg: c.fill, ic: c["text-muted"] },
  }[tone];
  return (
    <View accessible={typeof children === "string"} role={tone === "error" || tone === "warning" ? "alert" : undefined}
      style={{ flexDirection: "row", gap: space[3], paddingVertical: space[3], paddingHorizontal: space[4], borderRadius: radius.md, backgroundColor: look.bg }}>
      <Icon name={icon ?? NOTICE_ICON[tone]} size={20} fill={tone !== "plain"} color={look.ic} />
      <View style={{ flex: 1 }}>
        {typeof children === "string" ? <Text variant="footnote" color="text-2">{children}</Text> : children}
      </View>
    </View>
  );
}

/** The 51 by 31 track, and how far its 27-point thumb slides inside a 2-point edge. */
const THUMB_TRAVEL = 51 - 27 - 2 * 2;

export function Switch({ checked, onChange, label, description }: { checked: boolean; onChange?: (v: boolean) => void; label: string; description?: string }) {
  const c = useTheme().colors;
  const { place, seen, tone } = useThumb(checked ? 1 : 0);
  const off = c["text-muted"];
  const on = c.success;
  const track = useAnimatedStyle(() => ({ backgroundColor: interpolateColor(tone.get(), [0, 1], [off, on]) }), [tone, off, on]);
  const thumb = useAnimatedStyle(() => ({ opacity: seen.get(), transform: [{ translateX: place.get() * THUMB_TRAVEL }] }), [seen, place]);
  return (
    <Pressable role="switch" aria-checked={checked} aria-label={label} feedback="dim" haptic="selection" onPress={() => onChange?.(!checked)} style={{ flexDirection: "row", alignItems: "center", gap: space[3], minHeight: TAP }}>
      <View style={{ flex: 1 }}>
        <Text variant="body-lg">{label}</Text>
        {description ? <Text variant="footnote" color="text-muted">{description}</Text> : null}
      </View>
      <Animated.View aria-hidden style={[{ width: 51, height: 31, borderRadius: radius.pill, justifyContent: "center", paddingHorizontal: 2, alignItems: "flex-start" }, track]}>
        <Animated.View style={[{ width: 27, height: 27, borderRadius: radius.pill, backgroundColor: c["on-photo"] }, thumb]} />
      </Animated.View>
    </Pressable>
  );
}

/* ---------------- brand copy for errors ---------------- */

const ERROR_ICON: Record<ErrorKind, IconName> = { network: "wifi-slash", "booking-failed": "calendar-x", "payment-declined": "warning-circle", broke: "warning-circle" };

/** An error in brand words (brand/BRAND.md), the first action filled and the others plain. */
export function ErrorState({ kind, onAction, actions }: { kind: ErrorKind; onAction?: (index: number) => void; actions?: string[] }) {
  const c = useTheme().colors;
  const e = ERROR_COPY[kind];
  const labels = actions ?? [...e.actions];
  return (
    <View style={{ alignItems: "center", gap: space[2], paddingVertical: space[6], paddingHorizontal: space[5] }}>
      <Icon name={ERROR_ICON[kind]} size={36} fill color={c.error} />
      {/* Only the message is one announced element; the actions stay separate so screen readers can reach them. */}
      <View accessible role="alert" style={{ alignItems: "center", gap: space[2] }}>
        <Text variant="title-3" style={{ textAlign: "center" }}>{e.title}</Text>
        <Text variant="body" color="text-muted" style={{ textAlign: "center" }}>{e.body}</Text>
      </View>
      {onAction ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2], justifyContent: "center", marginTop: space[2] }}>
          {labels.map((l, i) => <Button key={l} size="sm" kind={i === 0 ? "filled" : "plain"} onPress={() => onAction(i)}>{l}</Button>)}
        </View>
      ) : null}
    </View>
  );
}

/** A sign that says what is missing, not a moon for everything (F24). */
const EMPTY_ICON = { "no-plans": "calendar-check", "quiet-feed": "users-three", "no-results": "magnifying-glass", "blank-huddle": "map-pin" } as const;

/** Brand empty copy by kind, shown with the kit's EmptyState; any part can be overridden. */
export function EmptyCopy({ kind, title, body, action, onAction }: { kind: EmptyKind; title?: string; body?: string; action?: string; onAction?: () => void }) {
  const e = EMPTY_COPY[kind];
  return <KitEmptyState icon={EMPTY_ICON[kind]} title={title ?? e.title} body={body ?? e.body} action={onAction ? action ?? e.action : undefined} onAction={onAction} />;
}

/* ---------------- surfaces, rating, proof ---------------- */

/** A card or group one surface step above the page (the kit's container rule). */
export function Surface({ children, flat, raised, style, testID }: { children: ReactNode; flat?: boolean; raised?: boolean; style?: StyleProp<ViewStyle>; testID?: string }) {
  const c = useTheme().colors;
  return <View testID={testID} style={[{ backgroundColor: raised ? c["sheet-row"] : c.card, borderRadius: radius.lg, overflow: "hidden", borderWidth: flat ? 0 : 0.5, borderColor: c.hair }, style]}>{children}</View>;
}

/** Display stars (a rating is not a button, so ink, not blue). */
export function Stars({ value }: { value: number }) {
  const c = useTheme().colors;
  const full = Math.floor(value);
  const half = value - full >= 0.5;
  return (
    <View accessible role="img" aria-label={`${value} out of 5 stars`} style={{ flexDirection: "row", gap: 2 }}>
      {Array.from({ length: full }, (_, i) => <Icon key={i} name="star" size={15} fill color={c.text} />)}
      {half ? <Icon name="star-half" size={15} fill color={c.text} /> : null}
    </View>
  );
}

/**
 * The small line every card has (docs/product/11): when it was checked, then where it came from. A stale check
 * is said in words and in the warning colour; the line wraps rather than cut the source short.
 */
export function ProofLine({ text, stale, source, neutral, linked }: { text: string; stale?: boolean; source?: string; neutral?: boolean; /** The line is a link: the source is in the link colour, or the whole line when the source is part of it. */ linked?: boolean }) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: space[1] }}>
      <Text variant="caption" color={stale && !neutral ? "warning" : linked && !source ? "primary-text" : "text-muted"} weight={linked && !source ? 600 : undefined}>{text}</Text>
      {source ? <Text variant="caption" color={linked ? "primary-text" : "text-muted"} weight={linked ? 600 : undefined}>{`· ${source}`}</Text> : null}
    </View>
  );
}

export { formatCountdown, safeHref, sourceText, trustText, type EmptyKind, type ErrorKind, type TrustKind } from "@tonightly/ui-native";

const TRUST_LOOK: Record<TrustKind, { icon: IconName; tone: "success" | "primary-text" | "warning" | "text-muted" }> = {
  verified: { icon: "seal-check", tone: "success" },
  found: { icon: "magnifying-glass", tone: "text-muted" },
  unconfirmed: { icon: "warning", tone: "warning" },
  claimed: { icon: "storefront", tone: "primary-text" },
  "not-claimed": { icon: "storefront", tone: "text-muted" },
  "verified-visit": { icon: "seal-check", tone: "success" },
};

/** Verified, Found, Unconfirmed, Claimed...: always the word, never colour alone. The kind word leads. */
export function TrustMark({ kind, detail }: { kind: TrustKind; detail?: string }) {
  const c = useTheme().colors;
  const look = TRUST_LOOK[kind];
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space[1] }}>
      <Icon name={look.icon} size={14} fill={kind !== "found" && kind !== "not-claimed"} color={c[look.tone]} />
      <Text variant="footnote" color={look.tone === "success" || look.tone === "warning" ? look.tone : "text-muted"} weight={look.tone === "warning" ? 600 : 400}>{trustText(kind, detail)}</Text>
    </View>
  );
}

/** A status word with a tick, for "Claimed by the venue" and "Verified visit". */
export function Credential({ children, icon = "seal-check" }: { children: string; icon?: IconName }) {
  const c = useTheme().colors;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space[1] }}>
      <Icon name={icon} size={14} fill color={c["primary-text"]} />
      <Text variant="footnote" color="text-muted">{children}</Text>
    </View>
  );
}

/* ---------------- kit parts with a tap area under 44 points: same look, 44-point targets ---------------- */

/** The Ask bar (kit v2's is 40 points high and its microphone about 34). */
export function SearchField({ placeholder = "Ask Plansy", onPress, onMic }: { placeholder?: string; onPress?: () => void; onMic?: () => void }) {
  const c = useTheme().colors;
  return (
    <View style={{ minHeight: TAP, borderRadius: radius.pill, backgroundColor: c.fill, flexDirection: "row", alignItems: "center", paddingLeft: space[3], gap: space[2] }}>
      <Pressable role="button" aria-label={placeholder} feedback="dim" onPress={onPress} style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: space[2], minHeight: TAP }}>
        <Icon name="magnifying-glass" size={18} color={c["text-muted"]} />
        <Text variant="body-lg" color="text-2" lines={1} style={{ flexShrink: 1 }}>{placeholder}</Text>
      </Pressable>
      {onMic ? (
        <Pressable role="button" aria-label="Ask by voice" onPress={onMic} style={{ width: TAP, height: TAP, alignItems: "center", justifyContent: "center" }}>
          <Icon name="microphone" size={18} color={c["text-muted"]} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** A shelf title with its "See all" link (kit v2's link is about 42 points tall). */
export function SectionHeader({ title, onSeeAll, seeAllLabel = "See all", subtitle }: { title: string; onSeeAll?: () => void; seeAllLabel?: string; subtitle?: string }) {
  return (
    <View style={{ marginTop: space.section, marginBottom: space[3], paddingHorizontal: space.gutter }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space[3] }}>
        <Text variant="title-2" style={{ flexShrink: 1 }}>{title}</Text>
        {onSeeAll ? (
          <Pressable role="link" aria-label={`${seeAllLabel}: ${title}`} feedback="dim" onPress={onSeeAll} style={{ minHeight: TAP, justifyContent: "center" }}>
            <Text variant="body-lg" color="primary-text">{seeAllLabel}</Text>
          </Pressable>
        ) : null}
      </View>
      {subtitle ? <Text variant="footnote" color="text-muted" style={{ marginTop: space[1] }}>{subtitle}</Text> : null}
    </View>
  );
}

/* ---------------- Tilly's chat: avatar, her bubble, the person's bubble, and a source line ---------------- */

/** Tilly's face: a violet circle (the accent is hers) with a sparkle. */
export function TillyAvatar({ size = space[8] }: { size?: number }) {
  const c = useTheme().colors;
  return (
    <View aria-hidden style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: c["accent-soft"], alignItems: "center", justifyContent: "center" }}>
      <Icon name="sparkle" size={Math.round(size * 0.55)} fill color={c["accent-text"]} />
    </View>
  );
}

/** Tilly speaking: a card with a square top-left corner where the avatar sits. */
export function TillyBubble({ children, showName = true }: { children: ReactNode; showName?: boolean }) {
  const c = useTheme().colors;
  return (
    <View style={{ flexDirection: "row", gap: space[2], alignItems: "flex-start" }}>
      <TillyAvatar />
      <View style={{ flex: 1, backgroundColor: c.card, borderRadius: radius.lg, borderTopLeftRadius: radius.xs, paddingVertical: space[3], paddingHorizontal: space[4], gap: space[1] }}>
        {showName ? <Text variant="footnote" color="accent-text" weight={600}>Tilly</Text> : null}
        {typeof children === "string" ? <Text variant="body">{children}</Text> : children}
      </View>
    </View>
  );
}

/** The person's own message: Cobalt, right-aligned, with a square bottom-right corner. */
export function MyBubble({ children }: { children: ReactNode }) {
  const c = useTheme().colors;
  return (
    <View style={{ alignSelf: "flex-end", maxWidth: "80%", backgroundColor: c.primary, borderRadius: radius.lg, borderBottomRightRadius: radius.xs, paddingVertical: space[3], paddingHorizontal: space[4] }}>
      <Text variant="body" color="on-primary">{children}</Text>
    </View>
  );
}

/** "Found on their Instagram · checked 1 day ago", with a link to the source. */
export function SourceLine({ source, checked, href, verb = "Found on" }: { source: string; checked?: string; href?: string; verb?: string }) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: space[2] }}>
      <Text variant="caption" color="text-muted">{`${verb} ${source}${checked ? ` · checked ${checked}` : ""}`}</Text>
      {href ? (
        <Pressable role="link" aria-label={`Open source: ${source}`} feedback="dim" onPress={() => void Linking.openURL(href)} hitSlop={space[3]} style={{ minHeight: TAP, justifyContent: "center" }}>
          <Text variant="caption" color="primary-text" weight={600}>Open source</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
