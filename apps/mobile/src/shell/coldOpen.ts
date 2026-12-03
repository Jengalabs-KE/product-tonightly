import { themeColors } from "@tonightly/ui-native/v2";
import * as SplashScreen from "expo-splash-screen";
import { useEffect, useRef } from "react";
import { Platform } from "react-native";
import { MOTION } from "./frame";

/*
 * Cold open (FIX-SPEC pdes03): the native splash holds until the first screen is ready, then cross-fades to it in
 * 180 ms. No white frame and no fixed hold: nothing here waits on a timer, only on the app being ready, and a load
 * that failed still counts as done, so the splash never sticks.
 */

export type ColdOpen = {
  /** Fonts: loaded, or failed (the app then draws in the system font). */
  fonts: "loading" | "loaded" | "failed";
  /** The shell's services: booting, ready, or failed (the app then shows its error screen). */
  shell: "booting" | "ready" | "failed";
};

/** True once there is a first screen to show: fonts and services are each done, whether they worked or not. */
export function splashCanHide(s: ColdOpen): boolean {
  return s.fonts !== "loading" && s.shell !== "booting";
}

let hidden = false;

/**
 * Web: paints the page colour (`bg`, light or dark from the system setting) as the bundle's first act, so nothing
 * white shows while fonts and services load. The first byte's colour comes from the page template (`app/+html.tsx`,
 * used when the web build's output is "static"; see the hand-over for the "single" output).
 */
export function paintWebPage(doc: { documentElement: { style: { backgroundColor: string } }; body?: { style: { backgroundColor: string } } | null } | undefined, dark: boolean): void {
  if (!doc) return;
  const bg = themeColors[dark ? "dark" : "light"].bg;
  doc.documentElement.style.backgroundColor = bg;
  if (doc.body) doc.body.style.backgroundColor = bg;
}

/** Keeps the splash up from the first line of the app. */
export function holdSplash(): void {
  hidden = false;
  if (Platform.OS === "web" && typeof document !== "undefined") {
    const dark = typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: dark)").matches;
    paintWebPage(document, dark);
  }
  SplashScreen.preventAutoHideAsync().catch(() => undefined);
  try {
    // The fade, and its length, on the phones that support it (iOS); elsewhere the hide is a plain cut to a ready screen.
    SplashScreen.setOptions?.({ duration: MOTION.state, fade: true });
  } catch {
    // not available (web, tests)
  }
}

/** Hides the splash once, on the frame after `ready` turns true, so the first screen has drawn under it. */
export function useHideSplash(ready: boolean): void {
  const asked = useRef(false);
  useEffect(() => {
    if (!ready || asked.current || hidden) return undefined;
    asked.current = true;
    const raf = typeof requestAnimationFrame === "function" ? requestAnimationFrame : (fn: () => void) => (fn(), 0);
    raf(() => {
      hidden = true;
      SplashScreen.hideAsync().catch(() => undefined);
    });
    return undefined;
  }, [ready]);
}
