import { createContext, useCallback, useContext, type ReactNode } from "react";

/**
 * Haptic feedback kinds the kit uses. They map one to one onto expo-haptics:
 * selection -> selectionAsync(); light / medium / soft / rigid -> impactAsync(Light / Medium / Soft / Rigid);
 * success / warning / error -> notificationAsync(Success / Warning / Error).
 */
export type HapticKind = "selection" | "light" | "medium" | "soft" | "rigid" | "success" | "warning" | "error";
export type HapticsEngine = (kind: HapticKind) => void;

/** Where the kit plays haptics:
 * - tab bar: selection when the tab changes;
 * - sheet: light when it opens;
 * - buttons: whatever their `haptic` prop says (the plan card's main button uses medium);
 * - play (decision 43): reaction light, Stamp success, streak rigid, drop medium, XP fill soft, rank up light;
 *   passive updates (live counts, the new-from-friends pill) never buzz;
 * - section "See all" and cards: none (taps that only navigate stay quiet, as in iOS).
 */
const Ctx = createContext<HapticsEngine | null>(null);

/**
 * Give the kit a haptics engine. The kit adds no dependency of its own: the app passes one, e.g.
 * `<HapticsProvider engine={(k) => k === "selection" ? Haptics.selectionAsync() : ...}>` with expo-haptics.
 * Without a provider (web, tests) haptics are a no-op.
 */
export function HapticsProvider({ engine, children }: { engine: HapticsEngine; children: ReactNode }) {
  return <Ctx.Provider value={engine}>{children}</Ctx.Provider>;
}

export function useHaptics(): HapticsEngine {
  const engine = useContext(Ctx);
  return useCallback((kind: HapticKind) => {
    try {
      engine?.(kind);
    } catch {
      // A failed haptic must never break a tap.
    }
  }, [engine]);
}
