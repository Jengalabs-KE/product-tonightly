import type { ReactNode } from "react";
import { cx } from "../lib/util";
import { Icon, type IconName } from "./Icon";

export type NoticeTone = "warning" | "success" | "dusk" | "plain" | "error";
const noticeIcon: Record<NoticeTone, IconName> = { warning: "warning", success: "check-circle", dusk: "info", plain: "info", error: "warning-circle" };

export function Notice({ tone = "plain", icon, children }: { tone?: NoticeTone; icon?: IconName; children: ReactNode }) {
  return (
    <div className={cx("tn-notice", `tn-n-${tone}`)} role={tone === "error" || tone === "warning" ? "alert" : "note"}>
      <Icon name={icon ?? noticeIcon[tone]} size={20} weight={tone === "plain" ? "regular" : "fill"} />
      <div>{children}</div>
    </div>
  );
}

export function Toggle({ checked, onChange, label, description, disabled }: { checked: boolean; onChange?: (v: boolean) => void; label: string; description?: string; disabled?: boolean }) {
  return (
    <label className="tn-toggle-wrap">
      <span className="tn-grow">
        <span className="tn-t-label" style={{ display: "block" }}>{label}</span>
        {description ? <span className="tn-t-caption tn-c-muted">{description}</span> : null}
      </span>
      <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} className="tn-toggle" onClick={() => onChange?.(!checked)} />
    </label>
  );
}

export type StampKind = "glow" | "flare" | "dusk" | "success" | "locked";

/** Stamps: Glow for firsts, Flare for social, Dusk for streaks, success for verified, grey when locked. */
export function Stamp({ kind, icon, label, size = 84, locked }: { kind: StampKind; icon: IconName; label: string; size?: number; locked?: boolean }) {
  const k = locked ? "locked" : kind;
  return (
    <span className="tn-col" style={{ alignItems: "center", gap: 6 }}>
      <span className={cx("tn-stamp", `tn-st-${k}`)} style={{ width: size, height: size }} role="img" aria-label={`${label} stamp${locked ? ", not earned yet" : ""}`}>
        <Icon name={icon} weight="fill" size={Math.round(size * 0.29)} />
      </span>
      <span className="tn-t-caption" style={{ fontWeight: 700 }} aria-hidden>{label}</span>
    </span>
  );
}

/** Filled moon dots for used pitches: "1 pitch left". */
export function PitchCounter({ used, total }: { used: number; total: number }) {
  const left = Math.max(0, total - used);
  return (
    <div className="tn-row" style={{ gap: 14 }}>
      <div className="tn-pitchdots" aria-hidden>
        {Array.from({ length: total }, (_, i) => (
          <span key={i} className={cx("tn-pitchdot", i < used && "tn-pitchdot-used")}>
            <Icon name={i < used ? "check" : "plus"} weight="bold" size={14} />
          </span>
        ))}
      </div>
      <div className="tn-grow">
        <div className="tn-t-label">{left === 0 ? "No pitches left" : `${left} pitch${left === 1 ? "" : "es"} left`}</div>
        <div className="tn-t-caption tn-c-muted">Everyone gets {total}. Make it count.</div>
      </div>
    </div>
  );
}
