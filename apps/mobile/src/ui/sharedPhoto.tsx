/**
 * The shared-photo move (M6-02): a card's photo grows into the photo at the top of its page, and shrinks back on the way
 * out. Wrap the photo on both sides with the same `kind` and `id`; the page push does the rest.
 *
 *   card:  <SharedPhoto kind="place" id={place.id}><Photo ... /></SharedPhoto>
 *   page:  <SharedPhoto kind="place" id={placeId}><Photo ... /></SharedPhoto>
 *
 * - One photo per thing on a page: if a place is in two rows, only one of them can move. Give the others no wrapper.
 * - The page has to draw its photo at once (from what the card knows), or there is nothing to grow into.
 * - Reduce Motion and the web build: no move, the wrapper is a plain box.
 * It needs Reanimated's build-time switch ENABLE_SHARED_ELEMENT_TRANSITIONS (package.json, "reanimated"), so a new app build.
 */
import { MOTION, useReducedMotion } from "@tonightly/ui-native/v2";
import type { ReactNode } from "react";
import { Platform, type StyleProp, type ViewStyle } from "react-native";
import Animated, { SharedTransition } from "react-native-reanimated";

export type SharedKind = "place" | "event" | "thing";

/**
 * Where the photo moves. If it looks broken on Android phones, set `android` to false: its place, event and thing pages
 * then fade in instead (RootLayout reads this).
 */
export const SHARED_PHOTO: Readonly<Record<string, boolean>> = { ios: true, android: true };
export const sharedPhotoOn = (): boolean => SHARED_PHOTO[Platform.OS] === true;

export const photoTag = (kind: SharedKind, id: string): string => `photo-${kind}-${id}`;

const { damping, stiffness, mass } = MOTION.spring.gentle;
const grow = SharedTransition.springify().damping(damping).stiffness(stiffness).mass(mass);

export function SharedPhoto({ kind, id, children, style }: { kind: SharedKind; id: string; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const moves = !useReducedMotion() && sharedPhotoOn();
  return <Animated.View style={style} {...(moves ? { sharedTransitionTag: photoTag(kind, id), sharedTransitionStyle: grow } : null)}>{children}</Animated.View>;
}
