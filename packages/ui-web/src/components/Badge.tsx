import type { ReactNode } from "react";
import { cx } from "../lib/util";
import { Icon, type IconName } from "./Icon";

export type BadgeTone = "new" | "live" | "glow" | "dusk" | "success" | "warning" | "error" | "glass" | "white" | "promo";

export type BadgeProps = { children: ReactNode; tone?: BadgeTone; icon?: IconName; iconWeight?: "regular" | "fill" | "bold"; className?: string };

/** Small label. Status is never colour alone: badges always carry words, and an icon where it helps. */
export function Badge({ children, tone = "dusk", icon, iconWeight = "regular", className }: BadgeProps) {
  return (
    <span className={cx("tn-badge", `tn-b-${tone}`, className)}>
      {icon ? <Icon name={icon} size={13} weight={iconWeight} /> : null}
      {children}
    </span>
  );
}

/* ---------- trust labels (docs/product/17: Verified, Found, Unconfirmed; C12 Claimed) ---------- */

export type TrustKind = "verified" | "found" | "unconfirmed" | "claimed" | "not-claimed" | "verified-visit";

const TRUST: Record<TrustKind, { label: string; tone: BadgeTone; icon: IconName; weight: "regular" | "fill" }> = {
  verified: { label: "Verified", tone: "success", icon: "seal-check", weight: "fill" },
  found: { label: "Found", tone: "dusk", icon: "magnifying-glass", weight: "regular" },
  unconfirmed: { label: "Unconfirmed", tone: "warning", icon: "warning", weight: "regular" },
  claimed: { label: "Claimed", tone: "dusk", icon: "storefront", weight: "fill" },
  "not-claimed": { label: "Not claimed", tone: "promo", icon: "storefront", weight: "regular" },
  "verified-visit": { label: "Verified visit", tone: "success", icon: "seal-check", weight: "fill" },
};

/**
 * Verified: the venue or organiser confirmed it, or it passed the queue.
 * Found: taken from a source, with the date shown. Unconfirmed: new, not checked yet.
 * Live finds are Found or Unconfirmed, never Verified.
 */
/** The label's words. The kind word always leads, so a Found item can never read "Verified". */
export function trustText(kind: TrustKind, detail?: string): string {
  return detail ? `${TRUST[kind].label} · ${detail}` : TRUST[kind].label;
}

export function TrustLabel({ kind, detail, className }: { kind: TrustKind; detail?: string; className?: string }) {
  const t = TRUST[kind];
  return (
    <Badge tone={t.tone} icon={t.icon} iconWeight={t.weight} className={className}>
      {trustText(kind, detail)}
    </Badge>
  );
}

/** Credential mark: filled seal in Dusk, "Verified by venue". */
export function CredentialMark({ children = "Verified by venue", pill }: { children?: ReactNode; pill?: boolean }) {
  return (
    <span className={cx("tn-vmark", pill && "tn-vmark-pill")}>
      <Icon name="seal-check" weight="fill" size={17} />
      {children}
    </span>
  );
}

/** "Checked 2h ago" with a green dot; amber when older than its check interval. */
export function Freshness({ children, stale, pill }: { children: ReactNode; stale?: boolean; pill?: boolean }) {
  return (
    <span className={cx("tn-fresh", stale && "tn-fresh-stale", pill && "tn-fresh-pill")}>
      <span className="tn-fresh-dot" aria-hidden />
      {children}
      {stale ? <span className="tn-sr"> (may be out of date)</span> : null}
    </span>
  );
}

/** Source and "checked" line: "Found on Instagram · checked 2h ago · Open". */
export function SourceLine({ source, checked, href, verb = "Found on" }: { source: string; checked?: string; href?: string; verb?: string }) {
  return (
    <span className="tn-source">
      <span>
        {verb} {source}
        {checked ? ` · checked ${checked}` : ""}
      </span>
      {href ? (
        <a href={href} target="_blank" rel="noopener noreferrer">
          Open source<span className="tn-sr"> (opens in a new tab)</span>
        </a>
      ) : null}
    </span>
  );
}
