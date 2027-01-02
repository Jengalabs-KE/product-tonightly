/**
 * Loading shapes for the plan screens (M9-04), each about the size of what lands, so nothing moves when it
 * does. Still, never a shimmer. Each is one spoken "Loading …" for screen readers.
 */
import { Skeleton, tokens } from "@tonightly/ui-native/v2";
import type { ReactNode } from "react";
import { View } from "react-native";

const LINE = 4;
/** A plan in the list: 12 above and below, a title line and a small one. */
const PLAN_ROW = 70;
const each = (n: number) => Array.from({ length: n }, (_, i) => i);

function Busy({ label, testID, gap, children }: { label: string; testID: string; gap?: number; children: ReactNode }) {
  return <View accessible role="progressbar" aria-label={label} aria-busy testID={testID} style={{ gap }}>{children}</View>;
}

/** The name of a section, where `SectionLabel` will be. */
function SectionLine() {
  return <View style={{ marginTop: 22, marginBottom: 10 }}><LineSkeleton width={100} height={12} box={18} /></View>;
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

/** The Plans list: a section name, then two-line rows with one tag, as tall as `PlanRow`. */
export function PlanCardsSkeleton({ cards = 3 }: { cards?: number }) {
  return (
    <Busy label="Loading your plans" testID="plans-skeleton" gap={12}>
      <View style={{ marginTop: 22, marginBottom: -2 }}><LineSkeleton width={80} height={12} box={18} /></View>
      {each(cards).map((i) => <Skeleton key={i} height={PLAN_ROW} radius={tokens.radius.lg} />)}
    </Busy>
  );
}

/** The plan's page under its header (F20): the steps, the time question and its three answers, who is coming, your needs, the chat. */
export function PlanSkeleton() {
  return (
    <Busy label="Loading" testID="plan-skeleton">
      <View style={{ flexDirection: "row", gap: 6 }}>
        {each(5).map((i) => <View key={i} style={{ flex: 1, gap: 6 }}><Skeleton height={6} radius={3} /><LineSkeleton width="70%" height={10} box={16} /></View>)}
      </View>
      <View style={{ marginTop: 18 }}><LineSkeleton width="90%" height={18} box={24} /><LineSkeleton width="45%" height={18} box={24} /></View>
      <View style={{ marginTop: 12, gap: 8 }}>
        <Skeleton height={52} radius={26} />
        <View style={{ flexDirection: "row", gap: 8 }}>{each(2).map((i) => <View key={i} style={{ flex: 1 }}><Skeleton height={44} radius={22} /></View>)}</View>
      </View>
      <SectionLine />
      <Skeleton height={66} radius={tokens.radius.lg} />
      <SectionLine />
      <Skeleton height={52} radius={tokens.radius.md} />
      <SectionLine />
      <Skeleton width="65%" height={44} radius={14} />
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

/** The vote (F20): one card for each place, with its picture, its lines and the three answers. */
export function VoteSkeleton() {
  return (
    <Busy label="Loading the vote" testID="vote-skeleton" gap={12}>
      <LineSkeleton width="55%" height={12} box={18} />
      {each(3).map((i) => (
        <View key={i} style={{ padding: 12, gap: 12 }}>
          <View style={{ flexDirection: "row", gap: 12 }}>
            <Skeleton width={64} height={64} radius={14} />
            <View style={{ flex: 1 }}><LineSkeleton width="70%" /><LineSkeleton width="50%" height={12} box={18} /><LineSkeleton width="60%" height={12} box={18} /></View>
          </View>
          <View style={{ flexDirection: "row", gap: 8 }}>{each(3).map((k) => <View key={k} style={{ flex: 1 }}><Skeleton height={44} radius={22} /></View>)}</View>
        </View>
      ))}
    </Busy>
  );
}

/** The result under its Close button (F20), on the night's own dark: the mark, the two lines, the card. Boxes of see-through white: the grey ones are for the page's colour. */
export function ResultSkeleton() {
  const box = (width: number | `${number}%`, height: number, radius: number) => <View style={{ width, height, borderRadius: radius, backgroundColor: "#FFFFFF1F" }} />;
  return (
    <Busy label="Loading the result" testID="result-skeleton">
      <View style={{ alignItems: "center", gap: 10, marginTop: 4 }}>
        {box(150, 150, 75)}
        {box(140, 14, LINE)}
        {box(200, 44, 10)}
      </View>
      <View style={{ marginTop: 20 }}>{box("100%", 300, tokens.radius.lg)}</View>
      <View style={{ marginTop: 16 }}>{box("100%", 52, 26)}</View>
    </Busy>
  );
}
