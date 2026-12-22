import type { HapticKind, HapticsEngine } from "@tonightly/ui-native/v2";
import * as Haptics from "expo-haptics";
import { Platform } from "react-native";

const { ImpactFeedbackStyle: Impact, NotificationFeedbackType: Notice, AndroidHaptics: Droid } = Haptics;

/** Android's Confirm and Reject taps came with Android 11. */
const CONFIRM_FROM = 30;

/**
 * Android: its own touch feedback, which stays quiet when the person has turned it off on the phone (the plain
 * vibrator would not). Only kinds every supported version knows, apart from Confirm and Reject.
 */
function android(kind: HapticKind): Promise<void> {
  const recent = Number(Platform.Version) >= CONFIRM_FROM;
  const type = {
    selection: Droid.Clock_Tick,
    light: Droid.Context_Click,
    medium: Droid.Virtual_Key,
    soft: Droid.Keyboard_Tap,
    rigid: Droid.Virtual_Key,
    success: recent ? Droid.Confirm : Droid.Virtual_Key,
    warning: Droid.Long_Press,
    error: recent ? Droid.Reject : Droid.Long_Press,
  }[kind];
  return Haptics.performAndroidHapticsAsync(type);
}

/** iPhone: the kinds map one to one. iOS follows the phone's own System Haptics setting. */
function ios(kind: HapticKind): Promise<void> {
  switch (kind) {
    case "selection": return Haptics.selectionAsync();
    case "success": return Haptics.notificationAsync(Notice.Success);
    case "warning": return Haptics.notificationAsync(Notice.Warning);
    case "error": return Haptics.notificationAsync(Notice.Error);
    case "light": return Haptics.impactAsync(Impact.Light);
    case "medium": return Haptics.impactAsync(Impact.Medium);
    case "soft": return Haptics.impactAsync(Impact.Soft);
    case "rigid": return Haptics.impactAsync(Impact.Rigid);
  }
}

/** What the kit's `useHaptics()` plays (design/MOTION.md, Haptics). A phone with no motor just stays quiet. */
export const playHaptic: HapticsEngine = (kind) => {
  void (Platform.OS === "android" ? android(kind) : ios(kind)).catch(() => undefined);
};
