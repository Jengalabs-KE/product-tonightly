/**
 * No tap may fall on a button that was not there when the finger set out. Whenever what is drawn here changes
 * (`what`), or grows or shrinks, it takes no tap for a moment. It stays in sight and can be read all the while.
 * Never put the emergency numbers inside: they do not move, and they always answer.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";

/** Longer than a tap that was already on its way, and the second tap of a double one. */
export const SETTLE_MS = 600;

export function Settle({ what, children, style, testID, first = true }: { what: string; /** False: only a change of `what` counts, not the first drawing or a new height. */ first?: boolean; children: ReactNode; style?: StyleProp<ViewStyle>; testID?: string }) {
  const [seen, setSeen] = useState(what);
  // Counts the changes; `calm` is the last one that has had its moment.
  const [n, setN] = useState(1);
  const [calm, setCalm] = useState(first ? 0 : 1);
  const height = useRef<number | null>(null);
  if (seen !== what) {
    setSeen(what);
    setN(n + 1);
  }
  useEffect(() => {
    const id = setTimeout(() => setCalm(n), SETTLE_MS);
    return () => clearTimeout(id);
  }, [n]);
  return (
    <View testID={testID} style={style} pointerEvents={calm === n ? "auto" : "none"}
      onLayout={(e) => {
        const h = Math.round(e.nativeEvent.layout.height);
        if (first && height.current !== null && Math.abs(height.current - h) > 1) setN((x) => x + 1);
        height.current = h;
      }}>
      {children}
    </View>
  );
}
