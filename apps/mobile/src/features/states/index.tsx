/**
 * One set of empty, loading, offline and error states for the five tabs (pb7; prototype v3 screens
 * today-empty, today-loading, today-offline, explore-offline, search-empty, plans-empty, takes-empty).
 *
 * Screen level on purpose: it draws with kit v2 parts as they are today, so the kit rework (pb1)
 * can change how they look without touching these words or rules.
 *
 * The rules, the same on every tab:
 * - Loading: grey skeleton rows, never a bare spinner on a whole tab.
 * - Offline: say so, say when the list on screen is from, and say that nothing is sent for you.
 * - A failed load with an older list on screen: keep the list, one line above it, "Try again".
 * - A failed load with nothing to show: what happened, then "Try again".
 * - Empty: what the tab is for, and one way forward.
 */
import { EmptyState, ErrorState, LoadingState, Notice, type IconName } from "@tonightly/ui-native/v2";
import { View } from "react-native";
import { clockLabel } from "@/src/shell/savedAt";

export type TabKey = "today" | "explore" | "plans" | "activity" | "me";

export interface TabCopy {
  /** Read out while the tab loads. */
  loading: string;
  /** What the tab is called in a sentence ("your plans"). */
  what: string;
  empty: { title: string; body: string; action: string; icon: IconName };
}

/** The words for each tab's states, from prototype v3. */
export const TAB_COPY: Record<TabKey, TabCopy> = {
  today: {
    loading: "Loading Today",
    what: "these lists",
    empty: { title: "Quiet around here so far", body: "Not enough is going on in this area yet to call anything trending. Our picks still fill the space.", action: "Try another area", icon: "trend-up" },
  },
  explore: {
    loading: "Loading Explore",
    what: "this list",
    empty: { title: "No going-out places match", body: "Try fewer filters or another area.", action: "Clear filters", icon: "magnifying-glass" },
  },
  plans: {
    loading: "Loading your plans",
    what: "your plans",
    empty: { title: "Nothing planned. Yet.", body: "Start a plan, add friends, and decide together. Or just pick a place for yourself.", action: "Start a plan", icon: "moon-stars" },
  },
  activity: {
    loading: "Loading Activity",
    what: "your activity",
    empty: { title: "All quiet.", body: "Votes, plan updates and replies to your Takes show up here.", action: "Start a plan", icon: "bell" },
  },
  me: {
    loading: "Loading your profile",
    what: "your profile",
    empty: { title: "Your nights, in one place.", body: "Takes, saved places, crews and settings live here.", action: "Find a place", icon: "user-circle" },
  },
};

/** "from 8:12pm", or "" when we have no time. */
export function fromTime(at: Date | number | null | undefined): string {
  if (at === null || at === undefined) return "";
  return ` from ${clockLabel(typeof at === "number" ? new Date(at) : at)}`;
}

/** The offline line: what is on screen, from when, and that nothing goes out for you. */
export function offlineText(tab: TabKey, savedAt?: Date | number | null): string {
  const shown = savedAt === null || savedAt === undefined ? "" : ` Showing ${TAB_COPY[tab].what}${fromTime(savedAt)}.`;
  return `You're offline.${shown} Nothing is sent for you until you're back.`;
}

/** The line over a list we kept after a refresh failed. */
export function staleText(tab: TabKey, savedAt?: Date | number | null): string {
  const when = fromTime(savedAt);
  return when ? `This didn't update. Showing ${TAB_COPY[tab].what}${when}.` : "This didn't update. Showing what we had.";
}

export function TabLoading({ tab, label, rows = 3, testID }: { tab: TabKey; label?: string; rows?: number; testID?: string }) {
  return (
    <View testID={testID ?? `${tab}-loading`}>
      <LoadingState label={label ?? TAB_COPY[tab].loading} rows={rows} />
    </View>
  );
}

/**
 * A load that failed with nothing to show. Offline gets the offline words (never the kit's
 * "your vote is saved", which is not true off the Plan screens); anything else says what happened.
 */
export function TabError({ tab, message, offline, onRetry, testID }: { tab: TabKey; message?: string | null; offline?: boolean; onRetry?: () => void; testID?: string }) {
  return (
    <View testID={testID ?? `${tab}-error`}>
      {offline ? (
        <ErrorState kind="network" title="You're offline" body={`We can't reach the internet, so we can't load ${TAB_COPY[tab].what}. Nothing is sent for you until you're back.`}
          actions={onRetry ? ["Try again"] : []} onAction={onRetry ? () => onRetry() : undefined} />
      ) : (
        <ErrorState title="That didn't load" body={message?.trim() ? message : "That didn't work on our side. Try again in a moment."}
          actions={onRetry ? ["Try again"] : []} onAction={onRetry ? () => onRetry() : undefined} />
      )}
    </View>
  );
}

/** One line over a list we kept: offline, or a refresh that failed. The list stays below it. */
export function TabStale({ tab, offline, savedAt, onRetry, testID }: { tab: TabKey; offline?: boolean; savedAt?: Date | number | null; onRetry?: () => void; testID?: string }) {
  return (
    <View testID={testID ?? `${tab}-stale`}>
      <Notice tone={offline ? "plain" : "warning"} icon={offline ? "wifi-slash" : "clock"} action={onRetry ? "Try again" : undefined} onAction={onRetry}>
        {offline ? offlineText(tab, savedAt) : staleText(tab, savedAt)}
      </Notice>
    </View>
  );
}

/** A tab with nothing in it yet: what it is for, and one way forward. */
export function TabEmpty({ tab, title, body, action, onAction, testID }: { tab: TabKey; title?: string; body?: string; action?: string; onAction?: () => void; testID?: string }) {
  const e = TAB_COPY[tab].empty;
  return (
    <View testID={testID ?? `${tab}-empty`}>
      <EmptyState icon={e.icon} title={title ?? e.title} body={body ?? e.body} action={onAction ? action ?? e.action : undefined} onAction={onAction} />
    </View>
  );
}

export type TabStateKind = "loading" | "error" | "offline" | "empty" | "stale" | "ready";

/**
 * Which state a tab is in, from what it has. Data on screen always wins over an error: we keep the
 * list and say it is old (stale), rather than blanking the tab.
 */
export function tabState(s: { loading: boolean; hasData: boolean; empty: boolean; error: boolean; offline: boolean }): TabStateKind {
  if (s.hasData) {
    if (s.offline || s.error) return "stale";
    return s.empty ? "empty" : "ready";
  }
  if (s.offline && !s.loading) return "offline";
  if (s.loading) return "loading";
  if (s.error) return s.offline ? "offline" : "error";
  return "empty";
}
