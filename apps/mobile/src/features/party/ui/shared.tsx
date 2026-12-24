/**
 * The party title moves from its row to its page and back (M6-07), with the same rules as the shared
 * photo: not under Reduce Motion, not in the web build. The page has to draw the title at once, so
 * the tapped row is kept in memory until the page has its own answer.
 */
import type { ReactNode } from "react";
import { View } from "react-native";
import Animated, { SharedTransition } from "react-native-reanimated";
import { IconButton, Text } from "@tonightly/ui-native";
import { MOTION, useReducedMotion } from "@tonightly/ui-native/v2";
import { forgetWithPerson } from "@/src/shell/personMemory";
import { sharedPhotoOn } from "@/src/ui/sharedPhoto";
import type { MyParty } from "../logic/party";

export const titleTag = (planId: string): string => `title-party-${planId}`;

const { damping, stiffness, mass } = MOTION.spring.gentle;
const move = SharedTransition.springify().damping(damping).stiffness(stiffness).mass(mass);

export function SharedTitle({ planId, children }: { planId: string; children: ReactNode }) {
  const moves = !useReducedMotion() && sharedPhotoOn();
  return <Animated.View style={{ alignSelf: "flex-start", maxWidth: "100%" }} {...(moves ? { sharedTransitionTag: titleTag(planId), sharedTransitionStyle: move } : null)}>{children}</Animated.View>;
}

/** The row last tapped, for the account that tapped it. In memory only. */
let tapped: { by: string | null; row: MyParty } | null = null;
forgetWithPerson(() => { tapped = null; });
export const rememberRow = (by: string | null, row: MyParty): void => { tapped = { by, row }; };
export const tappedRow = (by: string | null, planId: string | null): MyParty | null => (tapped && tapped.by === by && tapped.row.planId === planId ? tapped.row : null);

/** The plan header (plan/ui/parts `PlanHeader`), with a title that can move. */
export function PartyHeader({ planId, title, sub, onBack }: { planId: string | null; title: string; sub?: string | null; onBack: () => void }) {
  const words = <Text variant="title-3" heading truncate>{title}</Text>;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 48, marginBottom: 8 }}>
      <IconButton icon="caret-left" label="Back" onPress={onBack} />
      <View style={{ flex: 1 }}>
        {planId ? <SharedTitle planId={planId}>{words}</SharedTitle> : words}
        {sub ? <Text variant="caption" color="muted" truncate>{sub}</Text> : null}
      </View>
    </View>
  );
}
