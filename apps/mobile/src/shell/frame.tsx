import { createContext, useContext, type ReactNode } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/*
 * The frame's shared numbers: motion times and the room the floating tab bar takes.
 * The kit's motion tokens land with pdes01; until then these are named here, never written as bare numbers.
 */

/** Motion (FIX-SPEC system rules): a press, a state change, a movement, and the Reduce Motion fade. */
export const MOTION = { press: 120, state: 180, move: 240, reducedFade: 150 } as const;

/** The kit TabBar's own height (packages/ui-native/src/v2/structure.tsx). */
export const TAB_BAR_HEIGHT = 64;
/** The kit TabBar keeps at least this much under itself when the phone has no home indicator. */
export const TAB_BAR_MIN_GAP = 25;
/** Clear space between the last row of a page and the top of the bar. */
export const TAB_BAR_CLEARANCE = 16;

/**
 * Bottom inset for a scroll view on a tab: the bar's height, the safe area under it (the bar's own gap, which is the
 * home indicator or its 25-point floor) and 16. Content scrolls under the bar and never rests under it.
 */
export function tabBarInset(safeBottom: number): number {
  return TAB_BAR_HEIGHT + Math.max(safeBottom, TAB_BAR_MIN_GAP) + TAB_BAR_CLEARANCE;
}

const OnTab = createContext(false);

/** Marks everything under it as drawn on a tab, under the floating tab bar (TabsLayout sets it). */
export function OnTabProvider({ children }: { children: ReactNode }) {
  return <OnTab.Provider value>{children}</OnTab.Provider>;
}

/** True on one of the five tabs; false on screens pushed over them. */
export function useOnTab(): boolean {
  return useContext(OnTab);
}

/**
 * The bottom inset a scroll view needs so its last row clears the floating tab bar; 0 off a tab. `Screen` applies it
 * itself. Screens in `features/**` that draw their own ScrollView add it to `contentContainerStyle.paddingBottom`.
 */
export function useTabBarInset(): number {
  const onTab = useOnTab();
  const insets = useSafeAreaInsets();
  return onTab ? tabBarInset(insets.bottom) : 0;
}
