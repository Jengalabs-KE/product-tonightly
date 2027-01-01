import { useEffect, useRef, useState, type ReactNode } from "react";
import { AccessibilityInfo, Platform, ScrollView, TextInput, useWindowDimensions, View, type TextInputProps, type ViewStyle } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue } from "react-native-reanimated";
import { ERROR_COPY, type ErrorKind } from "../lib/copy";
import { Button, Icon, Text, type IconName } from "./base";
import { useReducedMotion } from "./motion";
import { STATE_MS, fade, spring } from "./move";
import { Pressable } from "./press";
import { Roll } from "./roll";
import { SegmentThumb, SwitchTrack, useTrack } from "./slide";
import { useHaptics } from "./haptics";
import { tokens } from "./tokens";
import { elevation, typeStyle, useTheme, type Colors } from "./theme";

/*
 * Kit v2 controls and states (UI plan row pui29), from prototype v2's kit (design/prototype-v2/KIT.md
 * "Selection controls", "Fields", "Tags and status", "Progress, steps and time", "States").
 * Names and props match the stand-ins in the phone shell (`apps/mobile/src/shell/ui.tsx` on plskin), so moving a
 * screen onto the kit is an import line. Every colour is a theme role, every size a token; every tap target is 44.
 */

const space = tokens.space;

/**
 * Say a message to VoiceOver and TalkBack. `aria-live` and `role="alert"` only speak on Android, so a part whose news
 * matters (a toast, a new field error, a stepper value) also announces itself; iOS is the launch platform. Android
 * already speaks the live region, so it is skipped there to avoid saying it twice.
 */
function announce(text: string) {
  if (Platform.OS === "android") return;
  try {
    AccessibilityInfo.announceForAccessibility?.(text);
  } catch {
    // no screen reader bridge (tests, web preview)
  }
}

/** Calls `effect(value)` when `value` changes after the first render. */
function useOnChange<T>(value: T, effect: (v: T) => void) {
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    effect(value);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
}
const radius = tokens.radius;
/** The smallest tap target (Apple HIG, WCAG 2.5.5). */
export const TAP = space["cell-min"];

/* ---------------- chip and chip row ---------------- */

export type ChipProps = {
  children: string;
  onPress?: () => void;
  icon?: IconName;
  /** Chosen: ink fill with light text (the kit's one chip-selected look). */
  selected?: boolean;
  /** Multi-select: a tick shows when chosen. */
  check?: boolean;
  /** A count after the label, e.g. "Filters 2". */
  count?: number;
  /** Tilly's suggestion chip (Jacaranda soft). Tilly only. */
  tilly?: boolean;
  /** A reaction you made: soft Cobalt when chosen (the one exception to the ink look). */
  react?: boolean;
  size?: "md" | "sm";
  disabled?: boolean;
  testID?: string;
};

/** Half of a 36 point chip: a chip of several lines keeps its words in the colour; one line looks as a pill. */
const CORNER = 36 / 2;

export function Chip({ children, onPress, icon, selected, check, count, tilly, react, size = "md", disabled, testID }: ChipProps) {
  const c = useTheme().colors;
  const look = selected
    ? react ? { bg: c["primary-soft"], fg: c["primary-text"] } : { bg: c.text, fg: c.bg }
    : tilly ? { bg: c["accent-soft"], fg: c["accent-text"] } : { bg: c.fill, fg: disabled ? c["text-muted"] : c.text };
  const sm = size === "sm";
  const spoken = count === undefined ? children : `${children}, ${count}`;
  return (
    <Pressable role="button" testID={testID} aria-label={spoken} aria-pressed={selected ?? false} aria-disabled={disabled || undefined} disabled={disabled}
      haptic="selection" onPress={onPress}
      // The 2 points above and below keep two tall chips apart; a one-line chip is no higher for them.
      style={{ minHeight: TAP, minWidth: TAP, justifyContent: "center", alignSelf: "flex-start", paddingVertical: 2 }}>
      <View style={{ minHeight: sm ? 30 : 34, paddingVertical: 4, borderRadius: CORNER, paddingHorizontal: sm ? space[3] : 14, flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: look.bg }}>
        {selected && check ? <Icon name="check" size={sm ? 14 : 16} color={look.fg} /> : icon ? <Icon name={icon} size={sm ? 14 : 16} color={look.fg} fill={selected} /> : null}
        <Text variant={sm ? "footnote" : "body"} color="inherit" weight={selected ? 600 : undefined} style={{ color: look.fg, flexShrink: 1 }}>{children}</Text>
        {count === undefined ? null : <Text variant={sm ? "footnote" : "body"} color="inherit" style={{ color: selected ? look.fg : c["text-muted"], opacity: selected ? 0.7 : 1, fontVariant: ["tabular-nums"] }}>{String(count)}</Text>}
      </View>
    </Pressable>
  );
}

