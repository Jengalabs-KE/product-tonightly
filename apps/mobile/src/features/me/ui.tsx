/**
 * Small page parts shared by B17's screens (Me, Seen, Takes, Activity, Settings), drawn with the kit
 * (`./kit`: kit v2 and tokens). Nothing here draws its own colour, type size or radius.
 */
import { useRouter } from "expo-router";
import { useSafeLine } from "@/src/shell/Shell";
import type { ReactNode } from "react";
import { View } from "react-native";
import { FormSkeleton, ListRowSkeleton, Pressable, Skeleton, type HapticKind } from "@/src/ui";
import { ErrorState as KitErrorState } from "@tonightly/ui-native/v2";
import { Card, Icon, IconButton, Notice, Text, radius, space, useTheme, TAP, type IconName } from "./kit";

export { ago, artFor, nameOf, variantFor } from "./format";

/** Back button, an optional action on the right, then the page title (kit: t1 under a nav bar). */
export function PageHeader({ title, right, back = true, sub, onBack }: { title: string; right?: ReactNode; back?: boolean; sub?: string; onBack?: () => void }) {
  const router = useRouter();
  return (
    <View style={{ marginTop: space[1], marginBottom: space[3] }}>
      {back || right ? (
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: TAP }}>
          {back ? <IconButton icon="caret-left" label="Back" onPress={onBack ?? (() => (router.canGoBack() ? router.back() : router.replace("/me")))} /> : <View />}
          {right}
        </View>
      ) : null}
      {title ? <Text variant="title-1" heading style={{ marginTop: space[1] }}>{title}</Text> : null}
      {sub ? <Text variant="footnote" color="muted" style={{ marginTop: space[1] }}>{sub}</Text> : null}
    </View>
  );
}

/** Shown over a list that could not be read again (the same words as the web). */
export const STALE = "We couldn't refresh this. It's what was here before.";

/** A group header and an inset grouped list of rows (kit: grouped list, header 13 points, sentence case). */
export function Section({ title, children, footer }: { title?: string; children: ReactNode; footer?: string }) {
  return (
    <View style={{ marginTop: space.section }}>
      {title ? <Text variant="footnote" color="muted" weight={600} heading style={{ marginBottom: space[2], marginHorizontal: space[1] }}>{title}</Text> : null}
      <Card flat style={{ paddingHorizontal: space[4], paddingVertical: space[0] }}>{children}</Card>
      {footer ? <Text variant="footnote" color="muted" style={{ marginTop: space[2], marginHorizontal: space[1] }}>{footer}</Text> : null}
    </View>
  );
}

/** One row: optional icon or picture, label and detail, and a value or chevron on the right. Tappable when `onPress`. */
export function Row({ label, detail, icon, lead, right, onPress, danger, testID, last, haptic }: {
  label: string;
  detail?: string | null;
  icon?: IconName;
  /** A face or a picture before the words, in place of the icon. */
  lead?: ReactNode;
  right?: ReactNode;
  onPress?: () => void;
  danger?: boolean;
  testID?: string;
  last?: boolean;
  /** A row that only opens something stays quiet; one that deletes or leaves passes "warning". */
  haptic?: HapticKind | "none";
}) {
  const c = useTheme().colors;
  const main = (
    <>
      {lead ?? (icon ? <Icon name={icon} size={20} color={danger ? c.error : c["text-2"]} /> : null)}
      <View style={{ flex: 1 }}>
        <Text variant="body-lg" color={danger ? "error" : "text"}>{label}</Text>
        {detail ? <Text variant="footnote" color="muted">{detail}</Text> : null}
      </View>
      {!right && onPress ? <Icon name="caret-right" size={18} color={c["text-muted"]} /> : null}
    </>
  );
  const line = { flexDirection: "row" as const, alignItems: "center" as const, gap: space[3], minHeight: TAP + space[1], paddingVertical: space[2] };
  // The tappable part and the controls on the right are siblings, never nested, so screen readers
  // reach every button in the row.
  return (
    <View style={[line, { borderBottomWidth: last ? 0 : 0.5, borderBottomColor: c.hair }]} testID={onPress ? undefined : testID}>
      {onPress ? (
        <Pressable role="button" aria-label={detail ? `${label}, ${detail}` : label} onPress={onPress} testID={testID} feedback="dim" haptic={haptic}
          style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: space[3], minHeight: TAP }}>
          {main}
        </Pressable>
      ) : main}
      {right}
    </View>
  );
}

/** A route another workstream has not switched on yet. Says what still works. */
export function OpensSoon({ what, still, plural }: { what: string; still?: string; plural?: boolean }) {
  return (
    <Notice tone="plain" icon="clock">{`${what} ${plural ? "open" : "opens"} soon.${still ? ` ${still}` : ""}`}</Notice>
  );
}

/**
 * What a page shows while its first answer is on the way: the shape of what is coming, so nothing jumps when it lands
 * (M9-07). "rows" for a list, "form" for fields and a button, "take" for one Take.
 */
export function Loading({ label = "Loading", shape = "rows", rows, lead = space[12] }: { label?: string; shape?: "rows" | "form" | "take"; rows?: number; /** Size of the picture in each row; 0 for none. */ lead?: number }) {
  // The kit's row and form shapes bring their own gutter; the screen already has one.
  const out = { marginHorizontal: -space.gutter, paddingVertical: space[3] };
  if (shape === "form") return <View style={out}><FormSkeleton label={label} fields={rows ?? 3} /></View>;
  if (shape === "take") {
    return (
      <View accessibilityLabel={label} role="progressbar" aria-busy style={{ gap: space[3], paddingVertical: space[3] }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space[3] }}>
          <Skeleton width={space[12]} height={space[12]} radius={radius.pill} />
          <View style={{ flex: 1, gap: space[2] }}>
            <Skeleton width="55%" height={space[4]} radius={radius.sm} />
            <Skeleton width="35%" height={space[3]} radius={radius.sm} />
          </View>
        </View>
        <Skeleton height={space[16] * 3} radius={radius.lg} />
        <Skeleton height={space[4]} radius={radius.sm} />
        <Skeleton width="70%" height={space[4]} radius={radius.sm} />
      </View>
    );
  }
  return <View style={out}><ListRowSkeleton label={label} rows={rows ?? 4} lead={lead} /></View>;
}

/**
 * A failed load (F19): what did not load, the API's own sentence (or the offline one), and Try again. What is safe is
 * said only to somebody signed in; `safe={false}` leaves it out, on a page about an account that goes.
 */
export function LoadError({ message, onRetry, safe = true }: { message: string; onRetry: () => void; safe?: boolean }) {
  const line = useSafeLine();
  // Some callers name the page themselves: "We couldn't load your privacy settings."
  const loads = /^We couldn't (load|find) /.test(message);
  return (
    <KitErrorState title={loads ? message.replace(/\.$/, "") : "We couldn't load this"} body={loads || !message ? "Try again in a moment." : message}
      safe={safe ? line : undefined} onAction={onRetry} />
  );
}
