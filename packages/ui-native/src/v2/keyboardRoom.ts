import { useCallback, useEffect, useState } from "react";
import { Keyboard, Platform, type LayoutChangeEvent } from "react-native";

/** How much of a view `height` tall, whose top is the top of the window, sits under a keyboard that begins at `top`. */
export const roomFor = (height: number, top: number | null): number => (top === null || !height ? 0 : Math.max(height - top, 0));

/**
 * The room a full-window view must leave at its bottom while Android's keyboard is up. The app draws to the edges of the
 * screen, and then Android no longer makes the window smaller for the keyboard. Where it still does, the view is already
 * short enough and the room is 0, so it never counts twice. Always 0 on iOS (`Screen` lifts itself there) and on the web.
 *
 * Give `onLayout` to the view whose top is the top of the window, and the room to it as bottom padding.
 */
export function useKeyboardRoom(): { room: number; onLayout: (e: LayoutChangeEvent) => void } {
  const [height, setHeight] = useState(0);
  // A sheet can open while the keyboard is still up: it hears no "shown" for that one.
  const [top, setTop] = useState<number | null>(() => (Platform.OS === "android" && Keyboard.isVisible() ? Keyboard.metrics()?.screenY ?? null : null));
  useEffect(() => {
    if (Platform.OS !== "android") return undefined;
    // Android says it again when the keyboard's height changes (emoji, suggestions).
    const show = Keyboard.addListener("keyboardDidShow", (e) => setTop(e.endCoordinates.screenY));
    const hide = Keyboard.addListener("keyboardDidHide", () => setTop(null));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  const onLayout = useCallback((e: LayoutChangeEvent) => setHeight(e.nativeEvent.layout.height), []);
  return { room: roomFor(height, top), onLayout };
}
