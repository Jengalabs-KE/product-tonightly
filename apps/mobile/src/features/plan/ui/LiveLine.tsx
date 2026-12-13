/**
 * The live line on the Plan screens (pb7): one quiet line that says whether what you see is moving.
 * It reads usePlan's own state: Realtime joined (live), polling (every 15 seconds), offline, or a
 * refresh that failed. Words follow prototype v3 (today-offline, vote-offline): say when the copy
 * on screen is from, and never claim something was sent when it waits.
 */
import { Icon, Text, useTheme } from "@tonightly/ui-native";
import { Pressable, View } from "react-native";
import { clockLabel } from "@/src/shell/savedAt";
import type { UsePlan } from "../data/usePlan";

export type LiveKind = "live" | "polling" | "offline" | "stale";

export interface LiveLineState {
  kind: LiveKind;
  text: string;
  /** Show "Try again" (a refresh now). */
  retry: boolean;
}

/** What the live line says. `at` is when the copy on screen was loaded. */
export function liveLine(s: { live: boolean; offline: boolean; stale: boolean; at: number | null; pollSeconds?: number }): LiveLineState {
  const from = s.at ? clockLabel(new Date(s.at)) : null;
  if (s.offline) {
    return { kind: "offline", text: from ? `You're offline. Showing the plan from ${from}.` : "You're offline. Showing the last copy of the plan.", retry: false };
  }
  if (s.stale) {
    return { kind: "stale", text: from ? `This didn't update. Showing the plan from ${from}.` : "This didn't update. Showing what we had.", retry: true };
  }
  if (s.live) return { kind: "live", text: "Live. Votes and changes show as they happen.", retry: false };
  const every = s.pollSeconds ?? 15;
  return { kind: "polling", text: from ? `Updated ${from}. Checks again every ${every} seconds.` : `Checks for changes every ${every} seconds.`, retry: false };
}

export function LiveLine({ q }: { q: UsePlan }) {
  const c = useTheme().colors;
  const s = liveLine({ live: q.live, offline: q.offline, stale: q.stale, at: q.data?.at ?? null });
  const dot = s.kind === "live" ? c.success : s.kind === "stale" ? c.warning : c["text-muted"];
  return (
    <View testID="plan-live-line" role="status" aria-live="polite" style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 28 }}>
      {s.kind === "offline" ? <Icon name="wifi-slash" size={14} color={c["text-muted"]} /> : <View aria-hidden testID={`plan-live-${s.kind}`} style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: dot }} />}
      <Text variant="caption" color="muted" style={{ flex: 1 }}>{s.text}</Text>
      {s.retry ? (
        <Pressable role="button" aria-label="Try again" onPress={() => void q.refresh()} testID="plan-live-retry" style={{ minHeight: 44, minWidth: 44, alignItems: "center", justifyContent: "center", paddingHorizontal: 8 }}>
          <Text variant="caption" weight={600} color="primary">Try again</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
