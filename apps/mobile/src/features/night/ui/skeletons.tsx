/**
 * Loading shapes for the night's screens (M9-05), each about the size of what lands, so nothing
 * moves when it does. Still, never a shimmer. Each is one spoken "Loading …" for screen readers.
 */
import type { ReactNode } from "react";
import { View } from "react-native";
import { Photo, radius, Skeleton } from "@/src/ui";

const LINE = 4;

function Busy({ label, testID, children }: { label: string; testID: string; children: ReactNode }) {
  return <View accessible role="progressbar" aria-label={label} aria-busy testID={testID}>{children}</View>;
}

/** A small heading over a block. */
function Label() {
  return <View style={{ marginTop: 22, marginBottom: 10 }}><Skeleton width={120} height={12} radius={LINE} /></View>;
}

/** The plan card and the four tiles under it. */
export function NightCardSkeleton() {
  return (
    <Busy label="Loading" testID="night-skeleton">
      <View style={{ gap: 10, padding: 18 }}>
        <Skeleton width={90} height={12} radius={LINE} />
        <Skeleton width="65%" height={30} radius={8} />
        <Skeleton width="45%" height={16} radius={LINE} />
        <Skeleton height={44} radius={14} />
        <View style={{ marginTop: 10 }}><Skeleton width={90} height={12} radius={LINE} /></View>
        <Skeleton width="50%" height={22} radius={6} />
      </View>
      <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
        {[0, 1, 2, 3].map((i) => <View key={i} style={{ flex: 1 }}><Skeleton height={68} radius={16} /></View>)}
      </View>
    </Busy>
  );
}

/** The check's switch, the trusted contact's two fields and the rides home. */
export function HomeSafeSkeleton() {
  return (
    <Busy label="Loading" testID="home-safe-skeleton">
      <Label />
      <View style={{ gap: 8, minHeight: 52, justifyContent: "center" }}>
        <Skeleton width="60%" height={16} radius={LINE} />
        <Skeleton width="85%" height={12} radius={LINE} />
      </View>
      <Label />
      <View style={{ gap: 10 }}>
        <Skeleton height={52} radius={radius.md} />
        <Skeleton height={52} radius={radius.md} />
        <Skeleton height={38} radius={radius.pill} />
      </View>
      <Label />
      <Skeleton height={38} radius={radius.pill} />
    </Busy>
  );
}

/** One big amount, then a row for each person. */
export function SquareUpSkeleton() {
  return (
    <Busy label="Loading" testID="square-up-skeleton">
      <View style={{ alignItems: "center", gap: 8, marginTop: 8 }}>
        <Skeleton width={110} height={12} radius={LINE} />
        <Skeleton width={180} height={40} radius={8} />
      </View>
      <Label />
      {[0, 1, 2].map((i) => (
        <View key={i} style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 56 }}>
          <Skeleton width={120} height={16} radius={LINE} />
          <Skeleton width={72} height={16} radius={LINE} />
        </View>
      ))}
    </Busy>
  );
}

/** Two photo boxes, the album's own grid. */
export function AlbumSkeleton() {
  return (
    <Busy label="Loading the photos" testID="album-skeleton">
      <View style={{ flexDirection: "row", gap: 8 }}>
        {/* A photo with no address yet is a plain box in the photo's own colour, the same square. */}
        {[0, 1].map((i) => <Photo key={i} quiet height={0} radius={12} style={{ width: "48%", height: "auto", aspectRatio: 1 }} />)}
      </View>
    </Busy>
  );
}
