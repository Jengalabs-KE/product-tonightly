/**
 * The "More like this" tray (screen G5): a small card above the tab bar with up to 3 thumbnails,
 * one reason under each, a × and the "Don't show after saves" line. Built from v2 kit parts only.
 */
import { Icon, Photo, Text, elevation, tokens, useTheme } from "@tonightly/ui-native/v2";
import { View } from "react-native";
import { Appear } from "@/src/ui/motion";
import { Pressable } from "@/src/ui/press";
import { WORDS, type AfterSaveItem } from "./model";

const HIT = tokens.space["cell-min"];

export type AfterSaveTrayProps = {
  name?: string;
  items: readonly AfterSaveItem[];
  onClose: () => void;
  onOpen: (item: AfterSaveItem) => void;
  onDontShow: () => void;
  /** Distance from the bottom edge (the tab bar's height plus the inset). */
  bottomOffset?: number;
  /** Keyboard focus or the pointer is on the tray ("focus", "pointer") or has left it: its timer pauses (web). */
  onHold?: (why: "focus" | "pointer", on: boolean) => void;
  /** In the page flow (stories, tests, shots) rather than floating. */
  inline?: boolean;
  /** On its way out: it fades and settles down, and no longer takes taps or counts as the tray. */
  leaving?: boolean;
};

export function AfterSaveTray({ name, items, onClose, onOpen, onDontShow, onHold, bottomOffset = 108, inline, leaving = false }: AfterSaveTrayProps) {
  const theme = useTheme();
  const c = theme.colors;
  const place = inline
    ? ({ alignSelf: "stretch" } as const)
    : ({ position: "absolute", left: tokens.space[4], right: tokens.space[4], bottom: bottomOffset } as const);
  // Web only (these events come from the browser): focus inside the tray or the pointer over it holds the timer.
  const hold = onHold && !leaving
    ? ({
        onFocus: () => onHold("focus", true),
        onBlur: () => onHold("focus", false),
        onPointerEnter: () => onHold("pointer", true),
        onPointerLeave: () => onHold("pointer", false),
      } as object)
    : {};
  return (
    <Appear leaving={leaving} rise={tokens.space[6]} pointerEvents={leaving ? "none" : "box-none"} style={place}>
      <View testID={leaving ? "after-save-tray-leaving" : "after-save-tray"} aria-hidden={leaving || undefined} role="region" aria-label={WORDS.title(name)} {...hold}
        style={{ borderRadius: tokens.radius.lg, backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, paddingTop: tokens.space[3], paddingBottom: tokens.space[1], paddingLeft: tokens.space[4], paddingRight: tokens.space[1], ...elevation(theme, "lg") }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Text variant="headline" lines={1} style={{ flexShrink: 1 }}>{WORDS.title(name)}</Text>
          <Pressable testID="after-save-close" role="button" aria-label={WORDS.close} onPress={onClose}
            style={{ width: HIT, height: HIT, marginTop: -tokens.space[2], borderRadius: tokens.radius.pill, alignItems: "center", justifyContent: "center" }}>
            <Icon name="x" size={20} color={c["text-2"]} />
          </Pressable>
        </View>
        <View style={{ flexDirection: "row", gap: tokens.space[3], marginTop: tokens.space[1], paddingRight: tokens.space[3] }}>
          {items.map((it) => (
            <Pressable key={it.id} testID={`after-save-item-${it.id}`} role="button" aria-label={`${it.title}. ${it.reason.text}`} onPress={() => onOpen(it)} style={{ flex: 1, minWidth: 0 }}>
              <Photo uri={it.photo ?? null} height={0} radius={tokens.radius.md} quiet style={{ height: "auto", aspectRatio: 1 }} />
              <Text variant="label" lines={1} style={{ marginTop: tokens.space[1] }}>{it.title}</Text>
              <Text variant="footnote" color="text-2" lines={2}>{it.reason.text}</Text>
            </Pressable>
          ))}
        </View>
        <Pressable testID="after-save-off" role="button" aria-label={WORDS.off} feedback="dim" onPress={onDontShow}
          style={{ minHeight: HIT, justifyContent: "center", alignSelf: "flex-start", paddingRight: tokens.space[3] }}>
          <Text variant="footnote" color="text-muted">{WORDS.off}</Text>
        </Pressable>
      </View>
    </Appear>
  );
}
