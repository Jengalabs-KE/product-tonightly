/**
 * No tap may fall on a button that was not there when the finger set out. Whenever what is drawn here changes
 * (`what`), or grows or shrinks, it takes no tap for a moment. It stays in sight and can be read all the while.
 * Never put the emergency numbers inside: they answer from the first drawing on.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";

/** Longer than a tap that was already on its way, and the second tap of a double one. */
export const SETTLE_MS = 600;
/** For a button that tells the crew something: it takes no press in the second after it appeared, or moved. As on the website. */
export const TELLS_MS = 1000;

export function Settle({ what, children, style, testID, first = true, ms = SETTLE_MS }: { what: string; /** How long it takes no tap. */ ms?: number; /** False: only a change of `what` counts, not the first drawing or a new height. */ first?: boolean; children: ReactNode; style?: StyleProp<ViewStyle>; testID?: string }) {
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
    const id = setTimeout(() => setCalm(n), ms);
    return () => clearTimeout(id);
  }, [n, ms]);
  return (
    <View testID={testID} style={style} pointerEvents={calm === n ? undefined : "none"}
      onLayout={(e) => {
        const h = Math.round(e.nativeEvent.layout.height);
        if (first && height.current !== null && Math.abs(height.current - h) > 1) setN((x) => x + 1);
        height.current = h;
      }}>
      {children}
    </View>
  );
}
