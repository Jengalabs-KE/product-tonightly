import { useEffect, type ReactNode } from "react";
import { ScrollView, View } from "react-native";
import { tokens } from "../tokens/generated";
import { useTheme } from "../theme";
import { shadow } from "../lib/util";
import { useHaptics } from "../v2/haptics";
import { useReducedMotion } from "../v2/motion";
import { Pressable } from "../v2/press";
import { SheetFrame } from "../v2/sheetFrame";
import { IconButton } from "./Button";
import { Text } from "./Text";

/** Clear room under the sheet's last control, inside the part that scrolls (see `SheetFrame.tail`). */
const TAIL = 8;

export type SheetProps = {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** Render in place instead of in a Modal (gallery, previews). */
  inline?: boolean;
  /** Keyboard up: scroll to the last button (see `SheetFrame.endOnKeys`). */
  endOnKeys?: boolean;
};

/**
 * Bottom sheet, as tall as its content. It follows the finger and closes at the finger's speed. Android back and the
 * scrim close it; screen readers treat it as a modal.
 */
export function Sheet({ open, title, onClose, children, inline, endOnKeys }: SheetProps) {
  const theme = useTheme();
  const c = theme.colors;
  const play = useHaptics();
  const reduced = useReducedMotion(theme.reduceMotion || undefined);
  useEffect(() => { if (open) play("light"); }, [open, play]);
  const look = { ...shadow(theme, "lg"), backgroundColor: c.surface as string, borderTopLeftRadius: tokens.radius.xl, borderTopRightRadius: tokens.radius.xl, paddingTop: 8, paddingHorizontal: 20, paddingBottom: 24 };
  const header = (
    <>
      <View aria-hidden style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: c.line, alignSelf: "center", marginBottom: 12 }} />
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 12 }}>
        <Text variant="title-3" style={{ flex: 1 }}>{title}</Text>
        <IconButton icon="x" label="Close" onPress={onClose} />
      </View>
    </>
  );
  if (inline) {
    if (!open) return null;
    return (
      <View style={{ justifyContent: "flex-end", backgroundColor: c.scrim, minHeight: 320, borderRadius: 20, overflow: "hidden" }}>
        <Pressable feedback="none" style={{ flex: 1, minHeight: 60 }} onPress={onClose} aria-label="Close" role="button" />
        <View role="dialog" aria-modal aria-label={title} style={[look, { maxHeight: "90%" }]}>
          {header}
          <ScrollView bounces={false}>{children}</ScrollView>
        </View>
      </View>
    );
  }
  return (
    <SheetFrame open={open} title={title} onClose={onClose} size="fit" reduced={reduced} dim={c.scrim} look={look} header={header} tail={TAIL} endOnKeys={endOnKeys}>
      {children}
    </SheetFrame>
  );
}
