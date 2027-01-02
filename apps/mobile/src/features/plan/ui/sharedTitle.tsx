/**
 * A plan's title moves from its row in Plans to its page and back (M6-06), with the same rules as the
 * shared photo: not under Reduce Motion, not in the web build. The page has to draw the title at once, so
 * the tapped row is kept in memory until the page has its own answer.
 */
import { MOTION, useReducedMotion } from "@tonightly/ui-native/v2";
import type { ReactNode } from "react";
import Animated, { SharedTransition } from "react-native-reanimated";
import { DEFAULT_TZ } from "../logic/time";
import { morningAfter } from "../../night/logic/stage";
import { forgetWithPerson } from "@/src/shell/personMemory";
import { sharedPhotoOn } from "@/src/ui/sharedPhoto";

export const planTitleTag = (planId: string): string => `title-plan-${planId}`;

const { damping, stiffness, mass } = MOTION.spring.gentle;
const move = SharedTransition.springify().damping(damping).stiffness(stiffness).mass(mass);

export function SharedTitle({ planId, children }: { planId: string; children: ReactNode }) {
  const moves = !useReducedMotion() && sharedPhotoOn();
  return <Animated.View style={{ alignSelf: "flex-start", maxWidth: "100%" }} {...(moves ? { sharedTransitionTag: planTitleTag(planId), sharedTransitionStyle: move } : null)}>{children}</Animated.View>;
}

/** What the tapped row already knew, for the account that tapped it. In memory only. */
type Known = { planId: string; title: string; sub: string | null; /** Its night was on, by what the list knew. */ on?: boolean; /** The 6am after the tap: from then on that says nothing any more. */ until?: number };
let tapped: { by: string | null; row: Known } | null = null;
forgetWithPerson(() => { tapped = null; });
export const rememberPlanRow = (by: string | null, row: Known): void => { tapped = { by, row: { ...row, until: morningAfter(Date.now(), DEFAULT_TZ).morning } }; };
export const tappedPlanRow = (by: string | null, planId: string): Known | null => (tapped && tapped.by === by && tapped.row.planId === planId ? tapped.row : null);
