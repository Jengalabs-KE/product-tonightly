import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cx } from "../lib/util";
import { Icon, type IconName } from "./Icon";

export type ChipProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> & {
  children: ReactNode;
  icon?: IconName;
  /** Filter chips: selected is announced as pressed. Leave undefined for action chips. */
  selected?: boolean;
  /** default, soft (Dusk tint, chosen tags), tilly (outlined with a sparkle: one tap runs the query). */
  variant?: "default" | "soft" | "tilly";
  size?: "md" | "sm";
};

export function Chip({ children, icon, selected, variant = "default", size = "md", className, type = "button", ...rest }: ChipProps) {
  const ic = icon ?? (variant === "tilly" ? "sparkle" : undefined);
  return (
    <button
      type={type}
      aria-pressed={selected === undefined ? undefined : selected}
      className={cx("tn-chip", variant !== "default" && `tn-chip-${variant}`, size === "sm" && "tn-chip-sm", className)}
      {...rest}
    >
      {ic ? <Icon name={ic} size={size === "sm" ? 15 : 17} weight={variant === "tilly" ? "fill" : "regular"} /> : null}
      {children}
    </button>
  );
}

export function ChipRow({ children, scroll, label }: { children: ReactNode; scroll?: boolean; label?: string }) {
  return (
    <div className={cx("tn-chips", scroll && "tn-chips-scroll")} role="group" aria-label={label}>
      {children}
    </div>
  );
}
