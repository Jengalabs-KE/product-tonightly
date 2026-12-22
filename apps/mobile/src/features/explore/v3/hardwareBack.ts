// Android's back button inside the v3 Explore (pb3d): while Explore is on a page below its home, Back goes up one step
// the way the on-screen Back does; at the home it is left to the app (it leaves the tab as it always did).
// Only while Explore is the screen in front: the place page and Settings sit on top of this tab and must get their own Back.
import { useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { BackHandler } from "react-native";

/** `handle` returns true when Explore took the press, false to let the app have it. */
export function useHardwareBack(handle: () => boolean): void {
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener("hardwareBackPress", handle);
      return () => sub.remove();
    }, [handle]),
  );
}
