/**
 * Small page parts shared by B17's screens (Me, Seen, Takes, Activity, Settings), drawn with the kit
 * (`./kit`: kit v2 and tokens). Nothing here draws its own colour, type size or radius.
 */
import { useRouter } from "expo-router";
import type { ReactNode } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import { Button, Card, Icon, IconButton, Notice, Text, space, useTheme, TAP, type IconName } from "./kit";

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

/** One row: optional icon, label and detail, and a value or chevron on the right. Tappable when `onPress`. */
export function Row({ label, detail, icon, right, onPress, danger, testID, last }: {
  label: string;
  detail?: string | null;
  icon?: IconName;
  right?: ReactNode;
  onPress?: () => void;
  danger?: boolean;
  testID?: string;
  last?: boolean;
}) {
  const c = useTheme().colors;
  const main = (
    <>
      {icon ? <Icon name={icon} size={20} color={danger ? c.error : c["text-2"]} /> : null}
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
        <Pressable role="button" aria-label={detail ? `${label}, ${detail}` : label} onPress={onPress} testID={testID}
          style={({ pressed }) => [{ flex: 1, flexDirection: "row", alignItems: "center", gap: space[3], minHeight: TAP }, pressed && { opacity: 0.7 }]}>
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

export function Loading({ label = "Loading" }: { label?: string }) {
  const c = useTheme().colors;
  return (
    <View style={{ paddingVertical: space[6], alignItems: "center" }} accessibilityLabel={label} role="progressbar">
      <ActivityIndicator color={c["primary-text"]} />
    </View>
  );
}

/**
 * A failed load: the API's own sentence (or the offline one), with Try again. Not the kit's network
 * ErrorState: its fixed words promise "your vote is saved", which is not true here.
 */
export function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <View style={{ gap: space[3], marginTop: space[2] }}>
      <Notice tone="error">{message}</Notice>
      <Button variant="secondary" size="sm" onPress={onRetry} style={{ alignSelf: "flex-start" }}>Try again</Button>
    </View>
  );
}
