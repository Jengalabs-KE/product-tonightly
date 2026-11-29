import { cx } from "../lib/util";
import { Icon } from "./Icon";
import { Text } from "./Text";

export type TrackerStep = { label: string; detail?: string; state: "done" | "now" | "next" };

/** Booking tracker: done (success), now (Dusk with spinner), next (outline). Nothing else moves. */
export function TrackerSteps({ steps, label = "Booking progress" }: { steps: TrackerStep[]; label?: string }) {
  return (
    <ol className="tn-tracker" aria-label={label}>
      {steps.map((s) => (
        <li key={s.label} className={cx("tn-step", `tn-step-${s.state}`)} aria-current={s.state === "now" ? "step" : undefined}>
          <span className="tn-step-dot" aria-hidden>
            {s.state === "done" ? <Icon name="check" weight="bold" size={12} /> : s.state === "now" ? <span className="tn-spinner" style={{ width: 12, height: 12, borderWidth: 2 }} /> : null}
          </span>
          <span className="tn-sr">{s.state === "done" ? "Done: " : s.state === "now" ? "In progress: " : "Next: "}</span>
          <Text variant="label" as="span" className="tn-step-label" style={{ display: "block" }}>{s.label}</Text>
          {s.detail ? <Text variant="caption" color="muted" as="span" style={{ display: "block" }}>{s.detail}</Text> : null}
        </li>
      ))}
    </ol>
  );
}
