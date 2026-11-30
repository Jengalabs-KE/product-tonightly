/**
 * Small page parts shared by B17's screens (Me, Seen, Takes, Activity, Settings), built only from
 * the UI kit. Nothing here draws its own colours beyond theme tokens.
 */
import { Button, Card, Icon, IconButton, Notice, Text, useTheme, type ArtKind, type IconName } from "@tonightly/ui-native";
import { useRouter } from "expo-router";
import type { ReactNode } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";

/** Back button, title and an optional action on the right. */
export function PageHeader({ title, right, back = true, sub }: { title: string; right?: ReactNode; back?: boolean; sub?: string }) {
  const router = useRouter();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginTop: 4, marginBottom: 14 }}>
      {back ? (
        <IconButton icon="caret-left" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace("/me"))} />
      ) : null}
      <View style={{ flex: 1 }}>
        <Text variant={back ? "title-3" : "title-1"} heading>{title}</Text>
        {sub ? <Text variant="caption" color="muted">{sub}</Text> : null}
      </View>
      {right}
    </View>
  );
}

/** An overline and a flat card of rows (prototype "Settings and privacy"). */
export function Section({ title, children, footer }: { title?: string; children: ReactNode; footer?: string }) {
  return (
    <View style={{ marginTop: 18 }}>
      {title ? (
        <Text variant="overline" color="muted" style={{ marginBottom: 6 }} heading>{title}</Text>
      ) : null}
      <Card flat style={{ paddingHorizontal: 16, paddingVertical: 2 }}>{children}</Card>
      {footer ? <Text variant="caption" color="muted" style={{ marginTop: 8 }}>{footer}</Text> : null}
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
      {icon ? <Icon name={icon} size={20} color={danger ? c["error-strong"] : c["text-2"]} /> : null}
      <View style={{ flex: 1 }}>
        <Text variant="label" style={danger ? { color: c["error-strong"] } : undefined}>{label}</Text>
        {detail ? <Text variant="caption" color="muted">{detail}</Text> : null}
      </View>
      {!right && onPress ? <Icon name="caret-right" size={18} color={c["text-muted"]} /> : null}
    </>
  );
  const line = { flexDirection: "row" as const, alignItems: "center" as const, gap: 12, minHeight: 52, paddingVertical: 10 };
  // The tappable part and the controls on the right are siblings, never nested, so screen readers
  // reach every button in the row.
  return (
    <View style={[line, { borderBottomWidth: last ? 0 : 1, borderBottomColor: c.line }]} testID={onPress ? undefined : testID}>
      {onPress ? (
        <Pressable role="button" aria-label={detail ? `${label}, ${detail}` : label} onPress={onPress} testID={testID}
          style={({ pressed }) => [{ flex: 1, flexDirection: "row", alignItems: "center", gap: 12, minHeight: 44 }, pressed && { opacity: 0.7 }]}>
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
    <View style={{ paddingVertical: 28, alignItems: "center" }} accessibilityLabel={label} role="progressbar">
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
    <View style={{ gap: 10, marginTop: 8 }}>
      <Notice tone="error">{message}</Notice>
      <Button variant="secondary" size="sm" onPress={onRetry} style={{ alignSelf: "flex-start" }}>Try again</Button>
    </View>
  );
}

/** "2h ago", "Yesterday", "3 Dec" (Nairobi wording, no seconds). */
export function ago(iso: string, now: number = Date.now()): string {
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return "";
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 60) return "Just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  if (d === 1) return "Yesterday";
  if (d < 7) return `${d} days ago`;
  return new Date(t).toLocaleDateString("en-KE", { day: "numeric", month: "short", timeZone: "Africa/Nairobi" });
}

/** A person's name for screens: first name, else @handle, else "Someone". */
export function nameOf(p: { firstName: string | null; handle: string | null } | null | undefined): string {
  if (!p) return "Former user";
  return p.firstName ?? (p.handle ? `@${p.handle}` : "Someone");
}

const ART_BY_CATEGORY: Record<string, ArtKind> = {
  food: "dinner", drinks: "rooftop", nightlife: "music", events: "music", hospitality: "pool", business: "expo",
  family: "brunch", culture: "comedy", wellness: "cafe", getaways: "pool",
};
const ART_BY_SUB: Array<[RegExp, ArtKind]> = [[/cafe|coffee|bakery/, "cafe"], [/grill|nyama|barbecue|bbq|street/, "grill"], [/brunch|breakfast/, "brunch"], [/comedy|theatre/, "comedy"], [/rooftop|cocktail/, "rooftop"]];

/** The brand illustration for a place or event (photos come later; DESIGN-NOTES "What is left"). */
export function artFor(category: string | null | undefined, subcategory?: string | null): ArtKind {
  const sub = (subcategory ?? "").toLowerCase();
  for (const [re, k] of ART_BY_SUB) if (re.test(sub)) return k;
  return ART_BY_CATEGORY[category ?? ""] ?? "dinner";
}

/** A stable small number from an ID, to vary the illustration. */
export function variantFor(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return Math.abs(h) % 3;
}
