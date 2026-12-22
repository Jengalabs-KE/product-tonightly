// Test-only stand-in for expo-image, whose native parts do not load in jsdom. It draws an <img> with what the kit
// asked for on it, so a test can read the placeholder and the fade, and fire `load` and `error`.
import { createElement, type CSSProperties } from "react";
import { StyleSheet, type StyleProp, type ImageStyle } from "react-native";

type Props = {
  source?: { uri?: string } | null;
  placeholder?: { blurhash?: string };
  transition?: number | { duration?: number; effect?: string };
  placeholderContentFit?: string;
  contentFit?: string;
  recyclingKey?: string | null;
  onLoad?: () => void;
  onError?: () => void;
  style?: StyleProp<ImageStyle>;
  role?: string;
  "aria-label"?: string;
  "aria-hidden"?: boolean;
};

export function Image({ source, placeholder, transition, contentFit, onLoad, onError, style, role, ...rest }: Props) {
  return createElement("img", {
    src: source?.uri,
    alt: rest["aria-label"] ?? "",
    role,
    "aria-hidden": rest["aria-hidden"],
    "data-blurhash": placeholder?.blurhash,
    "data-fade": typeof transition === "number" ? transition : transition?.duration,
    "data-fit": contentFit,
    onLoad,
    onError,
    style: StyleSheet.flatten(style) as CSSProperties,
  });
}
