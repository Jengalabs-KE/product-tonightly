// The "Motion" gallery story: every motion token with a demo and a Replay button.
// Each demo moves with its own value; under Reduce Motion every demo is the 150 ms fade.
import { useRef } from "react";
import { Button, Text } from "./base";
import { MOTION } from "./motion";
import { useReducedMotion } from "./playParts";
import { tokens } from "./tokens";

const m = tokens.motion;
const bez = (b: readonly number[]) => `cubic-bezier(${b.join(", ")})`;
const ms = (v: string) => Number.parseInt(v, 10);

type Row = { name: string; value: string; duration: number; easing: string; kind: "slide" | "pop" };

/** The web has no springs: a sheet or card that springs on the phone uses the standard curve at 240 ms here. */
export const MOTION_ROWS: readonly Row[] = [
  { name: "duration.press", value: m.duration.press, duration: ms(m.duration.press), easing: bez(m.easing.standard), kind: "slide" },
  { name: "duration.state", value: m.duration.state, duration: ms(m.duration.state), easing: bez(m.easing.standard), kind: "slide" },
  { name: "duration.move", value: m.duration.move, duration: ms(m.duration.move), easing: bez(m.easing.standard), kind: "slide" },
  { name: "duration.reduced", value: m.duration.reduced, duration: ms(m.duration.reduced), easing: bez(m.easing.standard), kind: "slide" },
  { name: "easing.standard", value: bez(m.easing.standard), duration: MOTION.move, easing: bez(m.easing.standard), kind: "slide" },
  { name: "easing.exit", value: `${bez(m.easing.exit)} · 180ms`, duration: MOTION.state, easing: bez(m.easing.exit), kind: "slide" },
  { name: "easing.pop", value: `${bez(m.easing.pop)} · 240ms`, duration: MOTION.move, easing: bez(m.easing.pop), kind: "pop" },
  { name: "spring.gentle", value: "phone spring; web: standard · 240ms", duration: MOTION.move, easing: bez(m.easing.standard), kind: "slide" },
  { name: "spring.pop", value: "phone spring; web: pop · 240ms", duration: MOTION.move, easing: bez(m.easing.pop), kind: "pop" },
];

/** Lists each motion token with a demo; Replay runs them all once. Reduce Motion: each demo fades in 150 ms. */
export function MotionStory({ reduceMotion }: { reduceMotion?: boolean }) {
  const reduced = useReducedMotion(reduceMotion);
  const boxes = useRef<(HTMLSpanElement | null)[]>([]);
  const replay = () => {
    MOTION_ROWS.forEach((r, i) => {
      const el = boxes.current[i];
      if (!el?.animate) return;
      const frames: Keyframe[] = reduced
        ? [{ opacity: 0 }, { opacity: 1 }]
        : r.kind === "pop"
          ? [{ opacity: 0, transform: "scale(1.12)" }, { opacity: 1, transform: "none" }]
          : [{ opacity: 0, transform: "translateX(-24px)" }, { opacity: 1, transform: "none" }];
      el.animate(frames, { duration: reduced ? MOTION.reduced : r.duration, easing: reduced ? MOTION.curve : r.easing, fill: "backwards" });
    });
  };
  return (
    <div style={{ display: "grid", gap: 10 }}>
      <Text variant="footnote" color="2" as="p">{reduced ? "Reduce Motion is on: every demo is a 150 ms fade." : "Transform and opacity only. Nothing loops."}</Text>
      {MOTION_ROWS.map((r, i) => (
        <div key={r.name} style={{ display: "flex", alignItems: "center", gap: 12, minHeight: 36 }}>
          <span style={{ width: 56, display: "grid", placeItems: "center" }}>
            <span ref={(el) => { boxes.current[i] = el; }} aria-hidden style={{ width: 24, height: 24, borderRadius: 7, background: "var(--primary-fill)", display: "block" }} />
          </span>
          <span style={{ flex: 1, display: "grid" }}>
            <Text variant="callout" weight={600}>{r.name}</Text>
            <Text variant="footnote" color="2">{r.value}</Text>
          </span>
        </div>
      ))}
      <div><Button kind="tinted" icon="arrow-up" onClick={replay}>Replay</Button></div>
    </div>
  );
}
