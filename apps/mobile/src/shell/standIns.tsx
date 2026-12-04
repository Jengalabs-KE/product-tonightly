import { Text, tokens, useTheme } from "@tonightly/ui-native/v2";
import { Pressable } from "react-native";
import { MOTION } from "./frame";

/*
 * Stand-ins for what the v2 kit lacks, kept small and on kit tokens. Each goes when the kit gains it (pdes01).
 *   TintedButton: the kit's tinted small Button, plus a `testID` (kit v2 Button takes none, and the consent buttons'
 *   test IDs must stay).
 */

const PRESS_SCALE = 0.97;
const PRESS_OPACITY = 0.85;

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
        alignItems: "center", justifyContent: "center", alignSelf: "stretch",
        // System rule 3: disabled is a surface-2 fill with a muted label and no press feedback; a press scales and dims.
        backgroundColor: disabled ? c["surface-2"] : c.secondary,
        opacity: !disabled && pressed ? PRESS_OPACITY : 1,
        transform: [{ scale: !disabled && pressed ? PRESS_SCALE : 1 }],
        transitionProperty: ["transform", "opacity"], transitionDuration: MOTION.press,
      })}
    >
      <Text variant="label" color="inherit" style={{ color: disabled ? c["text-muted"] : c["on-secondary"] }}>{children}</Text>
    </Pressable>
  );
}
