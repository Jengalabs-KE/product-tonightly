import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { tokens } from "../tokens/generated";
import { useSvgUid } from "../lib/util";

export type GradientName = keyof typeof tokens.color.gradient;

/** Brand gradient as a background layer: moon (top to bottom) or night (top-left to bottom-right). Put it first inside a View. */
export function GradientFill({ name, radius = 0, style }: { name: GradientName; radius?: number; style?: StyleProp<ViewStyle> }) {
  const uid = useSvgUid();
  const stops = tokens.color.gradient[name];
  const diag = name === "night";
  return (
    <View style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: "hidden" }, style]} pointerEvents="none" aria-hidden>
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id={`g${uid}`} x1="0" y1="0" x2={diag ? "1" : "0"} y2="1">
            {stops.map((s) => <Stop key={s.position} offset={s.position} stopColor={s.color} />)}
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#g${uid})`} />
      </Svg>
    </View>
  );
}
