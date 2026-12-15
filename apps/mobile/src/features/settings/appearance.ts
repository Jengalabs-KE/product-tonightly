/**
 * Appearance (pb6, prototype v3 `me-theme`): the theme choice (System, Light or Dark) and the Reduce motion switch.
 * Both live on this phone only; they need no server. System follows the phone's own light or dark setting; Light and
 * Dark override it. Reduce motion off means "follow the phone"; on stops the kit's motion everywhere.
 * Same pattern as `./lowData`: one key each, read once per app start.
 */
import { useEffect, useSyncExternalStore } from "react";
import { kv as defaultKv, type Kv } from "@/src/shell/kv";

export type ThemeChoice = "system" | "light" | "dark";
export const THEME_CHOICES: ThemeChoice[] = ["system", "light", "dark"];

export const THEME_KEY = "tonightly.theme";
export const REDUCE_MOTION_KEY = "tonightly.reduce-motion";

let theme: ThemeChoice = "system";
let reduce = false;
let loaded = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

const asChoice = (v: string | null): ThemeChoice => (v === "light" || v === "dark" ? v : "system");

/** Reads both saved values once per app start. */
export async function loadAppearance(store: Kv = defaultKv): Promise<void> {
  const [t, r] = await Promise.all([store.get(THEME_KEY).catch(() => null), store.get(REDUCE_MOTION_KEY).catch(() => null)]);
  if (loaded) return;
  loaded = true;
  theme = asChoice(t);
  reduce = r === "1";
  emit();
}

export async function setThemeChoice(choice: ThemeChoice, store: Kv = defaultKv): Promise<void> {
  loaded = true;
  theme = choice;
  emit();
  await (choice === "system" ? store.remove(THEME_KEY) : store.set(THEME_KEY, choice)).catch(() => undefined);
}

export async function setReduceMotion(on: boolean, store: Kv = defaultKv): Promise<void> {
  loaded = true;
  reduce = on;
  emit();
  await (on ? store.set(REDUCE_MOTION_KEY, "1") : store.remove(REDUCE_MOTION_KEY)).catch(() => undefined);
}

export const themeChoice = (): ThemeChoice => theme;
export const reduceMotionOn = (): boolean => reduce;

/** The theme to draw: System takes the phone's own setting (light when the phone does not say). */
export function resolveTheme(choice: ThemeChoice, phone: "light" | "dark" | null | undefined): "light" | "dark" {
  return choice === "system" ? (phone === "dark" ? "dark" : "light") : choice;
}

/** Motion stops when the in-app switch is on, or when the phone asks for less motion. */
export const motionReduced = (switchOn: boolean, phone: boolean): boolean => switchOn || phone;

function useStore<T>(read: () => T): T {
  useEffect(() => {
    if (!loaded) void loadAppearance();
  }, []);
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    read,
    read,
  );
}

export const useThemeChoice = (): ThemeChoice => useStore(themeChoice);
export const useReduceMotionSwitch = (): boolean => useStore(reduceMotionOn);

/** Tests: back to System, motion following the phone, and not loaded. */
export function resetAppearance(): void {
  theme = "system";
  reduce = false;
  loaded = false;
  emit();
}
