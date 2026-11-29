import { useEffect, useRef, type ReactNode } from "react";
import { Animated, Linking, Pressable, View } from "react-native";
import { tokens } from "../tokens/generated";
import { fontFor, useTheme } from "../theme";
import type { ThemeColors } from "../tokens/extra";
import { Icon, type IconName } from "./Icon";
import { Text } from "./Text";

export type BadgeTone = "new" | "live" | "glow" | "dusk" | "success" | "warning" | "error" | "glass" | "white" | "promo";

export function badgeColors(c: ThemeColors, tone: BadgeTone): { bg: string; fg: string } {
  const ink = tokens.color.neutral.ink;
  switch (tone) {
    case "new": case "live": return { bg: c.accent, fg: c["on-accent"] };
    case "glow": return { bg: c["badge-glow"], fg: c["on-badge-glow"] };
    case "dusk": return { bg: c["primary-soft"], fg: c["primary-text"] };
    case "success": return { bg: c["success-soft"], fg: c.success };
    case "warning": return { bg: c["warning-soft"], fg: c.warning };
    case "error": return { bg: c["error-soft"], fg: c["error-strong"] };
    case "glass": return { bg: c.glass, fg: c["on-glass"] };
    case "white": return { bg: "#FFFFFF", fg: ink };
    case "promo": return { bg: c["surface-2"], fg: c["text-muted"] };
  }
}

function LiveDot({ color }: { color: string }) {
  const theme = useTheme();
  const v = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (theme.reduceMotion) return;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(v, { toValue: 0.35, duration: 800, useNativeDriver: true }),
      Animated.timing(v, { toValue: 1, duration: 800, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [theme.reduceMotion, v]);
  return <Animated.View aria-hidden style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: color, opacity: v }} />;
}

export type BadgeProps = { children: ReactNode; tone?: BadgeTone; icon?: IconName; iconWeight?: "regular" | "fill" | "bold" };

/** Small label. Status always carries words, never colour alone. */
export function Badge({ children, tone = "dusk", icon, iconWeight = "regular" }: BadgeProps) {
  const theme = useTheme();
  const { bg, fg } = badgeColors(theme.colors, tone);
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4, minHeight: 22, paddingHorizontal: 8, borderRadius: 999, backgroundColor: bg, alignSelf: "flex-start" }}>
      {tone === "live" ? <LiveDot color={fg} /> : null}
      {icon ? <Icon name={icon} size={13} weight={iconWeight} color={fg} /> : null}
      <Text variant="caption" color="inherit" style={[fontFor(theme, "body", 700), { color: fg, fontSize: 11, lineHeight: 14, letterSpacing: 0.3 }]}>{children}</Text>
    </View>
  );
}

export type TrustKind = "verified" | "found" | "unconfirmed" | "claimed" | "not-claimed" | "verified-visit";

const TRUST: Record<TrustKind, { label: string; tone: BadgeTone; icon: IconName; weight: "regular" | "fill" }> = {
  verified: { label: "Verified", tone: "success", icon: "seal-check", weight: "fill" },
  found: { label: "Found", tone: "dusk", icon: "magnifying-glass", weight: "regular" },
  unconfirmed: { label: "Unconfirmed", tone: "warning", icon: "warning", weight: "regular" },
  claimed: { label: "Claimed", tone: "dusk", icon: "storefront", weight: "fill" },
  "not-claimed": { label: "Not claimed", tone: "promo", icon: "storefront", weight: "regular" },
  "verified-visit": { label: "Verified visit", tone: "success", icon: "seal-check", weight: "fill" },
};

/** Verified (confirmed or passed the queue), Found (from a source, dated), Unconfirmed (not checked yet). Live finds are never Verified. */
/** The label's words. The kind word always leads, so a Found item can never read "Verified". */
export function trustText(kind: TrustKind, detail?: string): string {
  return detail ? `${TRUST[kind].label} · ${detail}` : TRUST[kind].label;
}

export function TrustLabel({ kind, detail }: { kind: TrustKind; detail?: string }) {
  const t = TRUST[kind];
  return <Badge tone={t.tone} icon={t.icon} iconWeight={t.weight}>{trustText(kind, detail)}</Badge>;
}
TrustLabel.a11yText = (p: { kind: TrustKind; detail?: string }) => trustText(p.kind, p.detail);

export function CredentialMark({ children = "Verified by venue", pill }: { children?: ReactNode; pill?: boolean }) {
  const theme = useTheme();
  const c = theme.colors;
  return (
    <View style={[{ flexDirection: "row", alignItems: "center", gap: 5, alignSelf: "flex-start" }, pill && { backgroundColor: c["primary-soft"], paddingVertical: 4, paddingLeft: 7, paddingRight: 10, borderRadius: 999 }]}>
      <Icon name="seal-check" weight="fill" size={17} color={c["primary-text"]} />
      <Text variant="caption" color="primary" weight={700}>{children}</Text>
    </View>
  );
}

/** "Checked 2h ago" with a green dot; amber when stale. */
export function Freshness({ children, stale, pill }: { children: ReactNode; stale?: boolean; pill?: boolean }) {
  const theme = useTheme();
  const c = theme.colors;
  const fg = stale ? c.warning : c.success;
  const soft = stale ? c["warning-soft"] : c["success-soft"];
  return (
    <View accessible aria-label={`${String(children)}${stale ? ", may be out of date" : ""}`}
      style={[{ flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start" }, pill && { backgroundColor: soft, paddingVertical: 4, paddingLeft: 9, paddingRight: 10, borderRadius: 999 }]}>
      <View aria-hidden style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: fg, borderWidth: pill ? 0 : 0, boxShadow: pill ? undefined : `0 0 0 3px ${soft}` } as object} />
      <Text variant="caption" color="inherit" weight={600} style={{ color: fg }}>{children}</Text>
    </View>
  );
}

Freshness.a11yText = (p: { children: ReactNode; stale?: boolean }) => `${String(p.children)}${p.stale ? ", may be out of date" : ""}`;

/** "Found on their Instagram · checked 1 day ago", with a link to the source. */
export function SourceLine({ source, checked, href, verb = "Found on" }: { source: string; checked?: string; href?: string; verb?: string }) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 4 }}>
      <Text variant="caption" color="muted">{verb} {source}{checked ? ` · checked ${checked}` : ""}</Text>
      {href ? (
        <Pressable role="link" aria-label={`Open source: ${source}`} onPress={() => Linking.openURL(href)} hitSlop={14}>
          <Text variant="caption" color="primary" weight={700}>Open source</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
SourceLine.a11yText = (p: { source: string; checked?: string; verb?: string }) => `${p.verb ?? "Found on"} ${p.source}${p.checked ? `, checked ${p.checked}` : ""}`;
