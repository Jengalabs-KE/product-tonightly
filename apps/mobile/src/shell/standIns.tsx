import { Text, tokens, useTheme } from "@tonightly/ui-native/v2";
import { Pressable } from "react-native";

/*
 * Stand-ins for what the v2 kit lacks, kept small and on kit tokens. Each goes when the kit gains it (pdes01).
 *   TintedButton: the kit's tinted small Button, plus a `testID` (kit v2 Button takes none, and the consent buttons'
 *   test IDs must stay).
 */

const PRESS_SCALE = 0.97;

/** The kit's tinted, small, full-width button (36 high, 44 to tap), with a test ID. */
export function TintedButton({ children, onPress, disabled, testID }: { children: string; onPress: () => void; disabled?: boolean; testID?: string }) {
  const c = useTheme().colors;
  return (
    <Pressable
      role="button"
      testID={testID}
      aria-label={children}
      aria-disabled={disabled || undefined}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        height: tokens.space[8] + tokens.space[1], minHeight: tokens.space["cell-min"], borderRadius: tokens.radius.pill, paddingHorizontal: tokens.space[4],
        alignItems: "center", justifyContent: "center", alignSelf: "stretch", backgroundColor: c.secondary,
        opacity: disabled ? 0.4 : 1, transform: [{ scale: pressed ? PRESS_SCALE : 1 }],
      })}
    >
      <Text variant="label" color="inherit" style={{ color: c["on-secondary"] }}>{children}</Text>
    </Pressable>
  );
}
