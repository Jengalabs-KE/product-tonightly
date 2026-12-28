/** "Still sending…", once a change shown at the tap has had no answer from the server for about 3 seconds. */
import { Text } from "@tonightly/ui-native";
import { useEffect, useState } from "react";
import { liveOnWeb, say } from "./say";

const STILL_SENDING = "Still sending…";
const AFTER_MS = 3_000;

export function StillSending({ on }: { on: boolean }) {
  return on ? <Late /> : null;
}

/** Mounted at the tap and gone with the answer, so each wait counts from its own start. */
function Late() {
  const [late, setLate] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => {
      setLate(true);
      say(STILL_SENDING);
    }, AFTER_MS);
    return () => clearTimeout(t);
  }, []);
  return late ? <Text variant="caption" color="muted" testID="still-sending" aria-live={liveOnWeb()}>{STILL_SENDING}</Text> : null;
}
