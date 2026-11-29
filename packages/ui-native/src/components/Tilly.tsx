import type { ReactNode } from "react";
import { View } from "react-native";
import { useTheme } from "../theme";
import { TillyAvatar } from "./Art";
import { Text } from "./Text";

export type TillyBubbleProps = { children: ReactNode; tint?: boolean; showName?: boolean; avatarSize?: number };

/** Tilly speaking. Tail top-left; tinted for "Before I book". */
export function TillyBubble({ children, tint, showName = true, avatarSize = 32 }: TillyBubbleProps) {
  const c = useTheme().colors;
  return (
    <View style={{ flexDirection: "row", gap: 10, alignItems: "flex-start" }}>
      <TillyAvatar size={avatarSize} label={null} />
      <View style={{ flex: 1, backgroundColor: tint ? c["primary-soft"] : c.surface, borderRadius: 20, borderTopLeftRadius: 6, paddingVertical: 12, paddingHorizontal: 14, borderWidth: tint ? 0 : 1, borderColor: c["primary-soft"] }}>
        {showName ? <Text variant="caption" color="primary" weight={700} style={{ marginBottom: 4 }}>Tilly</Text> : null}
        {typeof children === "string" ? <Text variant="body" weight={500}>{children}</Text> : children}
      </View>
    </View>
  );
}

export function MyBubble({ children }: { children: ReactNode }) {
  const c = useTheme().colors;
  return (
    <View style={{ alignSelf: "flex-end", maxWidth: "78%", backgroundColor: c.primary, borderRadius: 20, borderBottomRightRadius: 6, paddingVertical: 11, paddingHorizontal: 14 }}>
      <Text variant="body" color="on-primary" weight={500}>{children}</Text>
    </View>
  );
}
