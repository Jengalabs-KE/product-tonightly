import type { ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { SvgXml } from "react-native-svg";
import { WORDMARK_RATIO, appIconSvg, artSvg, crewSvg, markSvg, tillySvg, wordmarkSvg, type ArtKind } from "../art/svg";
import { useSvgUid } from "../lib/util";
import { useTheme } from "../theme";

const a11y = (label?: string | null) => (label ? ({ accessible: true, role: "img", "aria-label": label } as const) : ({ "aria-hidden": true } as const));

export type IllustrationProps = {
  kind: ArtKind;
  variant?: number;
  label?: string;
  style?: StyleProp<ViewStyle>;
  topLeft?: ReactNode;
  topRight?: ReactNode;
};

/** Brand illustration, the stand-in for venue photos. Fills its box (slice). */
export function Illustration({ kind, variant = 0, label, style, topLeft, topRight }: IllustrationProps) {
  const uid = useSvgUid();
  return (
    // Only the drawing is hidden (or labelled); the outer view stays plain so badges laid over it are read.
    <View style={[{ overflow: "hidden", backgroundColor: "#2A2140" }, style]}>
      <View style={StyleSheet.absoluteFill} {...a11y(label)}>
        <SvgXml xml={artSvg(uid, kind, variant)} width="100%" height="100%" />
      </View>
      {topLeft ? <View style={{ position: "absolute", left: 10, top: 10, flexDirection: "row", flexWrap: "wrap", gap: 6 }}>{topLeft}</View> : null}
      {topRight ? <View style={{ position: "absolute", right: 10, top: 10 }}>{topRight}</View> : null}
    </View>
  );
}

export function CrewArt({ width = 176, label }: { width?: number; label?: string }) {
  const uid = useSvgUid();
  return <View style={{ width, height: (width * 300) / 353 }} {...a11y(label)}><SvgXml xml={crewSvg(uid)} width="100%" height="100%" /></View>;
}

/** The Plansy mark (the bubble p). Follows the theme; pass `dark` on a background that is always dark. */
export function Mark({ size = 48, dark, label = "Plansy" }: { size?: number; dark?: boolean; label?: string | null }) {
  const theme = useTheme();
  return <View style={{ width: size, height: size }} {...a11y(label)}><SvgXml xml={markSvg(dark ?? theme.name === "dark")} width="100%" height="100%" /></View>;
}

/** The drawn wordmark. Never set "Plansy" in a font as a logo. Keep it 72 wide or more (height 28). */
export function Wordmark({ height = 32, dark }: { height?: number; dark?: boolean }) {
  const theme = useTheme();
  return <View style={{ height, width: height * WORDMARK_RATIO }} {...a11y("Plansy")}><SvgXml xml={wordmarkSvg(dark ?? theme.name === "dark")} width="100%" height="100%" /></View>;
}

export function AppIcon({ size = 64 }: { size?: number }) {
  const uid = useSvgUid();
  return <View style={{ width: size, height: size }} {...a11y("Plansy app icon")}><SvgXml xml={appIconSvg(uid)} width="100%" height="100%" /></View>;
}

/** Tilly's avatar: the moon bubble with two dot eyes on night plum. */
export function TillyAvatar({ size = 32, label = "Tilly" }: { size?: number; label?: string | null }) {
  const uid = useSvgUid();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: "#2A2140" }} {...a11y(label)}>
      <SvgXml xml={`<svg viewBox="0 0 10 10"><defs><linearGradient id="n${uid}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2A2140"/><stop offset="1" stop-color="#4A2A90"/></linearGradient></defs><rect width="10" height="10" fill="url(#n${uid})"/></svg>`} width="100%" height="100%" style={StyleSheet.absoluteFill} />
      <SvgXml xml={tillySvg(uid)} width={size * 0.82} height={size * 0.82} />
    </View>
  );
}
