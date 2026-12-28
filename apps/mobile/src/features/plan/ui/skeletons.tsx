/**
 * Loading shapes for the plan screens (M9-04), each about the size of what lands, so nothing moves when it
 * does. Still, never a shimmer. Each is one spoken "Loading …" for screen readers.
 */
import { Skeleton, tokens } from "@tonightly/ui-native/v2";
import type { ReactNode } from "react";
import { View } from "react-native";

const LINE = 4;
const each = (n: number) => Array.from({ length: n }, (_, i) => i);

function Busy({ label, testID, gap, children }: { label: string; testID: string; gap?: number; children: ReactNode }) {
  return <View accessible role="progressbar" aria-label={label} aria-busy testID={testID} style={{ gap }}>{children}</View>;
}

/** A line of text, in a box as tall as the line it stands for. */
export function LineSkeleton({ width, height = 14, box = 20 }: { width: number | `${number}%`; height?: number; box?: number }) {
  return <View style={{ height: box, justifyContent: "center" }}><Skeleton width={width} height={height} radius={LINE} /></View>;
}

/** Rows with a picture or a face and two lines: search results, people, crews. */
export function RowsSkeleton({ label = "Loading", testID = "rows-skeleton", rows = 3, lead = 48, round = false }: { label?: string; testID?: string; rows?: number; lead?: number; round?: boolean }) {
  return (
    <Busy label={label} testID={testID}>
      {each(rows).map((i) => (
        <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: Math.max(52, lead + 16) }}>
          {lead ? <Skeleton width={lead} height={lead} radius={round ? lead / 2 : tokens.radius.md} /> : null}
          <View style={{ flex: 1 }}>
            <LineSkeleton width={i % 2 ? "55%" : "70%"} />
            <LineSkeleton width={i % 2 ? "35%" : "45%"} height={12} box={18} />
          </View>
        </View>
      ))}
    </Busy>
  );
}

/** The Plans list: cards with a badge, a title and a line. */
export function PlanCardsSkeleton({ cards = 3 }: { cards?: number }) {
  return (
    <Busy label="Loading your plans" testID="plans-skeleton" gap={12}>
      <View style={{ marginTop: 22 }}><LineSkeleton width={90} height={12} box={16} /></View>
      {each(cards).map((i) => <Skeleton key={i} height={112} radius={tokens.radius.lg} />)}
    </Busy>
  );
}

/** A plan screen under its header: the steps, a heading, a card and two rows. */
export function PlanSkeleton() {
  return (
    <Busy label="Loading" testID="plan-skeleton" gap={14}>
      <Skeleton height={6} radius={3} />
      <LineSkeleton width="60%" height={20} box={28} />
      <Skeleton height={96} radius={tokens.radius.lg} />
      <Skeleton height={64} radius={tokens.radius.lg} />
      <Skeleton height={64} radius={tokens.radius.lg} />
    </Busy>
  );
}

/** The booking's summary card and the lines under it. */
export function BookingSkeleton({ label = "Loading the booking" }: { label?: string }) {
  return (
    <Busy label={label} testID="booking-skeleton" gap={12}>
      <Skeleton height={78} radius={tokens.radius.lg} />
      <Skeleton height={180} radius={tokens.radius.lg} />
      <Skeleton height={52} radius={tokens.radius.md} />
    </Busy>
  );
}

/** A short form: each label over its box, then the button. */
export function FieldsSkeleton({ label = "Loading", testID = "form-skeleton", fields = 3 }: { label?: string; testID?: string; fields?: number }) {
  return (
    <Busy label={label} testID={testID} gap={16}>
      {each(fields).map((i) => (
        <View key={i} style={{ gap: 6 }}>
          <LineSkeleton width={i % 2 ? 72 : 110} />
          <Skeleton height={52} radius={tokens.radius.md} />
        </View>
      ))}
      <Skeleton height={52} radius={tokens.radius.pill} />
    </Busy>
  );
}

/** Two chat bubbles. */
export function ChatSkeleton() {
  return (
    <Busy label="Loading the chat" testID="chat-skeleton" gap={10}>
      <Skeleton width="65%" height={44} radius={14} />
      <Skeleton width="45%" height={44} radius={14} />
    </Busy>
  );
}
