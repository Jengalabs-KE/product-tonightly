// Links that look like the kit's buttons and chips. The kit's Button and Chip are <button>s;
// navigation must stay a link (open in new tab, crawlable), so these reuse the kit's classes.
import Link from "next/link";
import type { ReactNode } from "react";
import { Icon, type IconName, type ButtonVariant } from "@tonightly/ui-web";
import { LinkWait } from "../lib/LinkWait";

type Common = { href: string; children: ReactNode; icon?: IconName; className?: string; external?: boolean; prefetch?: boolean; /** False: the page stays where it is ("Show more"). */ scroll?: boolean; "aria-label"?: string };

export function ButtonLink({ href, children, icon, variant = "primary", size = "lg", full, className, external, prefetch, scroll, ...rest }: Common & { variant?: ButtonVariant; size?: "lg" | "sm" | "xs"; full?: boolean }) {
  const cls = ["tn-btn", variant !== "primary" && `tn-btn-${variant}`, size !== "lg" && `tn-btn-${size}`, full && "tn-btn-full", className].filter(Boolean).join(" ");
  const inner = (
    <>
      {icon ? <Icon name={icon} weight="fill" size={size === "xs" ? 16 : 20} /> : null}
      <span>{children}</span>
      {external ? <span className="tn-sr"> (opens in a new tab)</span> : null}
    </>
  );
  if (external) return <a className={cls} href={href} target="_blank" rel="noopener noreferrer" {...rest}>{inner}</a>;
  return <Link className={cls} href={href} prefetch={prefetch} scroll={scroll} {...rest}>{inner}<LinkWait /></Link>;
}

export function ChipLink({ href, children, icon, selected, variant = "default", size = "md", className, prefetch }: Common & { selected?: boolean; variant?: "default" | "soft" | "tilly"; size?: "md" | "sm" }) {
  const ic = icon ?? (variant === "tilly" ? "sparkle" : undefined);
  const cls = ["tn-chip", variant !== "default" && `tn-chip-${variant}`, size === "sm" && "tn-chip-sm", className].filter(Boolean).join(" ");
  return (
    <Link className={cls} href={href} prefetch={prefetch} aria-current={selected ? "page" : undefined} data-selected={selected || undefined}>
      {ic ? <Icon name={ic} size={size === "sm" ? 15 : 17} weight={variant === "tilly" ? "fill" : "regular"} /> : null}
      {children}
      <LinkWait />
    </Link>
  );
}