/** Chips in a wrapping group, or one scrolling row that runs edge to edge. */
export function ChipRow({ children, scroll, label }: { children: ReactNode; scroll?: boolean; label?: string }) {
  if (scroll) {
    return (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} role="group" aria-label={label} contentContainerStyle={{ gap: space[2], paddingHorizontal: space.gutter }}>
        {children}
      </ScrollView>
    );
  }
  return <View role="group" aria-label={label} style={{ flexDirection: "row", flexWrap: "wrap", columnGap: space[2] }}>{children}</View>;
}

/* ---------------- segmented control ---------------- */

export type SegmentedProps<T extends string> = {
  value: T;
  onChange: (v: T) => void;
  options: ReadonlyArray<{ value: T; label: string; icon?: IconName }>;
  /** Spoken name of the whole control. */
  label: string;
  size?: "md" | "sm";
};

/** A grey track with a white thumb (dark: a lighter grey thumb) so the choice always shows. */
export function Segmented<T extends string>({ value, onChange, options, label, size = "md" }: SegmentedProps<T>) {
  const c = useTheme().colors;
  const play = useHaptics();
  const sm = size === "sm";
  const track = useTrack();
  const thumb: ViewStyle = { borderRadius: radius.pill, backgroundColor: c["seg-thumb"], boxShadow: `0px 3px 8px 0px ${c["knob-shadow"]}` };
  const at = options.findIndex((o) => o.value === value);
  // With large letters the words of three or more would run into each other: two stand side by side, the rest under them.
  const { fontScale } = useWindowDimensions();
  const rows = options.length > 2 && fontScale > 1.3;
  const slides = track.width > 0 && at >= 0 && !rows;
  return (
    <View role="tablist" aria-label={label} onLayout={track.onLayout} style={{ flexDirection: "row", padding: sm ? 2 : 3, borderRadius: rows ? radius.lg : radius.pill, backgroundColor: c["seg-track"], ...(rows ? { flexWrap: "wrap", rowGap: space[2] } : null) }}>
      {slides ? <SegmentThumb index={at} count={options.length} width={track.width} pad={sm ? 2 : 3} style={thumb} /> : null}
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} role="tab" aria-selected={on} aria-label={o.label}
            onPress={() => { if (!on) { play("selection"); onChange(o.value); } }}
            style={{ ...(rows ? { flexGrow: 1, flexBasis: "auto", minWidth: "45%" } : { flex: 1 }), minHeight: TAP, marginVertical: -(TAP - (sm ? 28 : 30)) / 2, justifyContent: "center" }}>
            {/* A minimum, not a fixed height: at large text a long label wraps and the control grows. */}
            <View style={{ minHeight: sm ? 28 : 30, borderRadius: radius.pill, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingHorizontal: space[2], ...(on && !slides ? thumb : null) }}>
              {o.icon ? <Icon name={o.icon} size={14} color={c.text} /> : null}
              <Text variant={sm ? "footnote" : "body"} weight={on ? 600 : undefined} style={{ flexShrink: 1, textAlign: "center" }}>{o.label}</Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/* ---------------- field ---------------- */

export type FieldProps = Omit<TextInputProps, "style"> & {
  label: string;
  /** The label is still spoken, only not shown (search-like fields). */
  hideLabel?: boolean;
  hint?: string;
  error?: string;
  icon?: IconName;
  trailing?: ReactNode;
  disabled?: boolean;
};

/** Label above (13 semibold), a 52-high field, the hint or the error under it. Focus is a 2-point ring. */
export function Field({ label, hideLabel, hint, error, icon, trailing, disabled, onFocus, onBlur, multiline, ...rest }: FieldProps) {
  const theme = useTheme();
  const c = theme.colors;
  const [focus, setFocus] = useState(false);
  // Focus wins over the error ring, so a keyboard user always sees where they are.
  const ring = focus ? c.focus : error ? c.error : "transparent";
  useOnChange(error, (e) => { if (e) announce(e); });
  return (
    <View style={{ gap: 6, opacity: disabled ? 0.6 : 1 }}>
      {hideLabel ? null : <Text variant="footnote" color="text-2" weight={600}>{label}</Text>}
      <View style={{ minHeight: multiline ? 96 : 52, borderRadius: radius.md, backgroundColor: error ? c["error-soft"] : c.fill, flexDirection: "row", alignItems: multiline ? "flex-start" : "center", gap: 10, paddingHorizontal: space[4], borderWidth: 2, borderColor: ring }}>
        {icon ? <Icon name={icon} size={20} color={c["text-muted"]} /> : null}
        <TextInput
          aria-label={label}
          accessibilityHint={error ?? hint}
          editable={!disabled}
          placeholderTextColor={c["text-2"]}
          allowFontScaling
          multiline={multiline}
          onFocus={(e) => { setFocus(true); onFocus?.(e); }}
          onBlur={(e) => { setFocus(false); onBlur?.(e); }}
          style={[typeStyle(theme, "body-lg"), { flex: 1, minWidth: 0, minHeight: TAP, color: c.text, paddingVertical: space[3], outlineWidth: 0, outlineStyle: "solid" }]}
          {...rest}
        />
        {trailing}
      </View>
      {error ? (
        <View accessible role="alert" style={{ flexDirection: "row", gap: space[1], alignItems: "center" }}>
          <Icon name="warning-circle" size={14} fill color={c["error-text"]} />
          <Text variant="footnote" color="error-text">{error}</Text>
        </View>
      ) : hint ? <Text variant="footnote" color="text-muted">{hint}</Text> : null}
    </View>
  );
}

/* ---------------- switch ---------------- */

export type SwitchProps = { checked: boolean; onChange?: (v: boolean) => void; label: string; description?: string; disabled?: boolean; testID?: string };

/** A settings row: label (and a second line) on the left, the 51 by 31 switch on the right. Off has a 3:1 edge. */
export function Switch({ checked, onChange, label, description, disabled, testID }: SwitchProps) {
  const c = useTheme().colors;
  return (
    <Pressable role="switch" feedback="row" highlight="transparent" haptic="selection" testID={testID} aria-checked={checked} aria-label={label} accessibilityHint={description} aria-disabled={disabled || undefined} disabled={disabled}
      onPress={() => onChange?.(!checked)}
      style={{ flexDirection: "row", alignItems: "center", gap: space[3], minHeight: TAP, opacity: disabled ? 0.4 : 1 }}>
      <View style={{ flex: 1 }}>
        <Text variant="body-lg">{label}</Text>
        {description ? <Text variant="footnote" color="text-muted">{description}</Text> : null}
      </View>
      <SwitchTrack on={checked} onColor={c["switch-on"]} offColor={c["fill-2"]} edge={c["control-edge"]} knob={{ backgroundColor: c.knob, boxShadow: `0px 3px 8px 0px ${c["knob-shadow"]}` }} />
    </Pressable>
  );
}

/* ---------------- stepper ---------------- */

export type StepperProps = { value: number; onChange: (v: number) => void; min?: number; max?: number; /** Spoken name, e.g. "Group size". */ label: string; /** Spoken value, e.g. (n) => `${n} people`. */ format?: (v: number) => string };

/** A 36 pill with 32 buttons (44 to tap) and a tabular value. A button greys out at its limit. */
export function Stepper({ value, onChange, min = 0, max = 99, label, format = String }: StepperProps) {
  const c = useTheme().colors;
  const play = useHaptics();
  const step = (d: number) => { const v = Math.min(max, Math.max(min, value + d)); if (v !== value) { play("selection"); onChange(v); } };
  useOnChange(value, (v) => announce(format(v)));
  const btn = (d: number, icon: IconName, name: string, off: boolean) => (
    <Pressable role="button" aria-label={name} aria-disabled={off || undefined} disabled={off} onPress={() => step(d)}
      style={{ width: TAP, height: TAP, margin: -6, alignItems: "center", justifyContent: "center" }}>
      <Icon name={icon} size={16} color={off ? c["text-muted"] : c.text} />
    </Pressable>
  );
  return (
    <View role="group" aria-label={label} style={{ height: 36, padding: 2, borderRadius: radius.pill, backgroundColor: c.fill, flexDirection: "row", alignItems: "center", alignSelf: "flex-start" }}>
      {btn(-1, "minus", "One fewer", value <= min)}
      <View accessible aria-label={format(value)} aria-live="polite" style={{ minWidth: 28, alignItems: "center" }}>
        <Roll value={value}><Text variant="headline" style={{ fontVariant: ["tabular-nums"], textAlign: "center" }}>{String(value)}</Text></Roll>
      </View>
      {btn(1, "plus", "One more", value >= max)}
    </View>
  );
}

/* ---------------- callout (notice) ---------------- */

export type NoticeTone = "plain" | "info" | "success" | "warning" | "error" | "tilly";
const NOTICE_ICON: Record<NoticeTone, IconName> = { plain: "info", info: "info", success: "check-circle", warning: "warning", error: "warning-circle", tilly: "sparkle" };

function noticeLook(c: Colors, tone: NoticeTone) {
  return {
    plain: { bg: c.fill, ic: c["text-2"] },
    info: { bg: c["primary-soft"], ic: c["primary-text"] },
    success: { bg: c["success-soft"], ic: c["success-text"] },
    warning: { bg: c["warning-soft"], ic: c["warning-text"] },
    error: { bg: c["error-soft"], ic: c["error-text"] },
    tilly: { bg: c["accent-soft"], ic: c["accent-text"] },
  }[tone];
}

export type NoticeProps = { tone?: NoticeTone; icon?: IconName; title?: string; children?: ReactNode; action?: string; onAction?: () => void };

/** The tinted card: notes, privacy locks, Tilly's why. Radius 12. Warnings and errors are announced. */
export function Notice({ tone = "plain", icon, title, children, action, onAction }: NoticeProps) {
  const c = useTheme().colors;
  const look = noticeLook(c, tone);
  return (
    <View role={tone === "error" || tone === "warning" ? "alert" : undefined} accessible={typeof children === "string" && !action}
      style={{ flexDirection: "row", gap: space[3], alignItems: "flex-start", paddingVertical: space[3], paddingHorizontal: space[4], borderRadius: radius.md, backgroundColor: look.bg }}>
      <Icon name={icon ?? NOTICE_ICON[tone]} size={20} fill={tone !== "plain"} color={look.ic} />
      <View style={{ flex: 1, gap: 2 }}>
        {title ? <Text variant="headline">{title}</Text> : null}
        {typeof children === "string" ? <Text variant="footnote" color="text-2">{children}</Text> : children}
        {action && onAction ? <View style={{ marginLeft: -space[2] }}><Button kind="plain" size="sm" onPress={onAction}>{action}</Button></View> : null}
      </View>
    </View>
  );
}

/** The prototype's name for the same part. */
export const Callout = Notice;

/* ---------------- error state ---------------- */

export type ErrorStateProps = {
  /** Brand copy by kind (brand/BRAND.md); `title` and `body` override it. */
  kind?: ErrorKind;
  title?: string;
  body?: string;
  /** Action labels; the first is tinted. Default: the kind's actions, or "Try again". */
  actions?: string[];
  onAction?: (index: number) => void;
  icon?: IconName;
  /** What is safe, on its own line under the body. Never by itself: only the page knows whether it is so for this person. */
  safe?: string;
};

/** Centred like the empty state, with an amber disc. Only the message is one announced element. */
export function ErrorState({ kind, title, body, actions, onAction, icon, safe }: ErrorStateProps) {
  const c = useTheme().colors;
  const copy = kind ? ERROR_COPY[kind] : undefined;
  const t = title ?? copy?.title ?? "We couldn't load this";
  const b = body ?? copy?.body ?? "Check your connection and try again.";
  const labels = actions ?? (copy ? [...copy.actions] : ["Try again"]);
  const disc = icon ?? (kind === "network" ? "wifi-slash" : "warning-circle");
  return (
    <View style={{ alignItems: "center", paddingVertical: space[8], paddingHorizontal: space[6] }}>
      <View aria-hidden style={{ width: 64, height: 64, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: c["warning-soft"], marginBottom: space[4] }}>
        <Icon name={disc} size={32} color={c["warning-text"]} />
      </View>
      <View accessible role="alert" style={{ alignItems: "center", gap: 6 }}>
        <Text variant="title-3" style={{ textAlign: "center" }}>{t}</Text>
        <Text variant="body" color="text-2" style={{ textAlign: "center", maxWidth: 300 }}>{b}</Text>
        {safe ? <Text variant="body" color="text-2" style={{ textAlign: "center", maxWidth: 300 }}>{safe}</Text> : null}
      </View>
      {onAction ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2], justifyContent: "center", marginTop: space[4] }}>
          {labels.map((l, i) => <Button key={l} kind={i === 0 ? "tinted" : "plain"} size={i === 0 ? "md" : "sm"} onPress={() => onAction(i)}>{l}</Button>)}
        </View>
      ) : null}
    </View>
  );
}

