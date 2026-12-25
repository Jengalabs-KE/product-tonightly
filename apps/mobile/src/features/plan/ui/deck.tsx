/** The Huddle's swipe deck extras (M7-04): the card waiting behind, and the moment everyone picks one place. */
import { Illustration, Notice, Text, useTheme } from "@tonightly/ui-native";
import { useHaptics } from "@tonightly/ui-native/v2";
import { useEffect, useRef } from "react";
import { View } from "react-native";
import { Appear } from "@/src/ui/motion";
import { artFor } from "../logic/huddle";
import type { Pitch } from "../logic/types";
import { liveOnWeb, say } from "./say";

/** How far the next card shows above the one in hand. */
export const PEEK = 30;

/** The top of the next card, sticking out behind the one in hand. Draw it before the card, so it sits behind. Only for the eye: a screen reader meets that card when its turn comes. */
export function NextCard({ p }: { p: Pitch }) {
  const c = useTheme().colors;
  const art = artFor(p.target?.category, p.id);
  return (
    <View testID="next-card" aria-hidden style={{ position: "absolute", top: 0, left: 14, right: 14, height: 72, borderRadius: 20, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface, paddingHorizontal: 14, paddingTop: 6, flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
      <Illustration kind={art.kind} variant={art.variant} style={{ width: 20, height: 20, borderRadius: 6 }} />
      <Text variant="caption" color="muted" truncate style={{ flex: 1 }}>{`Next: ${p.target?.name ?? "No longer listed"}`}</Text>
    </View>
  );
}

/** The same words here and on the result page. */
export const everyoneWhoVoted = (name: string) => `Everyone who voted is in for ${name}.`;

/**
 * "Everyone who voted is in for X.": all the totals can prove, as they don't say who has not voted. One success haptic when it becomes true in front of the person; none when it was
 * already true as the totals arrived. `agreed`: the pitch, null for none, undefined while we don't know.
 */
export function EveryoneIn({ agreed, name }: { agreed: string | null | undefined; name: string }) {
  const play = useHaptics();
  const line = everyoneWhoVoted(name);
  const last = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (agreed === undefined) return;
    if (last.current !== undefined && agreed && last.current !== agreed) {
      play("success");
      say(line);
    }
    last.current = agreed;
  }, [agreed, play, line]);
  if (!agreed) return null;
  return <Appear testID="everyone-in"><View aria-live={liveOnWeb()}><Notice tone="success" icon="check-circle">{line}</Notice></View></Appear>;
}
