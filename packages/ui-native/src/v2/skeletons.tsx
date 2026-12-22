import { View } from "react-native";
import { Skeleton } from "./base";
import { tokens } from "./tokens";

/*
 * Loading shapes, each the size of the real thing, so nothing moves when the content lands. Still, never a shimmer.
 * Each is one spoken "Loading …" for screen readers. Fade the content in over them with `useAppear`.
 */
const G = tokens.space.gutter;
const busy = (label: string) => ({ role: "progressbar", "aria-label": label, "aria-busy": true }) as const;
const each = (n: number) => Array.from({ length: n }, (_, i) => i);
const LINE = 4;

/** A sideways row of photo cards (Today, Explore). The sizes match `PhotoCard`: name and one meta line under the photo. */
export function CardRowSkeleton({ label = "Loading", count = 3, width = 156, height = 195, title = false }: { label?: string; count?: number; width?: number; height?: number; /** Also hold the place of the section title. */ title?: boolean }) {
  return (
    <View {...busy(label)}>
      {title ? <View style={{ marginTop: tokens.space.section, marginBottom: 12, paddingHorizontal: G }}><Skeleton width={160} height={28} radius={8} /></View> : null}
      <View style={{ flexDirection: "row", gap: 12, paddingHorizontal: G, overflow: "hidden" }}>
        {each(count).map((i) => (
          <View key={i} style={{ width }}>
            <Skeleton width={width} height={height} radius={tokens.radius.lg} />
            <View style={{ marginTop: 8, height: 22, justifyContent: "center" }}><Skeleton width="75%" height={14} radius={LINE} /></View>
            <View style={{ marginTop: 1, height: 18, justifyContent: "center" }}><Skeleton width="50%" height={12} radius={LINE} /></View>
          </View>
        ))}
      </View>
    </View>
  );
}

/** Rows with a face or a picture, a title and a second line (Activity, Plans, search results). */
export function ListRowSkeleton({ label = "Loading", rows = 5, lead = 44, round = false }: { label?: string; rows?: number; /** Size of the picture; 0 for none. */ lead?: number; round?: boolean }) {
  return (
    <View {...busy(label)} style={{ paddingHorizontal: G }}>
      {each(rows).map((i) => (
        <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: Math.max(48, lead + 20) }}>
          {lead ? <Skeleton width={lead} height={lead} radius={round ? lead / 2 : tokens.radius.md} /> : null}
          <View style={{ flex: 1, gap: 8 }}>
            <Skeleton width={i % 2 ? "58%" : "70%"} height={16} radius={LINE} />
            <Skeleton width={i % 2 ? "40%" : "48%"} height={12} radius={LINE} />
          </View>
        </View>
      ))}
    </View>
  );
}

/** A place or event page: the photo, the name, one meta line, the main buttons and the first block of text. */
export function PlacePageSkeleton({ label = "Loading the place", photo = 300 }: { label?: string; photo?: number }) {
  return (
    <View {...busy(label)}>
      <Skeleton height={photo} radius={0} />
      <View style={{ paddingHorizontal: G, paddingTop: 16 }}>
        <Skeleton width="70%" height={28} radius={8} />
        <View style={{ marginTop: 10 }}><Skeleton width="50%" height={14} radius={LINE} /></View>
        <View style={{ flexDirection: "row", gap: 8, marginTop: 16 }}>
          <View style={{ flex: 1 }}><Skeleton height={50} radius={tokens.radius.pill} /></View>
          <Skeleton width={50} height={50} radius={25} />
          <Skeleton width={50} height={50} radius={25} />
        </View>
        <View style={{ marginTop: 28, gap: 10 }}>
          <Skeleton width="40%" height={20} radius={6} />
          <Skeleton height={14} radius={LINE} />
          <Skeleton height={14} radius={LINE} />
          <Skeleton width="65%" height={14} radius={LINE} />
        </View>
      </View>
    </View>
  );
}

/** A form: each field's label over its 52-high box, then the button. */
export function FormSkeleton({ label = "Loading", fields = 3, button = true }: { label?: string; fields?: number; button?: boolean }) {
  return (
    <View {...busy(label)} style={{ paddingHorizontal: G, gap: 20 }}>
      {each(fields).map((i) => (
        <View key={i} style={{ gap: 6 }}>
          <Skeleton width={i % 2 ? 72 : 96} height={14} radius={LINE} />
          <Skeleton height={52} radius={tokens.radius.md} />
        </View>
      ))}
      {button ? <Skeleton height={50} radius={tokens.radius.pill} /> : null}
    </View>
  );
}