/* ---------------- offline bar ---------------- */

export type OfflineBarProps = { /** e.g. "You're offline. Showing what was saved at 6:12pm." */ text?: string; onRetry?: () => void };

export function OfflineBar({ text = "You're offline. Showing what was saved.", onRetry }: OfflineBarProps) {
  const c = useTheme().colors;
  return (
    <View role="status" style={{ flexDirection: "row", alignItems: "center", gap: space[2], paddingLeft: space[4], paddingRight: onRetry ? space[1] : space[4], minHeight: TAP, marginHorizontal: space.gutter, borderRadius: radius.md, backgroundColor: c.fill }}>
      <Icon name="wifi-slash" size={16} color={c["text-muted"]} />
      <View style={{ flex: 1, paddingVertical: 10 }}><Text variant="footnote" color="text-2">{text}</Text></View>
      {onRetry ? (
        <Pressable role="button" aria-label="Retry" onPress={onRetry} style={{ minHeight: TAP, minWidth: TAP, paddingHorizontal: space[3], alignItems: "center", justifyContent: "center" }}>
          <Text variant="footnote" weight={600}>Retry</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/* ---------------- toast ---------------- */

export type ToastProps = {
  children: string;
  icon?: IconName | null;
  action?: string;
  onAction?: () => void;
  /** Called when the time runs out. */
  onDismiss?: () => void;
  /** Milliseconds on screen; 0 keeps it. Default 4 seconds; with an action at least 8, and at least 30 while a screen reader is on. */
  duration?: number;
  /** Under the nav bar instead of above the tab bar. */
  top?: boolean;
  /** Distance from the bottom edge (the tab bar's height plus the inset). */
  bottomOffset?: number;
  /** In the page flow (stories, tests) rather than floating. */
  inline?: boolean;
};

/** The shortest time a toast with an action stays (WCAG 2.2.1). */
export const ACTION_TOAST_MS = 8000;
/** The shortest time a toast with an action stays while a screen reader is on: time to swipe to Undo. */
const READER_TOAST_MS = 30000;

/** How far a toast slides in. */
const TOAST_SLIDE = 24;

/** The dark pill in both themes: "Saved to Want to go · Undo". Spoken politely, never steals
 * focus. It slides in on a spring and has faded out by the time `onDismiss` runs. Reduce Motion: it fades both ways. */
export function Toast({ children, icon = "check-circle", action, onAction, onDismiss, duration = 4000, top, bottomOffset = 108, inline }: ToastProps) {
  const theme = useTheme();
  const c = theme.colors;
  // The latest onDismiss, so a parent that re-renders does not restart the timer.
  const dismiss = useRef(onDismiss);
  dismiss.current = onDismiss;
  const [reader, setReader] = useState(false);
  useEffect(() => {
    let live = true;
    void AccessibilityInfo.isScreenReaderEnabled?.().then((on) => { if (live) setReader(on); }).catch(() => undefined);
    announce(action ? `${children}. ${action} is available.` : children);
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // With an action (Undo), give time to reach it: at least 8 seconds, or 30 while a screen reader is on. 0 still keeps it.
  const ms = action && duration ? Math.max(duration, reader ? READER_TOAST_MS : ACTION_TOAST_MS) : duration;
  const reduced = useReducedMotion();
  const at = useSharedValue(0);
  const seen = useSharedValue(0);
  useEffect(() => { at.set(spring(1, "smooth")); seen.set(fade(1)); }, [at, seen]);
  useEffect(() => {
    if (!ms) return;
    // Back to fully seen first: the time can grow (a screen reader) while it is already leaving.
    seen.set(fade(1));
    const out = setTimeout(() => { seen.set(fade(0, STATE_MS)); if (!reduced) at.set(fade(0, STATE_MS)); }, Math.max(0, ms - STATE_MS));
    const id = setTimeout(() => dismiss.current?.(), ms);
    return () => { clearTimeout(out); clearTimeout(id); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ms]);
  const from = top ? -TOAST_SLIDE : TOAST_SLIDE;
  const slide = useAnimatedStyle(() => ({ opacity: seen.value, transform: [{ translateY: reduced ? 0 : (1 - at.value) * from }] }), [seen, at, reduced, from]);
  const place = inline ? { alignSelf: "center" as const } : { position: "absolute" as const, left: space[4], right: space[4], alignItems: "center" as const, ...(top ? { top: 64 } : { bottom: bottomOffset }) };
  return (
    <View pointerEvents="box-none" style={place}>
      <Animated.View role="status" aria-live="polite" style={[{ flexDirection: "row", alignItems: "center", gap: 10, paddingLeft: space[4], paddingRight: action ? space[1] : space[4], minHeight: TAP + 4, borderRadius: radius.pill, backgroundColor: c.toast, ...elevation(theme, "lg") }, slide]}>
        {icon ? <Icon name={icon} size={18} fill color={c["toast-icon"]} /> : null}
        <Text variant="body" color="inherit" style={{ color: c["on-toast"], flexShrink: 1 }}>{children}</Text>
        {action ? (
          <Pressable role="button" aria-label={action} onPress={onAction} style={{ minHeight: TAP, minWidth: TAP, paddingHorizontal: space[3], alignItems: "center", justifyContent: "center" }}>
            <Text variant="body" color="inherit" weight={600} style={{ color: c["toast-action"] }}>{action}</Text>
          </Pressable>
        ) : null}
      </Animated.View>
    </View>
  );
}

/* ---------------- step bar ---------------- */

export type Step = string | readonly [label: string, sub: string];
/** Simple mode (the default plan): Picks, It's on, Booked. */
export const PLAN_STEPS: readonly Step[] = ["Picks", "It's on", "Booked"];
/** The full Huddle. */
export const PLAN_STEPS_FULL: readonly Step[] = ["Time", "Suggest", "Vote", "Decided", "Book"];

export type StepBarProps = { /** Index of the step now; steps before it are done. */ current: number; steps?: readonly Step[]; /** Steps shown with a lock (the level ladder). */ locked?: number[]; label?: string };

/** The one step bar, for organiser screens. Done steps are green with a tick, now is Cobalt with a halo. */
export function StepBar({ current, steps = PLAN_STEPS, locked = [], label = "Steps" }: StepBarProps) {
  const c = useTheme().colors;
  const total = steps.length;
  return (
    <View role="list" aria-label={label} style={{ flexDirection: "row", alignItems: "flex-start", paddingHorizontal: space.gutter }}>
      {steps.map((s, i) => {
        const [t, sub] = typeof s === "string" ? [s, undefined] : s;
        const done = i < current;
        const now = i === current;
        const lock = locked.includes(i);
        const state = done ? "done" : now ? "now" : lock ? "locked" : "next";
        const spoken = `Step ${i + 1} of ${total}: ${t}${sub ? `, ${sub}` : ""}, ${state === "next" ? "to come" : state === "now" ? "current step" : state}`;
        return (
          <View key={`${t}-${i}`} role="listitem" accessible aria-label={spoken} style={{ flex: 1, alignItems: "center", gap: 6 }}>
            {i > 0 ? <View aria-hidden style={{ position: "absolute", top: 11, left: "-50%", right: "50%", height: 2, backgroundColor: done || now ? c.success : c["fill-2"] }} /> : null}
            <View aria-hidden style={{
              width: 24, height: 24, borderRadius: radius.pill, alignItems: "center", justifyContent: "center",
              backgroundColor: done ? c.success : now ? c["primary-fill"] : lock ? c.fill : c.card,
              borderWidth: done || now || lock ? 0 : 1.5, borderColor: c["control-edge"],
              ...(now ? { boxShadow: `0px 0px 0px 4px ${c["primary-soft"]}` } : null),
            }}>
              {done ? <Icon name="check" size={12} color={c["on-status"]} /> : lock ? <Icon name="lock-simple" size={12} fill color={c["text-muted"]} /> : null}
            </View>
            <Text variant="caption" weight={600} color={now ? "text" : done ? "text-2" : "text-muted"} style={{ textAlign: "center" }}>{t}</Text>
            {sub ? <Text variant="caption" color="text-muted" style={{ textAlign: "center", marginTop: -4 }}>{sub}</Text> : null}
          </View>
        );
      })}
    </View>
  );
}
