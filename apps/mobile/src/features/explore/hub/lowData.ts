import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { useShell } from "@/src/shell/Shell";

/**
 * Low-data mode (A18). Settings (B17) writes this key; the hub reads it. In low-data mode the
 * lists draw small icon tiles instead of illustrations and no remote image is ever loaded (the
 * hub has no photos yet; when they arrive they load only on the place page, on tap).
 */
export const LOW_DATA_KEY = "tonightly.settings.low-data";

export function useLowData(): boolean {
  const { kv } = useShell();
  const [on, setOn] = useState(false);
  // Tabs stay mounted: read it again whenever the screen comes back into view (Settings may have changed it).
  useFocusEffect(useCallback(() => {
    let live = true;
    kv.get(LOW_DATA_KEY).then((v) => live && setOn(v === "1"), () => undefined);
    return () => void (live = false);
  }, [kv]));
  return on;
}
