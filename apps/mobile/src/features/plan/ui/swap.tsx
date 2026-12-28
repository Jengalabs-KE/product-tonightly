import { useState, type ReactNode } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import { Appear } from "@/src/ui/motion";

/**
 * A block that changes with the plan's state (M6-06): when `k` changes, the new block fades in and settles.
 * The first block is simply there, unless `entering` says it has just arrived. Reduce Motion: a fade, no move.
 */
export function Swap({ k, children, entering = false, rise, style }: { k: string; children: ReactNode; entering?: boolean; rise?: number; style?: StyleProp<ViewStyle> }) {
  const [seen, setSeen] = useState({ first: k, changed: false });
  if (!seen.changed && k !== seen.first) setSeen({ first: seen.first, changed: true });
  if (!entering && !seen.changed && k === seen.first) return <View key={k} style={style}>{children}</View>;
  return <Appear key={k} testID="swapped" rise={rise} style={style}>{children}</Appear>;
}
