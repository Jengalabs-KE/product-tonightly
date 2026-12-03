import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cx } from "../lib/util";
import { Icon, type IconName } from "./Icon";
import { useDelayed } from "../lib/delayed";

export type ButtonVariant = "primary" | "glow" | "secondary" | "ghost" | "dark" | "white" | "whatsapp" | "danger";
export type ButtonSize = "lg" | "sm" | "xs";

export type ButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> & {
  children: ReactNode;
  /** primary (Cobalt, white text, light and dark), glow (retired: draws exactly as primary), secondary, ghost, dark, white, whatsapp (WhatsApp and M-Pesa), danger. */
  variant?: ButtonVariant;
  /** lg is 52px (sticky bottom actions); sm and xs keep a 44px hit area. */
  size?: ButtonSize;
  icon?: IconName;
  iconWeight?: "regular" | "fill" | "bold";
  iconRight?: IconName;
  full?: boolean;
  /** Shows a spinner, keeps the label for screen readers and blocks taps. */
  loading?: boolean;
};

export function Button({ children, variant = "primary", size = "lg", icon, iconWeight = "fill", iconRight, full, loading, disabled, className, type = "button", ...rest }: ButtonProps) {
  const iconSize = size === "xs" ? 16 : 20;
  // The spinner shows only once the work has run 300 ms; loading keeps the button's colour.
  const spin = useDelayed(!!loading);
  return (
    <button
      type={type}
      className={cx("tn-btn", loading && !disabled && "tn-btn-busy", variant !== "primary" && `tn-btn-${variant}`, size !== "lg" && `tn-btn-${size}`, full && "tn-btn-full", className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {spin ? <span className="tn-spinner" aria-hidden /> : icon ? <Icon name={icon} weight={iconWeight} size={iconSize} /> : null}
      <span>{children}</span>
      {iconRight && !loading ? <Icon name={iconRight} size={iconSize} /> : null}
    </button>
  );
}

export type IconButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> & {
  icon: IconName;
  /** Required: what the button does, for screen readers ("Back", "Notifications"). */
  label: string;
  variant?: "soft" | "glass" | "plain" | "primary" | "accent";
  /** Unread dot (Flare). Announced as "new" in the label. */
  dot?: boolean;
  size?: number;
  iconWeight?: "regular" | "fill" | "bold";
};

export function IconButton({ icon, label, variant = "soft", dot, size = 40, iconWeight, className, type = "button", style, ...rest }: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={dot ? `${label}, new` : label}
      className={cx("tn-ibtn", variant !== "soft" && `tn-ibtn-${variant}`, className)}
      style={{ width: size, height: size, ...style }}
      {...rest}
    >
      <Icon name={icon} size={Math.round(size / 2)} weight={iconWeight} />
      {dot ? <span className="tn-ndot" aria-hidden /> : null}
    </button>
  );
}
