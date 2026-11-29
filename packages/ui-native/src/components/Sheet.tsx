import type { ReactNode } from "react";
import { Modal, Pressable, ScrollView, View } from "react-native";
import { tokens } from "../tokens/generated";
import { useTheme } from "../theme";
import { shadow } from "../lib/util";
import { IconButton } from "./Button";
import { Text } from "./Text";

export type SheetProps = {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** Render in place instead of in a Modal (gallery, previews). */
  inline?: boolean;
};

/** Bottom sheet. Android back and the scrim close it; screen readers treat it as a modal. */
export function Sheet({ open, title, onClose, children, inline }: SheetProps) {
  const theme = useTheme();
  const c = theme.colors;
  if (!open) return null;
  const body = (
    <View style={{ flex: inline ? undefined : 1, justifyContent: "flex-end", backgroundColor: c.scrim, minHeight: inline ? 320 : undefined, borderRadius: inline ? 20 : 0, overflow: "hidden" }}>
      <Pressable style={{ flex: 1, minHeight: inline ? 60 : undefined }} onPress={onClose} aria-label="Close" role="button" />
      <View role="dialog" aria-modal aria-label={title}
        style={[{ backgroundColor: c.surface, borderTopLeftRadius: tokens.radius.xl, borderTopRightRadius: tokens.radius.xl, paddingTop: 8, paddingHorizontal: 20, paddingBottom: 24, maxHeight: "90%" }, shadow(theme, "lg")]}>
        <View aria-hidden style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: c.line, alignSelf: "center", marginBottom: 12 }} />
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 12 }}>
          <Text variant="title-3" style={{ flex: 1 }}>{title}</Text>
          <IconButton icon="x" label="Close" onPress={onClose} />
        </View>
        <ScrollView bounces={false}>{children}</ScrollView>
      </View>
    </View>
  );
  if (inline) return body;
  return (
    <Modal visible transparent animationType={theme.reduceMotion ? "fade" : "slide"} onRequestClose={onClose} statusBarTranslucent>
      {body}
    </Modal>
  );
}
