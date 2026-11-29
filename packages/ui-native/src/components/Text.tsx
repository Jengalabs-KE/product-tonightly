import type { ReactNode } from "react";
import { Text as RNText, type StyleProp, type TextStyle } from "react-native";
import { typeStyle, useTheme, type TypeVariant } from "../theme";
import type { ThemeColors } from "../tokens/extra";

export type TextVariant = TypeVariant;
export type TextColor = "text" | "text-2" | "muted" | "primary" | "accent" | "glow" | "success" | "warning" | "error" | "inherit" | "on-primary";

const colorKey: Record<Exclude<TextColor, "inherit">, keyof ThemeColors> = {
  text: "text", "text-2": "text-2", muted: "text-muted", primary: "primary-text", accent: "accent-text", glow: "glow-text",
  success: "success", warning: "warning", error: "error", "on-primary": "on-primary",
};

export type TextProps = {
  variant?: TextVariant;
  color?: TextColor;
  /** One line with an ellipsis. */
  truncate?: boolean;
  lines?: number;
  mono?: boolean;
  weight?: 400 | 500 | 600 | 700 | 800;
  /** Marks headings for screen readers. Defaults to true for display and title variants. */
  heading?: boolean;
  style?: StyleProp<TextStyle>;
  children: ReactNode;
  testID?: string;
};

/** Text in the brand type scale. Scales with the device text size up to a cap per role. */
export function Text({ variant = "body", color = "text", truncate, lines, mono, weight, heading, style, children, testID }: TextProps) {
  const theme = useTheme();
  const isHeading = heading ?? (variant.startsWith("display") || variant.startsWith("title"));
  const base = typeStyle(theme, variant, weight);
  return (
    <RNText
      testID={testID}
      role={isHeading ? "heading" : undefined}
      numberOfLines={truncate ? 1 : lines}
      allowFontScaling
      maxFontSizeMultiplier={variant.startsWith("display") || variant === "title-1" ? theme.maxScale.display : theme.maxScale.body}
      style={[base, mono && { fontFamily: theme.fonts === "system" ? "monospace" : theme.fonts.mono ?? "monospace" }, color !== "inherit" && { color: theme.colors[colorKey[color]] }, style]}
    >
      {children}
    </RNText>
  );
}
