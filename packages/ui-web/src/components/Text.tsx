import type { CSSProperties, ElementType, ReactNode } from "react";
import { cx } from "../lib/util";

export type TextVariant = "display-xl" | "display" | "title-1" | "title-2" | "title-3" | "body-lg" | "body" | "label" | "caption" | "overline";
export type TextColor = "text" | "text-2" | "muted" | "primary" | "accent" | "glow" | "success" | "warning" | "error" | "inherit";

const defaultTag: Record<TextVariant, ElementType> = {
  "display-xl": "h1", display: "h1", "title-1": "h2", "title-2": "h2", "title-3": "h3",
  "body-lg": "p", body: "p", label: "span", caption: "span", overline: "span",
};

export type TextProps = {
  variant?: TextVariant;
  color?: TextColor;
  as?: ElementType;
  /** Cut to one line with an ellipsis. */
  truncate?: boolean;
  mono?: boolean;
  className?: string;
  style?: CSSProperties;
  id?: string;
  children: ReactNode;
};

export function Text({ variant = "body", color = "text", as, truncate, mono, className, style, id, children }: TextProps) {
  const Tag = as ?? defaultTag[variant];
  return (
    <Tag id={id} style={style} className={cx("tn-text", `tn-t-${variant}`, `tn-c-${color}`, truncate && "tn-ell", mono && "tn-t-mono", className)}>
      {children}
    </Tag>
  );
}
